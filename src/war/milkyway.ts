// ---------- the galaxy: a disc of sectors joined by lanes. The sector you play in is the first, and sits where the Sun does.
// The arms follow the real ones, but sectors are drawn far too big, or they could not be seen from out here
import { add, len, mul, sub, TAU, type Vec } from '../maths.ts';
import { TEXT } from '../text.ts';
import type { Side } from './galaxy.ts';

export const KPC = 100, // units of length to a kiloparsec
  RIM = 15 * KPC,
  MIDDLE: Vec = [0, 8.15 * KPC, 0],
  WIDE = 20; // how far out a sector's stars are

export interface Sector {
  id: string;
  i: number; // its place in SECTORS
  name: string;
  at: Vec;
  stars: Vec[]; // where they are, from its middle
  side: Side | ''; // who holds it when the war begins
}

// its own dice, so that the sector you play in stays as it is
let seed = 5;
const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296,
  bell = () => rnd() + rnd() + rnd() - 1.5;

// a place in the disc: b is how far round it is from the Sun, and r how far out, in kiloparsecs
const disc = (b: number, r: number, z = 0): Vec => add(MIDDLE, [-Math.sin(b) * r * KPC, -Math.cos(b) * r * KPC, z * KPC]);
const DEG = TAU / 360;

// where each arm crosses a known point, and how steeply it winds, from maps of the galaxy's masers. In the order of text.json
const WINDS = [
    [18, 4.46, 9.1],
    [23, 4.91, 12.5],
    [24, 6.04, 12.5],
    [40, 8.87, 10],
  ],
  along = (arm: number, r: number) => {
    const [b, r0, pitch] = WINDS[arm];
    return b * DEG - Math.log(r / r0) / Math.tan(pitch * DEG);
  };
export const ARMS = WINDS.map((_, i) => ({
  name: TEXT.galaxy.arms[i],
  at: disc(along(i, [12.6, 11.4, 9.6, 12.4][i]), [12.6, 11.4, 9.6, 12.4][i]),
}));

// ---------- sectors, strung along the arms
const APART = 3.1 * KPC;
const spots: Vec[] = [[0, 0, 0]];
for (const r of [4.2, 5.4, 6.8, 8.2, 9.6, 11, 12.4, 13.4, 3.7, 7.5, 10.3])
  for (let arm = 0; arm < WINDS.length; arm++)
    for (const off of [0, 0.35, -0.35]) {
      const p = disc(along(arm, r + off) + bell() * 0.04, r + off, bell() * 0.12);
      if (spots.every((q) => len(sub(p, q)) > APART)) spots.push(p);
    }
const holder = ([x, y]: Vec): Side | '' => {
  const lean = x + 110 * Math.sin(y / 260);
  return Math.abs(x) > 1080 ? '' : lean < 20 ? 'us' : 'them';
};
export const SECTORS: Sector[] = spots.map((at, i) => ({
  id: 'g' + i,
  i,
  name: i ? TEXT.galaxy.sector.replace('{n}', String(i + 1)) : TEXT.galaxy.home,
  at,
  stars: Array.from({ length: 14 }, () => mul([bell(), bell(), bell()], WIDE / 1.2)),
  side: holder(at),
}));
export const sectorOf = (id: string | null | undefined) => (id?.[0] === 'g' ? SECTORS[Number(id.slice(1))] : undefined);

// two sectors are joined unless a third is nearer to both than they are to each other
const gap = (a: number, b: number) => len(sub(SECTORS[a].at, SECTORS[b].at));
export const LANES = SECTORS.flatMap((_, a) =>
  SECTORS.slice(a + 1).flatMap(({ i: b }) =>
    SECTORS.some(({ i: c }) => c !== a && c !== b && Math.max(gap(a, c), gap(b, c)) < gap(a, b)) ? [] : [[a, b] as const],
  ),
);
export const NEXT = SECTORS.map((_, i) => LANES.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : [])));

export const nearestSector = (p: Vec) => SECTORS.reduce((a, b) => (len(sub(p, b.at)) < len(sub(p, a.at)) ? b : a));

// the shortest way along the lanes, both ends included, through sectors that are `open`. Empty if there is none
export const route = (from: number, to: number, open: (i: number) => boolean): number[] => {
  const far = SECTORS.map(() => Infinity),
    back: number[] = [],
    left = new Set(SECTORS.keys());
  far[from] = 0;
  while (left.size) {
    const i = [...left].reduce((a, b) => (far[b] < far[a] ? b : a));
    left.delete(i);
    if (i === to || far[i] === Infinity) break;
    if (i !== from && !open(i)) continue;
    for (const j of NEXT[i])
      if (far[i] + gap(i, j) < far[j]) {
        far[j] = far[i] + gap(i, j);
        back[j] = i;
      }
  }
  if (far[to] === Infinity) return [];
  const way = [to];
  while (way[0] !== from) way.unshift(back[way[0]]);
  return way;
};
export const hop = (a: number, b: number) => gap(a, b) * 0.7; // hours

// ---------- the stars of the disc. Each belongs to the sector nearest to it and takes the color of whoever holds that
export interface Speck {
  at: Vec;
  sector: number;
  lot: number; // 0 to 1: which part of the sector changes hands first
}
const specks: Vec[] = [];
for (let i = 0; i < 6400; i++) {
  const r = 2.6 + (RIM / KPC - 2.6) * rnd() ** 0.8,
    stray = i % 6 === 0;
  specks.push(disc(stray ? rnd() * TAU : along(i % 4, r) + (bell() * 0.95) / r, r + bell() * 0.3, bell() * 0.16));
}
// the spur the Sun is on
for (let i = 0; i < 380; i++) {
  const b = (rnd() * 74 - 22) * DEG;
  specks.push(disc(b, 8.26 * Math.exp(-(b - 9 * DEG) * Math.tan(11.4 * DEG)) + bell() * 0.35, bell() * 0.16));
}
// the bar, and the bulge around it
for (let i = 0; i < 1500; i++) {
  const long = bell() * (i % 3 ? 3.2 : 1.7),
    wide = bell() * (i % 3 ? 0.7 : 1.5),
    c = Math.cos(28 * DEG),
    s = Math.sin(28 * DEG);
  specks.push(add(MIDDLE, [(-long * s + wide * c) * KPC, (-long * c - wide * s) * KPC, bell() * (i % 3 ? 0.35 : 0.8) * KPC]));
}
export const SPECKS: Speck[] = specks.map((at) => ({ at, sector: nearestSector(at).i, lot: rnd() }));
