// ---------- MOCK: shapes the network of jump gates could have, to choose between. Each says which sectors are joined. Once one is
// chosen, the rest and the switch in src/ui/shapes.ts can go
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
const SPOKES = 8;

export const SHAPES = ['networks', 'spokes', 'rings', 'hubs', 'arms', 'web'] as const;
export type Shape = (typeof SHAPES)[number];

// where sectors may be, for the shapes that need them somewhere: how far out, how far round, and how far from an arm
export const PLACES: Partial<Record<Shape, (r: number, b: number, arm: number) => boolean>> = {
  spokes: (r, b) => {
    const off = ((((b / TAU) * SPOKES + 0.5) % 1) - 0.5) * (TAU / SPOKES);
    return r < INNER - 0.4 || (r > INNER + 0.4 && Math.abs(off) * r < 0.9);
  },
  rings: (r) => r < INNER - 0.2 || (r > 7.4 && r < 12.2),
  arms: (r, _, arm) => r > 3 && arm < 0.35,
};

export const linksFor = (shape: Shape, { at, out, round, arm }: Disc): Link[] => {
  const every = at.map((_, i) => i),
    gap = (a: number, b: number) => len(sub(at[a], at[b])),
    nearest = (i: number, list: number[]) => list.reduce((a, b) => (gap(i, b) < gap(i, a) ? b : a)),
    pairs = (list: number[]) => list.flatMap((a, k) => list.slice(k + 1).map((b): Pair => [a, b])),
    // joins two unless a third is nearer to both than they are to each other, which leaves few ways round
    sparse = (list: number[]) =>
      pairs(list).filter(([a, b]) => !list.some((c) => c !== a && c !== b && Math.max(gap(a, c), gap(b, c)) < gap(a, b))),
    // joins two unless a third is between them, which leaves many
    dense = (list: number[]) =>
      pairs(list).filter(([a, b]) => !list.some((c) => c !== a && c !== b && gap(a, c) ** 2 + gap(b, c) ** 2 < gap(a, b) ** 2)),
    // the shortest gate from one group to another in each slice of the disc
    bridges = (from: number[], to: number[], slices: number) =>
      Array.from({ length: slices }, (_, k) => {
        const here = from.filter((i) => Math.floor(((round[i] / TAU + 1) % 1) * slices) === k);
        if (!here.length || !to.length) return [];
        const i = here.reduce((a, b) => (gap(b, nearest(b, to)) < gap(a, nearest(a, to)) ? b : a));
        return [[i, nearest(i, to)] as Pair];
      }).flat(),
    spread = (apart: number) => {
      const hubs: number[] = [];
      for (const i of every) if (i && hubs.every((h) => gap(h, i) > apart * 1000)) hubs.push(i);
      return { hubs, of: every.map((i) => nearest(i, hubs)) };
    };

  const draw: Record<Shape, () => { short: Pair[]; long: Pair[] }> = {
    // networks around hubs, which long gates join. Few others cross from one to the next
    networks: () => {
      const { hubs, of } = spread(4.6),
        across = sparse(every).filter(([a, b], k) => of[a] !== of[b] && (!a || k % 5 === 0));
      return { short: [...across, ...hubs.flatMap((h) => sparse(every.filter((i) => of[i] === h)))], long: sparse(hubs) };
    },
    // a middle where everything is joined, and branches outwards that only meet there
    spokes: () => {
      const wedge = (i: number) => Math.floor(((round[i] / TAU + 1 + 0.5 / SPOKES) % 1) * SPOKES),
        middle = every.filter((i) => out[i] < INNER),
        inwards = every
          .filter((i) => out[i] >= INNER)
          .map((i): Pair => {
            const closer = every.filter((j) => out[j] < out[i] - 0.25 && (out[j] < INNER || wedge(j) === wedge(i)));
            return [i, nearest(i, closer)];
          }),
        // how many sectors hang from each
        size = every.map(() => 1);
      for (const [i, to] of [...inwards].sort((p, q) => out[q[0]] - out[p[0]])) size[to] += size[i];
      const trunk = ([i]: Pair) => size[i] >= 5;
      return { short: [...dense(middle), ...inwards.filter((p) => !trunk(p))], long: inwards.filter(trunk) };
    },
    // the inner sectors and the outer ones each go round, with few gates between them
    rings: () => {
      const inner = every.filter((i) => out[i] < INNER),
        outer = every.filter((i) => out[i] >= INNER);
      return { short: [...sparse(inner), ...sparse(outer)], long: bridges(inner, outer, 6) };
    },
    // many small hubs. Every sector is one jump from its own, and hubs are joined to the ones around them
    hubs: () => {
      const { hubs, of } = spread(3);
      return { short: every.filter((i) => of[i] !== i).map((i): Pair => [of[i], i]), long: dense(hubs) };
    },
    // each arm of the galaxy is a road of its own, with a few crossings
    arms: () => {
      const arms = [0, 1, 2, 3].map((k) => every.filter((i) => arm[i] === k));
      return { short: arms.flatMap((list) => sparse(list)), long: arms.flatMap((list, k) => bridges(list, arms[(k + 1) % 4], 4)) };
    },
    // everything is joined to what is around it
    web: () => ({ short: dense(every), long: [] }),
  };

  const { short, long } = draw[shape](),
    key = ([a, b]: Pair) => Math.min(a, b) + ',' + Math.max(a, b),
    all = new Map<string, Link>();
  for (const [list, wide] of [
    [short, false],
    [long, true],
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
