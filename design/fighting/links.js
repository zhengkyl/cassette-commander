// ---------- crews. Every planet keeps making small ships, and sends them to whichever planet or fleet of its side needs
// them most. While nobody needs any they still go round between the planets, so that there are some on every link when a
// fight starts. They are no faster than a fleet, so they are no use to one out in the open. They hop between planets
// that are near enough to each other, which changes as those go round. That is all a link is. A planet with others near
// it is hard to take because it is mended faster, and so is one far from any of yours because nobody comes to your help.
// A fleet that sits on a link stops the crews that go along it, and one round a planet with no fleet of its own left
// stops those that come and go on its side of it. Two on opposite sides stop them all
const CREW = 18, // seconds to make one with six planets. With more it takes longer, so that a system makes as many in all
  MEND = 80, // how much a crew mends a planet
  HANDS = 2, // or how many ships it adds to a fleet
  FULL = 12, // ships in a fleet with nothing to ask for
  // seconds for the longest hop: what a fleet takes that pushes half the way and then slows down again
  longestHop = () => 2 * Math.sqrt(SYS.reach / SYS.thrust),
  COVER = 1.75; // how far round a planet a fleet stops crews, as an angle. That is a bit over a quarter turn each way

const worlds = () => SYS.bodies.filter((b) => !b.adrift),
  middle = (l, t) => mul(add(bodyAt(l.a, t), bodyAt(l.b, t)), 0.5),
  // every two planets, with the place halfway between them, which is where a fleet stops their crews. It is halfway in time
  // too: a ship starts at the speed of the planet it leaves, so it takes about as long one way as the other
  pairs = () => worlds().flatMap((a, i) => worlds().slice(i + 1).map((b) => ({ link: true, name: `${a.name}–${b.name} link`, a, b, pos: middle({ a, b }, 0), v: [0, 0, 0] }))),
  owner = (b) => b.field.core.own,
  inReach = (l, t = SYS.t) => apart(bodyAt(l.a, t), bodyAt(l.b, t)) < SYS.reach,
  linked = (l, t) => (owner(l.a) && owner(l.a) === owner(l.b) && inReach(l, t) ? owner(l.a) : ''),
  arrival = (f) => f.plan.since + (f.plan.path.length - 1) * SYS.tick,
  // a fleet of the other side that sits on it at a time
  cutter = (l, side = owner(l.a), t = SYS.t) => SYS.fleets.find((f) => f.side !== side && (f.with?.to === l || (f.plan?.to === l && arrival(f) <= t))),
  beyond = (l, b) => (l.a === b ? l.b : l.b === b ? l.a : null),
  listed = (l) => l.map((x) => x.name).join(' and '),
  // whether crews of a side can't get past the fleets round a planet, on the way between it and another. `siege` is fleets
  // that are still to come: {b, dirs} the planet, and the sides of it they will be on
  shut = (b, q, side, t = SYS.t, siege) => {
    if (fleetsIn(b.field, side).length) return false;
    const way = unit(sub(bodyAt(q, t), bodyAt(b, t)));
    return [...foesIn(b.field, side).map((f) => unit(f.pos)), ...(siege?.b === b ? siege.dirs : [])].some((d) => between(d, way) < COVER);
  };
// when two planets get near enough to each other or too far apart, in seconds from now. That goes by the angle between them,
// which is looked at every so often, and then closely between two looks where it is near once and not the other time
const flips = (l, most) => {
  const { a, b } = l,
    near = (a.R ** 2 + b.R ** 2 - SYS.reach ** 2) / (2 * a.R * b.R);
  if (Math.abs(near) >= 1) return [];
  const [uu, uv, vu, vv] = ['u', 'v'].flatMap((x) => ['u', 'v'].map((y) => dot(a.on[x], b.on[y]))),
    close = (t) => {
      const [p, q] = [a, b].map((o) => o.a + o.turn * (SYS.t + t));
      return Math.cos(p) * (uu * Math.cos(q) + uv * Math.sin(q)) + Math.sin(p) * (vu * Math.cos(q) + vv * Math.sin(q)) > near;
    },
    step = TAU / 24 / (Math.abs(a.turn) + Math.abs(b.turn)),
    at = [];
  for (let t = 0, was = close(0); t < most; t += step) {
    const now = close(t + step);
    if (now !== was) {
      let [from, end] = [t, t + step];
      for (let i = 0; i < 24; i++) {
        const half = (from + end) / 2;
        close(half) === was ? (from = half) : (end = half);
      }
      if (end < most) at.push(end);
    }
    was = now;
  }
  return at;
};
// the stretches of time that two planets are near each other, in the seconds to come: [from, to] each
const spans = (l, most) => {
  const at = [0, ...flips(l, most), most];
  return at.slice(1).map((end, i) => [at[i], end]).filter(([from, end]) => inReach(l, SYS.t + (from + end) / 2));
};
// the hops a side's crews can take from a planet, to each place they can get to. They go on from the planets it holds.
// `cut` is a link to count as cut
const routes = (b, side, t = SYS.t, cut, siege) => {
  const l = new Map([[b, []]]);
  for (const [p, way] of l) {
    if (p !== b && owner(p) !== side) continue;
    for (const link of SYS.pairs) {
      const q = beyond(link, p);
      if (q && !l.has(q) && link !== cut && inReach(link, t) && !cutter(link, side, t) && !shut(p, q, side, t, siege) && !shut(q, p, side, t, siege)) l.set(q, [...way, { link, from: p, to: q }]);
    }
  }
  return l;
};
// the planets of a side whose crews can get to a place
const helpers = (b, side, t, cut, siege) => worlds().filter((p) => owner(p) === side && routes(p, side, t, cut, siege).has(b)),
  // the planets next to one of a side, which its crews come and go by
  nextTo = (b, side, t) => SYS.pairs.filter((l) => beyond(l, b) && linked(l, t) === side).map((l) => beyond(l, b)),
  // the ones among them that are next to it, which is where the crews come in from
  senders = (b, side, t, cut, siege) => helpers(b, side, t, cut, siege).filter((p) => routes(p, side, t, cut, siege).get(b).length === 1);

const settleLinks = () => {
  for (const l of SYS.pairs) {
    l.pos = middle(l, SYS.t);
    l.v = mul(sub(middle(l, SYS.t + 0.1), l.pos), 10);
  }
};
// fleets that sit between two planets stay there while those are near each other, whoever has them, and fight whoever comes
const guard = () => {
  for (const f of [...SYS.fleets]) {
    if (f.in !== SYS || !f.with?.to.link) continue;
    const foe = SYS.fleets.find((g) => g.side !== f.side && apart(g.pos, f.pos) < EDGE);
    if (!inReach(f.with.to)) circleRound(f);
    else if (foe) landfall(f, foe, f.with.d);
  }
};
// what a side is short of at a planet: its defences, and ships in its fleets there. Whoever is under fire goes first, and
// can't have too many. Otherwise those already on their way count
const needs = (b, side, landing) => {
  const { core } = b.field,
    fire = foesIn(b.field, side).length ? 1 : 0,
    coming = fire || landing ? 0 : SYS.crews.filter((c) => c.goal === b && c.side === side).length,
    planet = core.own === side ? { who: core, short: (GUNS[core.level].hp - core.hp - coming * MEND) / GUNS[core.level].hp } : null,
    few = fleetsIn(b.field, side).sort((f, g) => f.ships.length - g.ships.length)[0],
    fleet = few ? { who: few, short: (FULL - (few.ships.length - 1) - coming * HANDS) / FULL } : null,
    most = [planet, fleet].filter((x) => x?.short > 0).sort((x, y) => y.short - x.short)[0];
  return most ? { ...most, much: most.short + fire } : null;
};
const land = ({ side, goal }) => {
  const x = needs(goal, side, true);
  if (!x) return;
  if (x.who.core) x.who.hp = Math.min(GUNS[x.who.level].hp, x.who.hp + MEND);
  else for (let i = 0; i < HANDS; i++) x.who.ships.push({ ...recruit(mul(x.who.pos, -1)), pos: [0, 0, 0] });
};
const sendCrews = (dt) => {
  for (const b of worlds()) {
    const side = owner(b);
    if (!side || (b.field.due = Math.min(SYS.crew, b.field.due + dt)) < SYS.crew) continue;
    const all = [...routes(b, side)].map(([goal, way]) => ({ goal, way, much: (needs(goal, side)?.much ?? 0) - way.length * 0.05 })).sort((x, y) => y.much - x.much),
      near = all.filter(({ goal, way }) => way.length === 1 && owner(goal) === side);
    // with nothing to do it goes to the planets next to it in turn
    const best = all[0].much > 0 ? all[0] : near.length && near[(b.field.turn = (b.field.turn + 1) % near.length)];
    if (!best) continue;
    b.field.due = 0;
    SYS.crews.push({ side, ...best, at: 0 });
  }
  for (const c of SYS.crews) {
    const hop = c.way[0];
    if (!hop) {
      land(c);
      c.done = true;
      continue;
    }
    const was = c.at,
      stop = () => {
        c.done = true;
        SYS.puffs.push({ side: c.side, pos: c.pos, t: SYS.t });
      };
    c.at += (dt * SYS.reach) / longestHop() / apart(hop.from.pos, hop.to.pos);
    c.pos = mix(hop.from.pos, hop.to.pos, Math.min(1, c.at));
    if (was < 0.5 && c.at >= 0.5 && cutter(hop.link, c.side)) stop();
    else if ((!was && shut(hop.from, hop.to, c.side)) || (was < 0.9 && c.at >= 0.9 && shut(hop.to, hop.from, c.side))) stop();
    else if (c.at >= 1) {
      c.way = c.way.slice(1);
      c.at = 0;
      // the planet it wanted to go on from was taken
      if (c.way.length && owner(hop.to) !== c.side) c.done = true;
    }
  }
  SYS.crews = SYS.crews.filter((c) => !c.done);
  SYS.puffs = SYS.puffs.filter((x) => SYS.t - x.t < 0.5 * SYS.size.pace);
};
// how much a second a side can mend at a planet, and how much some fleets can break
const mending = (b, side, t, cut, siege) => (helpers(b, side, t, cut, siege).length * MEND) / SYS.crew,
  breaking = (list) => list.reduce((n, f) => n + FLAG.dmg + (f.ships.length - 1) * SMALL.dmg, 0);

// the sides for some fleets to be on round a planet, for a side that takes it: as few crews and guns as it can
const siegeSides = (list, b, side, own, t) => {
  const { axis, level } = b.field.core,
    foe = other(side),
    turns = (dirs) => list.map((_, i) => dirs[i % dirs.length]),
    ways = nextTo(b, foe, t).map((q) => unit(sub(bodyAt(q, t), bodyAt(b, t)))),
    bad = (dirs) => mending(b, foe, t, null, { b, dirs }) + (dirs.filter((d) => Math.abs(Math.asin(dot(d, axis))) < GUNS[level].belt).length / list.length) * GUNS[level].dmg * 1.5;
  return [own, turns([axis]), turns([mul(axis, -1)]), turns([axis, mul(axis, -1)]), ...ways.flatMap((d) => [turns([d]), turns([d, mul(d, -1)])])]
    .map((dirs) => ({ dirs, bad: bad(dirs) }))
    .sort((x, y) => x.bad - y.bad)[0].dirs;
};

// fleets that have a planet to themselves go round to the best sides of it, but for those that you `placed`
const besiege = (side) => {
  for (const b of worlds()) {
    const list = fleetsIn(b.field, side).filter((f) => !f.plan && !f.placed);
    if (!list.length || owner(b) !== other(side) || foesIn(b.field, side).length) continue;
    const dirs = siegeSides(list, b, side, list.map((f) => unit(f.pos)), SYS.t);
    B = b.field;
    list.forEach((f, i) => order(f, B.core, dirs[i]));
    B = SYS;
  }
};

// ---------- where a side sends its fleets by itself. It goes where it can break more than the crews mend, and cuts off
// what it can't. It looks a trip ahead, since the planets will have moved by then
const command = (side) => {
  const foe = other(side),
    mine = fleets().filter((f) => f.side === side),
    then = SYS.t + 49 * Math.sqrt(SYS.size.k),
    going = (to) => mine.filter((f) => f.plan?.to === to || f.with?.to === to || (to.field && f.in === to.field)),
    there = (to) => weight(to.field ? foesIn(to.field, side) : fleetTo(to) ? [to] : SYS.fleets.filter((f) => f.side === foe && apart(f.pos, to.pos) < EDGE * 2)),
    // what it takes to win there: more than the fleets, and to break a planet before its guns do too much
    where = (f, to) => (f.plan ? f.plan.dir : f.in === to.field ? unit(f.pos) : null),
    own = (to, go) => go.map((f) => entry(outside(f), to)),
    enough = (to, list) => {
      const need = there(to) * 1.2;
      if (!to.field?.core || owner(to) !== foe) return weight(list) >= need + 6;
      const go = list.filter((f) => !where(f, to)),
        dirs = [...list.map((f) => where(f, to)).filter(Boolean), ...(go.length ? siegeSides(go, to, side, own(to, go), then) : [])],
        net = breaking(list) - mending(to, foe, then, null, { b: to, dirs }) - there(to);
      return weight(list) >= need + 6 && net > 0 && to.field.core.hp / net < 45;
    },
    // cutting it would leave a planet with less help
    useful = (l) => linked(l, then) === foe && [l.a, l.b].some((b) => mending(b, foe, then, l) < mending(b, foe, then)),
    stays = (f) => {
      if (f.plan) return true;
      if (f.in === SYS) return !!f.with?.to.link && useful(f.with.to);
      const b = f.in.planet,
        foes = there(b);
      if (foes) return foes < weight(going(b)) * 2.2;
      if (b.adrift) return false;
      return owner(b) === side ? SYS.fleets.some((g) => g.side === foe && g.plan?.to === b) : enough(b, going(b));
    },
    free = mine.filter((f) => !stays(f)),
    jobs = [];
  if (!free.length) return;
  const job = (to, good) => {
    const has = going(to),
      near = free.filter((f) => f.in !== to.field).sort((f, h) => apart(whole(f), to.pos) - apart(whole(h), to.pos)),
      go = [];
    if (has.length && enough(to, has)) return;
    while (near.length && !(go.length && enough(to, [...has, ...go]))) go.push(near.shift());
    if (!go.length || !enough(to, [...has, ...go])) return;
    jobs.push({ to, go, good: good - there(to) * 0.15 - go.length * 1.5 - (apart(whole(go[0]), to.pos) / (100 * SYS.size.k)) * 3 + mending(to, side, then) * 0.3 + Math.random() * 3 });
  };
  for (const b of worlds()) {
    if (owner(b) !== side) job(b, owner(b) ? 18 : 13);
    else if (there(b) || SYS.fleets.some((f) => f.side === foe && f.plan?.to === b)) job(b, 17);
  }
  for (const l of SYS.pairs) {
    if (useful(l)) job(l, 11);
    const g = linked(l) === side && cutter(l);
    if (g) job(g, 14);
  }
  for (const b of SYS.bodies) if (b.adrift && fleetsIn(b.field, side).length) job(b, 11);
  const best = jobs.sort((a, b) => b.good - a.good)[0];
  if (!best) return;
  B = SYS;
  const ghosts = best.go.map(outside),
    dirs = own(best.to, best.go),
    cs = courses(ghosts, best.to, dirs);
  best.go.forEach((f, i) => cs[i] && dispatch(f, best.to, dirs[i], cs[i]));
};
