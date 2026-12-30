// ---------- crews. Every planet keeps making small ships, and sends them to whichever planet or fleet of its side needs them most. While
// nobody needs any they still go round between the planets, so that there are some on every link when a fight starts. They hop between
// planets that are near enough to each other, which changes as those go round. That is all a link is. A planet with others near it is
// hard to take because it is mended faster, and so is one far from any of yours because nobody comes to your help. A fleet that sits on
// a link stops the crews that go along it, and one round a planet with no fleet of its own left stops those that come and go on its side
// of it. Two on opposite sides stop them all
import { angle, apart, dot, mix, mul, sub, TAU, unit, type Vec } from '../maths.ts';
import { arrival } from './courses.ts';
import { FLAG, GUNS, orderAll, overPole, recruit, SMALL } from './fleets.ts';
import { other, type Side } from './galaxy.ts';
import { shipName } from './names.ts';
import { bodyAt, type Crew, type Fleet, fleetsIn, foesIn, type Hop, type Link, owner, roll, type System, type World } from './space.ts';

export const MEND = 80, // how much a crew mends a planet
  HANDS = 2, // or how many ships it adds to a fleet
  FULL = 12, // small ships in a fleet with nothing to ask for
  COVER = 1.75; // how far round a planet a fleet stops crews, as an angle. That is a bit over a quarter turn each way

// what may still change before the time it is asked about: a link that is cut, and fleets that will be round a planet, by their sides of it
export interface Then {
  t?: number;
  cut?: Link | null;
  siege?: { b: World; dirs: Vec[] };
}

export const inReach = (sys: System, l: Link, t = sys.t) => apart(bodyAt(l.a, t), bodyAt(l.b, t)) < sys.reach;
export const linked = (sys: System, l: Link, t?: number): Side | '' =>
  owner(l.a) && owner(l.a) === owner(l.b) && inReach(sys, l, t) ? owner(l.a) : '';
// a fleet of the other side that sits on it at a time
export const cutter = (sys: System, l: Link, side: Side | '' = owner(l.a), t = sys.t) =>
  sys.fleets.find((f) => f.side !== side && (f.with?.to === l || (f.plan?.to === l && arrival(f) <= t)));
export const beyond = (l: Link, b: World) => (l.a === b ? l.b : l.b === b ? l.a : null);

// whether crews of a side can't get past the fleets round a planet, on the way between it and another
export const shut = (b: World, q: World, side: Side, { t = b.field.of.t, siege }: Then = {}) => {
  if (fleetsIn(b.field, side).length) return false;
  const round = [...foesIn(b.field, side).map((f) => unit(f.pos)), ...(siege?.b === b ? siege.dirs : [])];
  if (!round.length) return false;
  const way = unit(sub(bodyAt(q, t), bodyAt(b, t)));
  return round.some((d) => angle(d, way) < COVER);
};

// when two planets get near enough to each other or too far apart, in hours from now. That goes by the angle between them, which is
// looked at every so often, and then closely between two looks where it is near once and not the other time
export const flips = (sys: System, { a, b }: Pick<Link, 'a' | 'b'>, most: number) => {
  const near = (a.R ** 2 + b.R ** 2 - sys.reach ** 2) / (2 * a.R * b.R);
  if (Math.abs(near) >= 1) return [];
  const [uu, uv, vu, vv] = [a.on.u, a.on.v].flatMap((x) => [b.on.u, b.on.v].map((y) => dot(x, y))),
    close = (t: number) => {
      const [p, q] = [a, b].map((o) => o.a + o.turn * (sys.t + t));
      return Math.cos(p) * (uu * Math.cos(q) + uv * Math.sin(q)) + Math.sin(p) * (vu * Math.cos(q) + vv * Math.sin(q)) > near;
    },
    step = TAU / 24 / (Math.abs(a.turn) + Math.abs(b.turn)),
    at: number[] = [];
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
// the stretches of time that two planets are near each other, in the hours to come
export const spans = (sys: System, l: Link, most: number): [from: number, end: number][] => {
  const at = [0, ...flips(sys, l, most), most];
  return at
    .slice(1)
    .map((end, i): [number, number] => [at[i], end])
    .filter(([from, end]) => inReach(sys, l, sys.t + (from + end) / 2));
};

// the links of a system that are in reach at a time. The same few times are asked about over and over
const known = new WeakMap<System, { t: number; at: Map<number, Link[]> }>();
export const reached = (sys: System, t = sys.t) => {
  let k = known.get(sys);
  if (k?.t !== sys.t) known.set(sys, (k = { t: sys.t, at: new Map() }));
  let l = k.at.get(t);
  if (!l) k.at.set(t, (l = sys.pairs.filter((l) => inReach(sys, l, t))));
  return l;
};

// the hops a side's crews can take from a planet, to each place they can get to. They go on from the planets it holds
const routes = (b: World, side: Side, then: Then = {}) => {
  const sys = b.field.of,
    l = new Map<World, Hop[]>([[b, []]]);
  for (const [p, way] of l) {
    if (p !== b && owner(p) !== side) continue;
    for (const link of reached(sys, then.t)) {
      const q = beyond(link, p);
      if (!q || l.has(q) || link === then.cut) continue;
      if (!cutter(sys, link, side, then.t) && !shut(p, q, side, then) && !shut(q, p, side, then)) l.set(q, [...way, { link, from: p, to: q }]);
    }
  }
  return l;
};
// the planets of a side whose crews can get to a place, and the ones among them that are next to it, which is where they come in from
// A way that can be flown one way can be flown back, so they are looked for from there
const helpers = (b: World, side: Side, then?: Then) => [...routes(b, side, then)].filter(([p]) => owner(p) === side).map(([p, way]) => ({ p, way }));
export const senders = (b: World, side: Side, then?: Then) =>
  helpers(b, side, then)
    .filter(({ way }) => way.length === 1)
    .map(({ p }) => p);
// the planets next to one of a side, which its crews come and go by
export const nextTo = (b: World, side: Side, t?: number) =>
  reached(b.field.of, t).flatMap((l) => {
    const q = beyond(l, b);
    return q && owner(b) === side && owner(q) === side ? [q] : [];
  });

// what a side is short of at a planet: its defences, and ships in its fleets there. Whoever is under fire goes first, and can't have too
// many. Otherwise those already on their way count
const needs = (b: World, side: Side, landing?: boolean) => {
  const core = b.field.core!,
    fire = foesIn(b.field, side).length ? 1 : 0,
    coming = fire || landing ? 0 : b.field.of.crews.filter((c) => c.goal === b && c.side === side).length,
    most = GUNS[core.level].hp,
    few = fleetsIn(b.field, side).sort((f, g) => f.ships.length - g.ships.length)[0],
    list: { who: Fleet | null; short: number }[] = [];
  if (core.own === side) list.push({ who: null, short: (most - core.hp - coming * MEND) / most });
  if (few) list.push({ who: few, short: (FULL - (few.ships.length - 1) - coming * HANDS) / FULL });
  const [x] = list.filter((x) => x.short > 0).sort((x, y) => y.short - x.short);
  return x ? { ...x, much: x.short + fire } : null;
};
const land = ({ side, goal }: Crew) => {
  const x = needs(goal, side, true),
    core = goal.field.core!;
  if (!x) return;
  if (!x.who) core.hp = Math.min(GUNS[core.level].hp, core.hp + MEND);
  else for (let i = 0; i < HANDS; i++) x.who.ships.push(recruit(shipName(side), roll(goal.field), mul(x.who.pos, -1)));
};
export const sendCrews = (sys: System, dt: number) => {
  for (const b of sys.worlds) {
    const side = owner(b),
      z = b.field;
    if (!side || (z.due = Math.min(sys.every, z.due + dt)) < sys.every) continue;
    const all = [...routes(b, side)]
        .map(([goal, way]) => ({ goal, way, much: (needs(goal, side)?.much ?? 0) - way.length * 0.05 }))
        .sort((x, y) => y.much - x.much),
      near = all.filter(({ goal, way }) => way.length === 1 && owner(goal) === side);
    // with nothing to do it goes to the planets next to it in turn
    const best = all[0].much > 0 ? all[0] : near.length ? near[(z.round = (z.round + 1) % near.length)] : null;
    if (!best) continue;
    z.due = 0;
    sys.crews.push({ side, ...best, at: 0, pos: b.pos });
  }
};
export const flyCrews = (sys: System, dt: number) => {
  if (!sys.crews.length) return;
  // the longest hop takes what a fleet takes that pushes half the way and then slows down again
  const speed = sys.reach / (2 * Math.sqrt(sys.reach / sys.thrust));
  for (const c of sys.crews) {
    const hop = c.way[0];
    if (!hop) {
      land(c);
      c.done = true;
      continue;
    }
    const { from, to, link } = hop,
      was = c.at;
    c.at += (dt * speed) / apart(from.pos, to.pos);
    c.pos = mix(from.pos, to.pos, Math.min(1, c.at));
    // it can be stopped as it leaves, half the way, and just before it lands
    if (
      (!was && shut(from, to, c.side)) ||
      (was < 0.5 && c.at >= 0.5 && cutter(sys, link, c.side)) ||
      (was < 0.9 && c.at >= 0.9 && shut(to, from, c.side))
    ) {
      c.done = true;
      sys.puffs.push({ side: c.side, pos: c.pos, t: sys.t });
    } else if (c.at >= 1) {
      c.way = c.way.slice(1);
      c.at = 0;
      // the planet it wanted to go on from was taken
      if (c.way.length && owner(to) !== c.side) c.done = true;
    }
  }
  if (sys.crews.some((c) => c.done)) sys.crews = sys.crews.filter((c) => !c.done);
};
// how much an hour a side can mend at a planet, and how much some fleets can break
export const mending = (b: World, side: Side, then?: Then) => (helpers(b, side, then).length * MEND) / b.field.of.every;
export const breaking = (list: Fleet[]) => list.reduce((n, f) => n + FLAG.dmg + (f.ships.length - 1) * SMALL.dmg, 0);

// the sides for some fleets to be on round a planet, to take it: as few crews and guns as it can. `own` are the sides they are on already
export const siegeSides = (list: Fleet[], b: World, side: Side, own: Vec[], t: number): Vec[] => {
  const { axis, level } = b.field.core!,
    foe = other(side),
    guns = GUNS[level],
    turns = (dirs: Vec[]) => list.map((_, i) => dirs[i % dirs.length]),
    ways = nextTo(b, foe, t).map((q) => unit(sub(bodyAt(q, t), bodyAt(b, t)))),
    bad = (dirs: Vec[]) =>
      mending(b, foe, { t, siege: { b, dirs } }) + (dirs.filter((d) => overPole(d, axis) < guns.belt).length / list.length) * guns.dmg * 1.5;
  return [own, turns([axis]), turns([mul(axis, -1)]), turns([axis, mul(axis, -1)]), ...ways.flatMap((d) => [turns([d]), turns([d, mul(d, -1)])])]
    .map((dirs) => ({ dirs, bad: bad(dirs) }))
    .sort((x, y) => x.bad - y.bad)[0].dirs;
};
// fleets that have a planet to themselves go round to the best sides of it, but for those that you `placed`
export const besiege = (sys: System, side: Side) => {
  for (const b of sys.worlds) {
    const list = fleetsIn(b.field, side).filter((f) => !f.plan && !f.placed);
    if (!list.length || owner(b) !== other(side) || foesIn(b.field, side).length) continue;
    const own = list.map((f) => unit(f.pos));
    orderAll(list, b.field.core!, siegeSides(list, b, side, own, sys.t));
  }
};
