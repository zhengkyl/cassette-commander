import { add, type Axes, cross, dot, len, level, mul, rnd, sub, TAU, unit, type Vec, Z } from '../maths.ts';
import { CREATURES, linksOf, partOf } from './creatures.ts';
import { sectorOf, SECTORS } from './milkyway.ts';

export type Side = 'us' | 'them';
export const other = (side: Side): Side => (side === 'us' ? 'them' : 'us');

// ---------- a system has lengths of its own, in which a planet is GLOBE wide from its middle. The war in it is worked out in those
export const GLOBE = 2,
  LAST = 10000, // how far out the last planet of a system is
  GATE = 11000, // and its jump gates
  RIM = 12400, // and where it ends
  UNIT = 1.42 / RIM; // one of them, in the lengths of the galaxy

export interface Star extends Axes {
  id: string;
  name: string;
  code: string; // the same in short
  at: Vec;
  r: number;
  star: number; // its place in STARS
  side?: Side; // who holds its planets when a war begins
}

// the plane of an orbit, from its first point `u`
export type Orbit = Axes;
export interface Moon {
  R: number;
  a: number;
  on: Orbit;
}

export interface Planet {
  id: string;
  name: string;
  code: string;
  short: string; // its number alone
  star: number;
  R: number; // the size of its orbit
  a: number; // where on it at time 0
  turn: number; // radians an hour
  on: Orbit;
  defence: number; // how strong, by its place in GUNS
  ring: boolean;
  moons: Moon[];
  axis: Vec;
}

// a satellite that stands still in the direction of another system. Fleets come and go through it
export interface Gate {
  kind: 'gate';
  id: string;
  name: string;
  star: number;
  to: number; // the star it leads to
  way: Vec;
  pos: Vec;
  out: Vec; // how fast fleets fly through
}

export type Body = Star | Planet | Gate;
export const isStar = (b: Body): b is Star => 'at' in b;
export const isGate = (b: Body): b is Gate => 'to' in b;

// ---------- the stars of the sector you play in, and the gates between them
export const STARS: Star[] = Object.keys(CREATURES[0].at).map((code, i, { length }) => {
  const n = unit([(rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.6, 1]),
    u = unit(cross(n, [0.2, 1, 0.1])),
    side = i < 3 ? 'us' : i >= length - 3 ? 'them' : undefined;
  return { id: 's' + i, name: partOf(code), code, at: SECTORS[0].stars[i], r: 0.018 + rnd() * 0.009, n, u, v: cross(n, u), side, star: i };
});

// a place in a system, as one in the galaxy, and back
export const outOf = (s: Star, [x, y, z]: Vec): Vec =>
  [0, 1, 2].map((i) => s.at[i] + (s.u[i] * x + s.v[i] * y + s.n[i] * z) * UNIT) as Vec;
export const into = (s: Star, p: Vec): Vec => {
  const o = mul(sub(p, s.at), 1 / UNIT);
  return [dot(o, s.u), dot(o, s.v), dot(o, s.n)];
};

const gateTo = (from: Star, to: Star): Gate => {
  const o = unit(sub(to.at, from.at)),
    way: Vec = [dot(o, from.u), dot(o, from.v), dot(o, from.n)];
  return { kind: 'gate', id: `j${from.star}-${to.star}`, name: to.name, star: from.star, to: to.star, way, pos: mul(way, GATE), out: mul(way, 20) };
};
export const GATES: Gate[] = linksOf(CREATURES[0]).flatMap(([a, b]) => [gateTo(STARS[a], STARS[b]), gateTo(STARS[b], STARS[a])]);
export const gatesOf = (star: number) => GATES.filter((d) => d.star === star);

// how many jumps every star is from one
export const jumpsFrom = (star: number) => {
  const l = STARS.map(() => Infinity),
    queue = [star];
  l[star] = 0;
  for (const i of queue)
    for (const { to } of gatesOf(i))
      if (l[to] === Infinity) {
        l[to] = l[i] + 1;
        queue.push(to);
      }
  return l;
};
// the stars on the shortest way from one to another, without the first
export const wayTo = (from: number, to: number): number[] => {
  const left = jumpsFrom(to),
    way: number[] = [];
  for (let i = from; i !== to; way.push(i)) i = gatesOf(i).find((d) => left[d.to] < left[i])!.to;
  return way;
};

// ---------- planets
// the plane of an orbit. It crosses the level at the angle `node` and leans by an angle, so that the half of it from there on is
// above the level, and the other half below
export const orbit = (node: number, by: number): Orbit => {
  const u = level(node),
    v = add(mul(level(node + TAU / 4), Math.cos(by)), Z, Math.sin(by));
  return { u, v, n: cross(u, v) };
};
export const along = ({ u, v }: Orbit, a: number) => add(mul(u, Math.cos(a)), v, Math.sin(a));
// how fast something goes round a middle that pulls so hard
export const rate = (pull: number, R: number) => Math.sqrt(pull / Math.max(R, 1) ** 3);

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'],
  LEAN = 4, // the most degrees that an orbit leans
  YEAR = 520; // hours for the first planet to go round
// Each planet is so many times as far out as the one before, with a wide gap in the middle if there are enough of them. Crews get
// a bit further than the first two are ever apart, and the last planet is just too far out for them
const spread = (count: number) => {
  const first = 1100 - Math.max(0, count - 6) * 58,
    gap = count > 4 ? Math.ceil((count - 1) / 2) : count,
    out = (times: number, i: number) => first * times ** (i < gap ? i : i + 1),
    reach = (times: number) => 1.2 * (first + out(times, 1));
  let times = 1;
  while (out(times, count - 2) + reach(times) * 1.02 < LAST) times += 0.001;
  return { reach: reach(times), at: Array.from({ length: count }, (_, i) => (i === count - 1 ? LAST : out(times, i))) };
};
// how far crews get in each system
export const REACH: number[] = [];
export const PULL: number[] = []; // and how hard its star pulls

const moonsOf = (): Moon[] => {
  const many = Math.floor(rnd() * 2.6);
  return Array.from({ length: many }, (_, i) => ({ R: 7.5 + i * 3 + rnd(), a: rnd() * TAU, on: orbit(rnd() * TAU, (rnd() - 0.5) * 2.4) }));
};
export const PLANETS: Planet[] = STARS.flatMap((s, star) => {
  const count = 3 + Math.floor(rnd() ** 1.6 * 10),
    { reach, at } = spread(count);
  REACH.push(reach);
  PULL.push((TAU / YEAR) ** 2 * at[0] ** 3);
  return at.map((R, i): Planet => {
    const last = i === count - 1,
      lean = 0.3 + rnd() * 1.1;
    return {
      id: `p${star}-${i}`,
      name: s.name + ' ' + ROMAN[i],
      code: s.code + ' ' + ROMAN[i],
      short: ROMAN[i],
      star,
      R,
      a: rnd() * TAU,
      turn: rate(PULL[star], R),
      on: orbit(rnd() * TAU, ((0.5 + rnd() * 0.5) * LEAN * TAU) / 360),
      defence: !i ? 0 : i % 4 === 3 && !last ? 2 : 1,
      ring: rnd() > 0.72,
      moons: last ? [] : moonsOf(),
      axis: add(mul(level(rnd() * TAU), Math.sin(lean)), Z, Math.cos(lean)),
    };
  });
});

export const BODY: Record<string, Body> = Object.fromEntries([...STARS, ...PLANETS, ...GATES].map((b) => [b.id, b]));
// a random direction
const any = (): Vec => {
  const z = rnd() * 2 - 1,
    a = rnd() * TAU,
    q = Math.sqrt(1 - z * z);
  return [Math.cos(a) * q, Math.sin(a) * q, z];
};
export const DUST = Array.from({ length: 620 }, (_, i) =>
  mul(any(), i % 5 ? 21 * Math.cbrt(rnd()) * (0.75 + rnd() * 0.5) : 24 + rnd() * 26),
);

// where a planet is in its system
export const planetAt = (p: { on: Orbit; a: number; turn: number; R: number }, t: number) => mul(along(p.on, p.a + p.turn * t), p.R);
// and where a star, planet, gate or sector is in the galaxy
export const where = (id: string, t: number): Vec => {
  const sector = sectorOf(id);
  if (sector) return sector.at;
  const b = BODY[id];
  return isStar(b) ? b.at : outOf(STARS[b.star], isGate(b) ? b.pos : planetAt(b, t));
};

export const nearest = <T extends Body>(list: T[], p: Vec, t: number): [T, number] => {
  let b = list[0],
    d = Infinity;
  for (const x of list) {
    const q = len(sub(where(x.id, t), p));
    if (q < d) {
      d = q;
      b = x;
    }
  }
  return [b, d];
};
