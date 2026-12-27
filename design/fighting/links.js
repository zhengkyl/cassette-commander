// ---------- who holds what in a system. Two planets are in reach of each other while they are near enough, which changes
// as they go round. Two of one side in reach are linked, and a linked planet can't be taken. So first it has to be cut
// off, by its orbit or by a fleet that sits on the link, and then it can be taken from a planet in reach of it
const REACH = 175;

const worlds = () => SYS.bodies.filter((b) => !b.adrift),
  middle = (l, t) => mul(add(bodyAt(l.a, t), bodyAt(l.b, t)), 0.5),
  // every two planets, with the place halfway between them, which is where a fleet cuts their link
  pairs = () => worlds().flatMap((a, i) => worlds().slice(i + 1).map((b) => ({ link: true, name: `${a.name}–${b.name} link`, a, b, pos: middle({ a, b }, 0), v: [0, 0, 0] }))),
  owner = (b) => b.field.core.own,
  inReach = (l, t = SYS.t) => apart(bodyAt(l.a, t), bodyAt(l.b, t)) < REACH * SYS.size.k,
  linked = (l, t) => (owner(l.a) && owner(l.a) === owner(l.b) && inReach(l, t) ? owner(l.a) : ''),
  arrival = (f) => f.plan.since + (f.plan.path.length - 1) * SYS.tick,
  // a fleet of the other side that sits on it at a time
  cutter = (l, t = SYS.t) => SYS.fleets.find((f) => f.side !== owner(l.a) && (f.with?.to === l || (f.plan?.to === l && arrival(f) <= t))),
  beyond = (l, b) => (l.a === b ? l.b : l.b === b ? l.a : null);
// how a planet stands at a time: the links that hold it, and the planets in reach that a side could take it from.
// `cut` is a link to count as cut
const standing = (b, side, t = SYS.t, cut) => {
  const near = SYS.pairs.filter((l) => beyond(l, b) && inReach(l, t));
  return {
    held: near.filter((l) => linked(l, t) && l !== cut && !cutter(l, t)),
    from: near.map((l) => beyond(l, b)).filter((o) => owner(o) === side),
  };
};
const takeable = (b, side, t, cut) => {
  const { held, from } = standing(b, side, t, cut);
  return owner(b) !== side && !held.length && from.length > 0;
};
// when a planet's links will have broken by themselves, or null if that is a long way off
const cutOff = (b, side, t) => {
  for (let i = 0; i < 400; i++) if (takeable(b, side, t + i * SYS.tick)) return t + i * SYS.tick;
  return null;
};
// all the planets that are linked with one, and itself
const group = (b) => {
  const l = [b];
  for (const p of l) for (const { held } of [standing(p, '')]) for (const x of held) if (!l.includes(beyond(x, p))) l.push(beyond(x, p));
  return l;
};

const settleLinks = () => {
  for (const l of SYS.pairs) {
    l.pos = middle(l, SYS.t);
    l.v = mul(sub(middle(l, SYS.t + 0.1), l.pos), 10);
  }
  for (const b of worlds()) b.field.core.open = { us: takeable(b, 'us'), them: takeable(b, 'them') };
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
// planets make small ships, which go along the links to whichever fleet has the fewest
const reinforce = (b, dt) => {
  const z = b.field;
  if (!z.core.own || (z.due += dt) < 9) return;
  z.due = 0;
  const f = group(b)
    .flatMap((p) => fleetsIn(p.field, z.core.own))
    .sort((a, b) => a.ships.length - b.ships.length)[0];
  if (f && f.ships.length < 12) f.ships.push({ ...recruit(mul(f.pos, -1)), pos: [0, 0, 0] });
};

// ---------- where a side sends its fleets by itself. It takes what it can take, cuts off what it can't, and helps where
// it is attacked. It looks a trip ahead, since the planets will have moved by then
const command = (side) => {
  const foe = other(side),
    mine = fleets().filter((f) => f.side === side),
    then = SYS.t + 22 * SYS.size.pace,
    going = (to) => weight(mine.filter((f) => f.plan?.to === to || f.with?.to === to || (to.field && f.in === to.field))),
    there = (to) => weight(to.field ? foesIn(to.field, side) : fleetTo(to) ? [to] : SYS.fleets.filter((f) => f.side === foe && apart(f.pos, to.pos) < EDGE * 2)),
    // cutting it would open a planet at one of its ends
    useful = (l) => linked(l, then) === foe && [l.a, l.b].some((b) => takeable(b, side, then, l)),
    stays = (f) => {
      if (f.plan) return true;
      if (f.in === SYS) return !!f.with?.to.link && useful(f.with.to);
      const b = f.in.planet,
        foes = there(b);
      if (foes) return foes < going(b) * 2.2;
      if (b.adrift) return false;
      return owner(b) === side ? SYS.fleets.some((g) => g.side === foe && g.plan?.to === b) : takeable(b, side) || takeable(b, side, then);
    },
    free = mine.filter((f) => !stays(f)),
    jobs = [];
  if (!free.length) return;
  const job = (to, good) => {
    const foes = there(to),
      has = going(to),
      near = free.filter((f) => f.in !== to.field).sort((f, h) => apart(whole(f), to.pos) - apart(whole(h), to.pos)),
      go = [];
    if (has > foes * 1.2 + 4) return;
    while (near.length && has + weight(go) < foes * 1.2 + 6) go.push(near.shift());
    if (!go.length || has + weight(go) < foes * 1.05) return;
    jobs.push({ to, go, good: good - foes * 0.15 - (apart(whole(go[0]), to.pos) / (100 * SYS.size.k)) * 3 + Math.random() * 3 });
  };
  for (const b of worlds()) {
    if (owner(b) === side) {
      const coming = there(b) || SYS.fleets.some((f) => f.side === foe && f.plan?.to === b);
      if (coming && takeable(b, foe, then)) job(b, 17);
    } else if (takeable(b, side, then)) job(b, owner(b) ? 16 : 13);
  }
  for (const l of SYS.pairs) {
    if (useful(l)) job(l, 12);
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
