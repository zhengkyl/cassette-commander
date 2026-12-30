// ---------- the spaces fleets move and fight in. A space is a whole system, with a star in the middle, or the battlefield round one
// planet, or a fight in the open with nothing in the middle. They all work the same way at their own scale. Everything here is plain
// data, apart from the ways it points at itself, so that a war can be saved
import { add, cross, len, mix, mul, square, sub, unit, type Vec } from '../maths.ts';
import { type Gate, type Orbit, planetAt, rate, type Side } from './galaxy.ts';

export type Shape = 'sphere' | 'cone' | 'cylinder';
export interface Ship {
  name: string;
  hp: number;
  max: number;
  cd: number; // seconds until it shoots again
  off: Vec; // where it is, from the middle of its fleet
  pos: Vec;
  lead: boolean;
}

export interface Ring {
  n: Vec;
  R: number;
}

// A course is a place and a speed for every tick. What is left of it bends as what it is going to moves
export interface Course {
  path: Vec[];
  vel: Vec[];
  peak: number; // the hardest it has to push
  n: number; // ticks
  T: number;
  tick: number;
  bow: Vec;
  to: Target;
  dir: Vec; // the side of the target that it ends on
  way: Vec;
}
export interface Plan extends Course {
  since: number;
  aside: Vec; // how far it has been nudged off its course
  pace: Vec;
  alone?: boolean; // it flies on to where its target was
  checked?: number;
}

export interface Fleet {
  kind: 'fleet';
  id: number;
  side: Side;
  name: string;
  in: Space;
  ships: Ship[]; // the lead first
  shape: Shape;
  pos: Vec;
  v: Vec;
  axis: Vec;
  u: Vec;
  lift: number; // how far up or down it comes in from
  // it is always doing one of three things: flying a course, holding beside something, or circling
  plan: Plan | null;
  with: { to: Target; d: Vec; want: Vec } | null;
  ring: Ring | null;
  foe: Fleet | null; // the enemy it faces
  stay: boolean; // it was told to wait where it is
  placed: boolean; // you picked its side of a planet
  post: Link | null; // the link it goes back to after a fight
  next: { to: Target; dir: Vec } | null; // what it does once it is in a battle
  clash: string | null; // the name of the fight that it is on its way to
  team: Fleet[] | null; // the ones it stays together with
  trip: { stars: number[]; to: Target | null } | null; // the systems it still goes to, and what to do in the last
}

// a planet, or a fight in the open, which drifts along
export interface World {
  kind: 'planet' | 'clash';
  id: string;
  name: string;
  pos: Vec;
  v: Vec;
  field: Field;
  R: number;
  a: number;
  turn: number;
  on: Orbit;
  pull: number;
  over?: boolean;
}
export interface Moon {
  kind: 'moon';
  pos: Vec;
  R: number;
  a: number;
  turn: number;
  on: Orbit;
  pull: number;
}
// a planet as it is in its own battlefield
export interface Core {
  kind: 'core';
  name: string;
  pos: Vec;
  v: Vec;
  own: Side | '';
  level: number; // its place in GUNS
  axis: Vec;
  hp: number;
  hold: number; // how far it has been taken, from 0 to 1
  taker: Side | '';
  cd: number;
}
// two planets of one side that are near enough to send each other crews. The place is the one halfway
export interface Link {
  kind: 'link';
  name: string;
  a: World;
  b: World;
  pos: Vec;
  v: Vec;
}
// a spot in space. A fleet can `stop` there, or wait there for an enemy that comes by
export interface Place {
  kind: 'place';
  pos: Vec;
  v: Vec;
  stop?: boolean;
  wait?: { e: Fleet; plan: Plan; on: number; at: number };
}
export type Target = Fleet | World | Core | Link | Gate | Place;

export interface Space {
  of: System; // the system that it is in. A system is in itself
  world: World | null; // the planet or the fight that it is round
  t: number;
  dice: number; // where its dice are, so that a copy of it rolls the same
  pos: Vec;
  v: Vec;
  pull: number;
  inner: number; // as near the middle and as far from it as a course may go
  outer: number;
  lane: [number, number]; // where fleets circle
  thrust: number; // the hardest a fleet can push
  tick: number; // between points on a course
  room: number; // how far courses stay from bodies
  fleets: Fleet[];
  shots: { a: Vec; b: Vec; side: Side; t: number; cross?: boolean }[];
  bursts: { p: Vec; side: Side; t: number; big: boolean }[];
}
// the battlefield round a planet, or a fight in the open
export interface Field extends Space {
  world: World;
  core: Core | null;
  moons: Moon[];
  plotted: Record<Side, number>;
  due: number; // how far its next crew is
  round: number; // whose turn it is to get one, with nothing to do
}
export interface Hop {
  link: Link;
  from: World;
  to: World;
}
export interface Crew {
  side: Side;
  goal: World;
  way: Hop[];
  much: number;
  at: number; // how far along its hop
  pos: Vec;
  done?: boolean;
}
export interface System extends Space {
  star: number;
  worlds: World[]; // the planets
  clashes: World[]; // and the fights in the open
  gates: Gate[];
  pairs: Link[];
  crews: Crew[];
  puffs: { side: Side; pos: Vec; t: number }[]; // where a crew was stopped, or a fleet jumped
  reach: number; // how far crews get
  every: number; // hours to make a crew
  due: number; // when the enemy gives its next order here
  turned: number; // and when fleets round a planet change sides
}

export const isSystem = (z: Space): z is System => z === (z.of as Space);
export const isField = (z: Space): z is Field => !!z.world;
export const adrift = (o: { kind: string }) => o.kind === 'clash';
export const isWorld = (o: { kind: string }): o is World => o.kind === 'planet' || o.kind === 'clash';
export const bodies = (sys: System) => [...sys.worlds, ...sys.clashes];
const fields = (sys: System) => bodies(sys).map((b) => b.field);
export const fleetsIn = (z: Space, side: Side) => z.fleets.filter((f) => f.side === side);
export const foesIn = (z: Space, side: Side | '') => z.fleets.filter((f) => f.side !== side);
export const fleetsOf = (sys: System) => [...sys.fleets, ...fields(sys).flatMap((z) => z.fleets)];
export const owner = (b: World) => b.field.core?.own ?? '';
// where a fleet is in its system
export const whole = (f: Fleet) => (isSystem(f.in) ? f.pos : add(f.in.pos, f.pos));
export const lost = (f: Fleet) => !f.ships.length;
export const weight = (list: Fleet[]) => list.reduce((n, f) => n + f.ships.length + 4, 0);

export const EDGE = 14; // of a battlefield

// ---------- where things will be
export const bodyAt = (p: World | Moon, t: number): Vec => {
  if (p.kind !== 'clash') return planetAt(p, t);
  const { of } = p.field,
    R = len(p.pos),
    u = unit(p.pos),
    a = rate(of.pull, R) * (t - of.t);
  return add(mul(u, Math.cos(a) * R), square(u, p.v), Math.sin(a) * R);
};
const speedOf = (p: World): Vec => (p.kind === 'clash' ? p.v : mul(cross(p.on.n, p.pos), p.turn));
export const middle = (l: { a: World; b: World }, t: number) => mix(bodyAt(l.a, t), bodyAt(l.b, t), 0.5);

// circling the middle, on a ring that can lean any way
export const ringFor = (z: Space, rel: Vec, v: Vec): Ring => {
  const n = cross(rel, v);
  return { n: len(n) > 0.05 ? unit(n) : square(unit(rel), [0, 0, 1]), R: Math.max(z.lane[0], Math.min(z.lane[1], len(rel))) };
};
// the point of its ring nearest to a place, and how fast that goes along it
export const onRing = (z: Space, ring: Ring, pos: Vec) => {
  const u = square(ring.n, pos),
    w = rate(z.pull, ring.R);
  return { u, w, p: mul(u, ring.R), v: mul(cross(ring.n, u), ring.R * w) };
};
// how far off a fleet stays from what it goes to
export const gap = (to: Target) => (to.kind === 'core' ? 4 : 2.7);
// All chance in a space comes from its own dice, so what happens in one battle never changes another. From 0 to 1
export const roll = (z: Space) => {
  z.dice = (z.dice + 0x6d2b79f5) | 0;
  let n = Math.imul(z.dice ^ (z.dice >>> 15), z.dice | 1);
  n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
  return ((n ^ (n >>> 14)) >>> 0) / 2 ** 32;
};
// puts everything that moves by itself where it is now
export const settle = (sys: System) => {
  for (const b of bodies(sys)) {
    if (b.kind === 'planet') b.pos = bodyAt(b, sys.t);
    b.v = speedOf(b);
    b.field.pos = b.pos;
    b.field.v = b.v;
  }
};
export const settleLink = (l: Link, t: number) => {
  l.pos = middle(l, t);
  l.v = mul(sub(middle(l, t + 0.1), l.pos), 10);
};
