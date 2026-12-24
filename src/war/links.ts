// ---------- which sectors the jump gates join: a middle where everything is joined, a road along each arm of the galaxy, and spokes
// that cross from arm to arm
import { len, sub, TAU, type Vec } from '../maths.ts';

export interface Link {
  a: number;
  b: number;
  long: boolean; // a main road, drawn wider
}
export interface Disc {
  at: Vec[];
  out: number[]; // how far from the middle each sector is, in kiloparsecs
  round: number[]; // and how far round, in radians
  arm: number[]; // the arm it is nearest to
}
type Pair = [number, number];

const INNER = 5; // where the middle ends, in kiloparsecs
const SPOKES = 7;

// whether a sector may be somewhere: how far out it is, and how far from an arm
export const fits = (r: number, arm: number) => r < INNER - 0.4 || arm < 0.35;

export const linksFor = ({ at, out, round, arm }: Disc): Link[] => {
  const every = at.map((_, i) => i),
    gap = (a: number, b: number) => len(sub(at[a], at[b])),
    nearest = (i: number, list: number[]) => list.reduce((a, b) => (gap(i, b) < gap(i, a) ? b : a)),
    pairs = (list: number[]) => list.flatMap((a, k) => list.slice(k + 1).map((b): Pair => [a, b])),
    // joins two unless a third is nearer to both than they are to each other, which leaves few ways round
    sparse = (list: number[]) =>
      pairs(list).filter(([a, b]) => !list.some((c) => c !== a && c !== b && Math.max(gap(a, c), gap(b, c)) < gap(a, b))),
    // along an arm. Where two arms run together a road can break off, and it does not leap across the galaxy to go on
    road = (list: number[]) => sparse(list).filter(([a, b]) => gap(a, b) < 4500),
    // joins two unless a third is between them, which leaves many
    dense = (list: number[]) =>
      pairs(list).filter(([a, b]) => !list.some((c) => c !== a && c !== b && gap(a, c) ** 2 + gap(b, c) ** 2 < gap(a, b) ** 2));
  const middle = every.filter((i) => out[i] < INNER),
    arms = [0, 1, 2, 3].map((k) => every.filter((i) => out[i] >= INNER && arm[i] === k)),
    // where each arm meets the middle
    ends = arms.map((list): Pair => {
      const i = list
        .filter((i) => out[i] < INNER + 0.8)
        .reduce((a, b) => (gap(b, nearest(b, middle)) < gap(a, nearest(a, middle)) ? b : a));
      return [i, nearest(i, middle)];
    }),
    spoke = (k: number) => {
      const aside = (i: number) => {
          const off = round[i] - (k / SPOKES) * TAU;
          return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) * out[i] * 1000;
        },
        stops = [middle.reduce((a, b) => (aside(b) - out[b] * 600 < aside(a) - out[a] * 600 ? b : a))];
      for (;;) {
        const last = stops.at(-1)!,
          next = every.filter((i) => out[i] > INNER && out[i] > out[last] + 0.9 && aside(i) < 1600 && gap(last, i) < 3600);
        if (!next.length) return stops.slice(1).map((i, n): Pair => [stops[n], i]);
        stops.push(next.reduce((a, b) => (gap(last, b) + aside(b) < gap(last, a) + aside(a) ? b : a)));
      }
    };

  const key = ([a, b]: Pair) => Math.min(a, b) + ',' + Math.max(a, b),
    all = new Map<string, Link>();
  for (const [list, wide] of [
    [[...dense(middle), ...arms.flatMap(road), ...ends], false],
    [Array.from({ length: SPOKES }, (_, k) => spoke(k)).flat(), true],
  ] as const)
    for (const p of list) all.set(key(p), { a: Math.min(...p), b: Math.max(...p), long: wide });
  // whatever is left on its own is joined at its nearest point
  for (;;) {
    const seen = new Set([0]);
    for (const i of seen)
      for (const { a, b } of all.values()) {
        if (a === i) seen.add(b);
        if (b === i) seen.add(a);
      }
    if (seen.size === at.length) return [...all.values()];
    const joined = [...seen],
      i = every.filter((i) => !seen.has(i)).reduce((a, b) => (gap(b, nearest(b, joined)) < gap(a, nearest(a, joined)) ? b : a)),
      p: Pair = [i, nearest(i, joined)];
    all.set(key(p), { a: Math.min(...p), b: Math.max(...p), long: false });
  }
};
