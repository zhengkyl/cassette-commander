import { type Axes, cross, len, mul, rnd, sub, TAU, unit, type Vec } from '../maths.ts';
import { CREATURES, partOf } from './creatures.ts';
import { sectorOf, SECTORS } from './milkyway.ts';

export type Side = 'us' | 'them';
export interface Star extends Axes {
  id: string;
  name: string;
  code: string; // the same in short
  at: Vec;
  r: number;
  star: number; // its place in STARS
  side?: Side; // who holds its worlds when a war begins
}

export interface Planet extends Axes {
  id: string;
  name: string;
  code: string;
  star: number;
  R: number; // the size of its orbit
  a: number; // where on it at time 0
  T: number; // hours to go round
  r: number;
  ring: boolean;
  moon: number; // how far out its moon is, or 0
  ma: number;
  axis: Axes;
  way: Axes; // the moon's orbit
}

export type Body = Star | Planet;
export const isStar = (b: Body): b is Star => 'at' in b;

// ---------- the stars of the sector you play in
export const L = 0.006,
  ROMAN = ['I', 'II', 'III', 'IV', 'V'];
export const STARS: Star[] = Object.keys(CREATURES[0].at).map((code, i, { length }) => {
  const n = unit([(rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.6, 1]),
    u = unit(cross(n, [0.2, 1, 0.1])),
    side = i < 3 ? 'us' : i >= length - 3 ? 'them' : undefined;
  return { id: 's' + i, name: partOf(code), code, at: SECTORS[0].stars[i], r: 0.03 + rnd() * 0.012, n, u, v: cross(n, u), side, star: i };
});

// a random direction, and three directions square to each other built on it
const any = (): Vec => {
    const z = rnd() * 2 - 1,
      a = rnd() * TAU,
      q = Math.sqrt(1 - z * z);
    return [Math.cos(a) * q, Math.sin(a) * q, z];
  },
  basis = (n: Vec): Axes => {
    const u = unit(cross(n, Math.abs(n[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]));
    return { n, u, v: cross(n, u) };
  };
export const PLANETS: Planet[] = STARS.flatMap((s, i) =>
  Array.from({ length: 3 + Math.floor(rnd() * 3) }, (_, k) => {
    const R = (0.2 + k * 0.2 + rnd() * 0.08) * (1 + k * 0.08);
    return {
      id: 'p' + i + '-' + k,
      name: s.name + ' ' + ROMAN[k],
      code: s.code + ' ' + ROMAN[k],
      star: i,
      R,
      a: rnd() * TAU,
      T: 24 * (50 + 420 * R ** 1.5),
      r: 0.004 + rnd() * rnd() * 0.009,
      ring: rnd() > 0.72,
      moon: rnd() > 0.4 ? 0.05 + rnd() * 0.016 : 0,
      ma: rnd() * TAU,
      axis: basis(any()),
      way: basis(any()),
      n: s.n,
      u: s.u,
      v: s.v,
    };
  }),
);

export const BODY: Record<string, Body> = Object.fromEntries([...STARS, ...PLANETS].map((b) => [b.id, b]));
export const DUST = Array.from({ length: 620 }, (_, i) =>
  mul(any(), i % 5 ? 21 * Math.cbrt(rnd()) * (0.75 + rnd() * 0.5) : 24 + rnd() * 26),
);

export const where = (id: string, t: number): Vec => {
  const sector = sectorOf(id);
  if (sector) return sector.at;
  const b = BODY[id];
  if (isStar(b)) return b.at;
  const s = STARS[b.star],
    a = b.a + (TAU * t) / b.T,
    c = Math.cos(a) * b.R,
    d = Math.sin(a) * b.R;
  return [s.at[0] + b.u[0] * c + b.v[0] * d, s.at[1] + b.u[1] * c + b.v[1] * d, s.at[2] + b.u[2] * c + b.v[2] * d];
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
