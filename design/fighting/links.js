// ---------- crews. Every planet keeps making small ships, and sends them to whichever planet or fleet of its side needs
// them most. They hop between planets that are near enough to each other, which changes as those go round. That is all a
// link is. A planet with others near it is hard to take because it is mended faster, and so is one far from any of yours
// because nobody comes to your help. A fleet that sits on a link stops the crews that go along it
const REACH = 175, // how far apart planets can be
  CREW = 9, // seconds to make one
  MEND = 40, // how much a crew mends a planet
  FULL = 12, // ships in a fleet with nothing to ask for
  HOP = 10; // seconds for the longest hop

const worlds = () => SYS.bodies.filter((b) => !b.adrift),
  middle = (l, t) => mul(add(bodyAt(l.a, t), bodyAt(l.b, t)), 0.5),
  // every two planets, with the place halfway between them, which is where a fleet stops their crews
  pairs = () => worlds().flatMap((a, i) => worlds().slice(i + 1).map((b) => ({ link: true, name: `${a.name}–${b.name} link`, a, b, pos: middle({ a, b }, 0), v: [0, 0, 0] }))),
  owner = (b) => b.field.core.own,
  inReach = (l, t = SYS.t) => apart(bodyAt(l.a, t), bodyAt(l.b, t)) < REACH * SYS.size.k,
  linked = (l, t) => (owner(l.a) && owner(l.a) === owner(l.b) && inReach(l, t) ? owner(l.a) : ''),
  arrival = (f) => f.plan.since + (f.plan.path.length - 1) * SYS.tick,
  // a fleet of the other side that sits on it at a time
  cutter = (l, side = owner(l.a), t = SYS.t) => SYS.fleets.find((f) => f.side !== side && (f.with?.to === l || (f.plan?.to === l && arrival(f) <= t))),
  beyond = (l, b) => (l.a === b ? l.b : l.b === b ? l.a : null);
// the hops a side's crews can take from a planet, to each place they can get to. They go on from the planets it holds.
// `cut` is a link to count as cut
const routes = (b, side, t = SYS.t, cut) => {
  const l = new Map([[b, []]]);
  for (const [p, way] of l) {
    if (p !== b && owner(p) !== side) continue;
    for (const link of SYS.pairs) {
      const q = beyond(link, p);
      if (q && !l.has(q) && link !== cut && inReach(link, t) && !cutter(link, side, t)) l.set(q, [...way, { link, from: p, to: q }]);
    }
  }
  return l;
};
// the planets of a side whose crews can get to a place
const helpers = (b, side, t, cut) => worlds().filter((p) => owner(p) === side && routes(p, side, t, cut).has(b));

const settleLinks = () => {
  for (const l of SYS.pairs) {
    l.pos = middle(l, SYS.t);
    l.v = mul(sub(middle(l, SYS.t + 0.1), l.pos), 10);
  }
};
// fleets that sit on a link stay on it for as long as there is one, and fight whoever else comes
const guard = () => {
  for (const f of [...SYS.fleets]) {
    if (f.in !== SYS || !f.with?.to.link) continue;
    const foe = SYS.fleets.find((g) => g.side !== f.side && apart(g.pos, f.pos) < EDGE);
    if (!linked(f.with.to)) circleRound(f);
    else if (foe) landfall(f, foe, f.with.d);
  }
};
// what a side is short of at a planet: its defences, and ships in its fleets there. Whoever is under fire goes first
const needs = (b, side) => {
  const { core } = b.field,
    fire = foesIn(b.field, side).length ? 1 : 0,
    coming = SYS.crews.filter((c) => c.goal === b && c.side === side).length,
    planet = core.own === side ? { who: core, short: (GUNS[core.level].hp - core.hp - coming * MEND) / GUNS[core.level].hp } : null,
    few = fleetsIn(b.field, side).sort((f, g) => f.ships.length - g.ships.length)[0],
    fleet = few ? { who: few, short: (FULL - (few.ships.length - 1) - coming) / FULL } : null,
    most = [planet, fleet].filter((x) => x?.short > 0).sort((x, y) => y.short - x.short)[0];
  return most ? { ...most, much: most.short + fire } : null;
};
const land = ({ side, goal }) => {
  const x = needs(goal, side);
  if (!x) return;
  if (x.who.core) x.who.hp = Math.min(GUNS[x.who.level].hp, x.who.hp + MEND);
  else x.who.ships.push({ ...recruit(mul(x.who.pos, -1)), pos: [0, 0, 0] });
};
const sendCrews = (dt) => {
  for (const b of worlds()) {
    const side = owner(b);
    if (!side || (b.field.due = Math.min(CREW, b.field.due + dt)) < CREW) continue;
    const best = [...routes(b, side)].map(([goal, way]) => ({ goal, way, much: (needs(goal, side)?.much ?? 0) - way.length * 0.05 })).sort((x, y) => y.much - x.much)[0];
    if (best.much <= 0) continue;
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
    const was = c.at;
    c.at += (dt * REACH * SYS.size.k) / HOP / apart(hop.from.pos, hop.to.pos);
    c.pos = mix(hop.from.pos, hop.to.pos, Math.min(1, c.at));
    if (was < 0.5 && c.at >= 0.5 && cutter(hop.link, c.side)) {
      c.done = true;
      SYS.lost.push({ side: c.side, link: hop.link, t: SYS.t });
    } else if (c.at >= 1) {
      c.way = c.way.slice(1);
      c.at = 0;
      // the planet it wanted to go on from was taken
      if (c.way.length && owner(hop.to) !== c.side) c.done = true;
    }
  }
  SYS.crews = SYS.crews.filter((c) => !c.done);
  SYS.lost = SYS.lost.filter((x) => SYS.t - x.t < 0.5 * SYS.size.pace);
};
// how much a second a side can mend at a planet, and how much some fleets can break
const mending = (b, side, t, cut) => (helpers(b, side, t, cut).length * MEND) / CREW,
  breaking = (list) => list.reduce((n, f) => n + FLAG.dmg + (f.ships.length - 1) * SMALL.dmg, 0);

// ---------- where a side sends its fleets by itself. It goes where it can break more than the crews mend, and cuts off
// what it can't. It looks a trip ahead, since the planets will have moved by then
const command = (side) => {
  const foe = other(side),
    mine = fleets().filter((f) => f.side === side),
    then = SYS.t + 22 * SYS.size.pace,
    going = (to) => mine.filter((f) => f.plan?.to === to || f.with?.to === to || (to.field && f.in === to.field)),
    there = (to) => weight(to.field ? foesIn(to.field, side) : fleetTo(to) ? [to] : SYS.fleets.filter((f) => f.side === foe && apart(f.pos, to.pos) < EDGE * 2)),
    // what it takes to win there: more than the fleets, and to break a planet before its guns do too much
    enough = (to, list) => {
      const need = there(to) * 1.2;
      if (!to.field?.core || owner(to) !== foe) return weight(list) >= need + 6;
      const net = breaking(list) - mending(to, foe, then) - there(to);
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
    dirs = ghosts.map((f) => entry(f, best.to)),
    cs = courses(ghosts, best.to, dirs);
  best.go.forEach((f, i) => cs[i] && dispatch(f, best.to, dirs[i], cs[i]));
};
