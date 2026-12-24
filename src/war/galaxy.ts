import { type Axes, cross, len, mul, rnd, sub, TAU, unit, type Vec } from '../maths.ts';
import { sectorOf } from './milkyway.ts';

export type Side = 'us' | 'them';
export interface Star extends Axes {
  id: string;
  name: string;
  at: Vec;
  r: number;
  star: number; // its place in STARS
  side?: Side; // who holds its worlds when a war begins
}

export interface Planet extends Axes {
  id: string;
  name: string;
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

// ---------- the stars of the cluster you play in
export const L = 0.006,
  ROMAN = ['I', 'II', 'III', 'IV', 'V'];
const PLACES: [string, number, number, number, Side?][] = [
  ['Kestrel', -8.0, 7.0, -11.6, 'us'],
  ['Halden', -12.1, 8.2, 8.0, 'us'],
  ['Tansy', -6.4, 13.1, -0.7, 'us'],
  ['Marrow', -6.1, -12.7, -0.1],
  ['Ophir', 1.7, 13.5, -8.8],
  ['Quill', -2.5, 0.6, -3.8],
  ['Lumen', 2.7, 3.3, -14.0],
  ['Anser', -4.0, -5.7, 8.8],
  ['Corvane', 2.0, -7.9, -10.1],
  ['Vesper', -1.7, 2.9, 16.6],
  ['Sable', 2.7, 15.4, 5.9],
  ['Ironwood', 2.7, 3.5, 6.1, 'them'],
  ['Cinder', 6.6, -7.2, 3.3, 'them'],
  ['Thole', 11.2, -1.2, -7.7, 'them'],
];
export const STARS: Star[] = PLACES.map(([name, x, y, z, side], i) => {
  const n = unit([(rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.6, 1]),
    u = unit(cross(n, [0.2, 1, 0.1]));
  return { id: 's' + i, name, at: [x, y, z], r: 0.03 + rnd() * 0.012, n, u, v: cross(n, u), side, star: i };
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
