// ---------- battles: who shoots at whom, and what a fleet does in one by itself
import { add, angle, apart, len, mul, sub, unit, type Vec } from '../maths.ts';
import { FLAG, GUNS, move, order, overPole, settleShips, SHAPES, sideFor, SMALL } from './fleets.ts';
import { GLOBE, type Side } from './galaxy.ts';
import { bodyAt, type Core, type Field, type Fleet, fleetsIn, foesIn, roll, type Ship, type Space } from './space.ts';

const GUNS_REACH = 5.4; // how far a planet shoots, from its middle

// small ships without a lead go to the nearest one left
const enlist = (z: Space, side: Side, s: Ship) => {
  const l = fleetsIn(z, side);
  if (!l.length) return;
  const far = (f: Fleet) => apart(f.pos, s.pos) + f.ships.length * 0.6,
    f = l.reduce((a, b) => (far(b) < far(a) ? b : a));
  s.off = sub(s.pos, f.pos);
  f.ships.push(s);
};
const strike = (s: Ship, f: Fleet, n: number) => {
  const z = f.in;
  s.hp -= n;
  if (s.hp > 0 || !f.ships.includes(s)) return;
  z.bursts.push({ p: s.pos, t: 0, side: f.side, big: s.lead });
  if (!s.lead) return void f.ships.splice(f.ships.indexOf(s), 1);
  z.fleets.splice(z.fleets.indexOf(f), 1);
  for (const x of f.ships.slice(1)) enlist(z, f.side, x);
  f.ships = [];
};
// what a shot is worth between two fleets, by which sides of them face each other
const worth = (f: Fleet, g: Fleet) => {
  const d = unit(sub(g.pos, f.pos));
  return SHAPES[f.shape].hit(angle(f.axis, d)) * SHAPES[g.shape].take(angle(g.axis, mul(d, -1)));
};
const CROSSFIRE = 1.6;
// whether another fleet helps this one to catch an enemy between them
const caught = (f: Fleet, g: Fleet) => {
  const from = (h: Fleet) => unit(sub(h.pos, g.pos));
  return fleetsIn(f.in, f.side).some((h) => h !== f && apart(h.pos, g.pos) < 9 && angle(from(h), from(f)) > 1.9);
};
const shoot = (z: Field, f: Fleet, dt: number) => {
  const foes = foesIn(z, f.side).filter((g) => apart(g.pos, f.pos) < 9);
  if (!foes.length && (!z.core?.own || z.core.own === f.side || z.core.hp <= 0)) return;
  for (const s of f.ships) {
    if ((s.cd -= dt) > 0) continue;
    const { range, dmg } = s.lead ? FLAG : SMALL,
      seen = foes
        .flatMap((g) => g.ships.map((t) => ({ t, g, d: apart(t.pos, s.pos) })))
        .filter(({ d }) => d < range)
        .sort((a, b) => a.d - b.d);
    if (seen.length) {
      const { t, g } = seen[Math.floor(roll(z) * Math.min(4, seen.length))],
        both = caught(f, g),
        n = worth(f, g) * (both ? CROSSFIRE : 1);
      z.shots.push({ a: s.pos, b: t.pos, side: f.side, t: 0, cross: both || n > 1.7 });
      strike(t, g, dmg * n);
    } else {
      const p = z.core;
      if (!p?.own || p.own === f.side || p.hp <= 0 || len(s.pos) > range + GLOBE) continue;
      p.hp -= dmg;
      z.shots.push({ a: s.pos, b: mul(unit(s.pos), GLOBE), side: f.side, t: 0 });
    }
    s.cd = 0.8 + roll(z) * 0.4;
  }
};
// a planet shoots at who comes near, but not over its poles. Once its defences are down it is taken by who has it to themselves
const guns = (z: Field, p: Core, dt: number) => {
  const sides = new Set(z.fleets.filter((f) => len(f.pos) < 5.5).map((f) => f.side)),
    taker = sides.size === 1 ? [...sides][0] : '';
  if (taker && taker !== p.own && p.hp <= 0) {
    p.hold += dt / 2.5;
    p.taker = taker;
    if (p.hold >= 1) Object.assign(p, { own: taker, hold: 0, hp: 4 });
    return;
  }
  p.hold = Math.max(0, p.hold - dt / 2);
  if (!p.own) return;
  const { dmg, belt } = GUNS[p.level],
    on = foesIn(z, p.own)
      .filter((f) => len(f.pos) < 8)
      .flatMap((f) => f.ships.filter((s) => len(s.pos) < GUNS_REACH && overPole(unit(s.pos), p.axis) <= belt).map((s) => ({ s, f })));
  if (!on.length || p.hp <= 0 || (p.cd -= dt) > 0) return;
  const { s, f } = on[Math.floor(roll(z) * on.length)];
  p.cd = 0.35;
  z.shots.push({ a: mul(unit(s.pos), GLOBE), b: s.pos, side: p.own, t: 0 });
  strike(s, f, dmg);
};

// what the fleets of a side do by themselves. Yours only go for what is nearest, by the shortest way
const plot = (z: Field, side: Side) => {
  const clever = side === 'them';
  for (const f of fleetsIn(z, side)) {
    if (f.plan || f.stay) continue;
    if (f.with) {
      // slides round to a weak side of a fleet, now and then
      const { to } = f.with;
      if (clever && to.kind === 'fleet' && roll(z) < 0.2) order(f, to, sideFor(f, to));
      continue;
    }
    const after = (o: Fleet) => fleetsIn(z, side).filter((g) => g.with?.to === o || g.plan?.to === o).length,
      good = (o: Fleet | Core) =>
        (o.kind === 'fleet' ? 12 + (clever ? after(o) * 9 - o.ships.length * 0.5 : 0) : o.own ? 5 - o.hp * 0.015 : 8) -
        apart(o.pos, f.pos) * 0.5 +
        roll(z) * 3,
      best = [...foesIn(z, side), ...(z.core ? [z.core] : [])].map((o) => ({ o, n: good(o) })).sort((a, b) => b.n - a.n)[0];
    if (!best) continue;
    const front = unit(sub(f.pos, best.o.pos)),
      about: Vec = unit([roll(z) - 0.5, roll(z) - 0.5, roll(z) - 0.5]);
    order(f, best.o, !clever ? front : roll(z) < 0.5 ? sideFor(f, best.o) : unit(add(front, about)));
  }
};

// a moment for the fleets of a space, which ends at its time. Whoever is being followed moves first
export const fly = (z: Space, dt: number) => {
  const depth = (f: Fleet, n = 0): number => (f.with?.to.kind === 'fleet' && n < 6 ? depth(f.with.to, n + 1) + 1 : 0);
  for (const f of [...z.fleets].sort((a, b) => depth(a) - depth(b))) move(f, dt);
  for (const f of z.fleets) settleShips(f, dt);
};
// and one of a battlefield
export const fight = (z: Field, dt: number) => {
  for (const side of ['us', 'them'] as const) {
    if ((z.plotted[side] += dt) < 2.5) continue;
    z.plotted[side] = 0;
    plot(z, side);
  }
  for (const m of z.moons) m.pos = bodyAt(m, z.t);
  fly(z, dt);
  for (const f of [...z.fleets]) shoot(z, f, dt);
  if (z.core) guns(z, z.core, dt);
  for (const s of [...z.shots, ...z.bursts]) s.t += dt;
  z.shots = z.shots.filter((s) => s.t < 0.14);
  z.bursts = z.bursts.filter((s) => s.t < 0.6);
};
