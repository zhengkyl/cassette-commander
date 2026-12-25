// ---------- how stars are connected. Neighbours are linked, and the ones a side holds make a group around its home star. A side can
// only take worlds at a star linked to its group, and loses the stars that are cut off from it
import { len, sub, type Vec } from '../maths.ts';
import { alive, G } from './fleets.ts';
import { BODY, PLANETS, type Side, STARS } from './galaxy.ts';

export const HOME: Record<Side, number> = { us: 0, them: 12 };
export const other = (side: Side): Side => (side === 'us' ? 'them' : 'us');
export const starOf = (b: string) => BODY[b].star;
export const WORLDS = STARS.map(({ star }) => PLANETS.filter((p) => p.star === star));

// The links between stars, all of them drawn on the map. Two stars are linked unless a third is clearly nearer to both, which
// leaves few enough to be worth breaking
const gap = (a: number, b: number) => len(sub(STARS[a].at, STARS[b].at)),
  CLEARLY = 0.95;
const links = () =>
  STARS.flatMap((_, i) =>
    STARS.slice(i + 1).flatMap(({ star: j }): [number, number, number][] => {
      const d = gap(i, j);
      return STARS.some(({ star: k }) => k !== i && k !== j && Math.max(gap(i, k), gap(j, k)) < d * CLEARLY) ? [] : [[i, j, d]];
    }),
  );
const near = () => STARS.map((_, i) => LINKED.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : [])));
export let LINKED = links();
let NEXT = near();
// TEMPORARY, for trying the sector as a flat map
const BLOB = STARS.map((s) => s.at),
  FLAT = [
    [-20, -2],
    [-16, 9],
    [-9, 0],
    [-2, -18],
    [-6, 10],
    [-2, -7],
    [-12, -12],
    [6, -10],
    [2, 7],
    [2, 18],
    [12, 12],
    [9, 0],
    [20, 2],
    [16, -9],
  ].map(([r, f], i): Vec => [r * 0.74 + f * 0.53, f * 0.74 - r * 0.53, BLOB[i][2] * 0.12]);
export const flatten = (flat: boolean) => {
  STARS.forEach((s, i) => (s.at = (flat ? FLAT : BLOB)[i]));
  LINKED = links();
  NEXT = near();
};
flatten(true);

const count = (star: number, side: Side) => WORLDS[star].filter((p) => G.own[p.id] === side).length;
export const holder = (star: number): Side | '' => {
  const d = count(star, 'us') - count(star, 'them');
  return d > 0 ? 'us' : d < 0 ? 'them' : '';
};

// where each side has ships, not counting those under way
const manned = () => {
  const at: Record<Side, Set<number>> = { us: new Set(), them: new Set() };
  for (const s of G.ships) if (alive(s) && !s.mv && s.loc.b) at[s.side].add(starOf(s.loc.b));
  return at;
};

export type Lines = Set<number>;
// the stars a side is linked to. A star with the enemy's ships and none of its own passes nothing on, except home, which has to
// be taken. `lost` and `won` are stars to imagine it without, or with
export const linesOf = (side: Side, { lost, won }: { lost?: number; won?: number } = {}): Lines => {
  const at = manned(),
    foe = other(side),
    open = (i: number) =>
      i !== lost &&
      (i === won ||
        (i === HOME[side] ? holder(i) !== foe && count(i, side) > 0 : holder(i) === side && (at[side].has(i) || !at[foe].has(i)))),
    found: Lines = new Set(open(HOME[side]) ? [HOME[side]] : []);
  for (const i of found) for (const j of NEXT[i]) if (open(j)) found.add(j); // a set goes on to what is added meanwhile
  return found;
};
// next to its lines, or at home, where a side can always fight on
export const inReach = (side: Side, lines: Lines, star: number) =>
  star === HOME[side] || lines.has(star) || NEXT[star].some((i) => lines.has(i));

// hours to take a world, and one at the other side's home
export const TAKES = (side: Side, star: number) => (star === HOME[other(side)] ? 48 : 12);

// ---------- a star that is cut off from its side's home is lost after a while, unless it is joined up again
export const HOLDS_OUT = 24 * 20;
export const wither = (lines: Record<Side, Lines>) => {
  STARS.forEach((_, star) => {
    const side = holder(star);
    if (!side || lines[side].has(star)) delete G.cut[star];
    else if (G.cut[star]?.side !== side) G.cut[star] = { side, t0: G.t };
    else if (G.t - G.cut[star].t0 >= HOLDS_OUT) for (const p of WORLDS[star]) if (G.own[p.id] === side) G.own[p.id] = '';
  });
};
