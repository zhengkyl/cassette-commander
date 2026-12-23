// ---------- the galaxy: a disc of sectors joined by jump gates. The sector you play in is the first, and sits where the Sun does.
// The arms and the bar follow the real ones. Sectors are still drawn far too big, or there would be nothing between them and a star
import { add, len, mul, sub, TAU, type Vec } from '../maths.ts';
import { TEXT } from '../text.ts';
import type { Side } from './galaxy.ts';
import { type Link, linksFor, PLACES, type Shape } from './shapes.ts';

export const KPC = 1000, // units of length to a kiloparsec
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
// how far a place is from an arm, in kiloparsecs
const aside = (arm: number, r: number, b: number) => {
  const off = b - along(arm, r);
  return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) * r * Math.sin(WINDS[arm][2] * DEG);
};
export const ARMS = [12.6, 11.4, 9.6, 12.4].map((r, i) => ({ name: TEXT.galaxy.arms[i], at: disc(along(i, r), r) }));

// how thick with stars the disc is at a point, 0 to 1
export const thickness = (x: number, y: number) => {
  const dx = x - MIDDLE[0],
    dy = y - MIDDLE[1],
    r = Math.hypot(dx, dy) / KPC;
  if (r < 2 || r > 16) return 0;
  const b = Math.atan2(-dx, -dy),
    wide = 0.26 + 0.022 * r;
  let sum = 0.07;
  for (let arm = 0; arm < WINDS.length; arm++) sum += Math.exp(-((aside(arm, r, b) / wide) ** 2));
  const clumps = 0.72 + 0.28 * Math.sin(x / 610 + Math.sin(y / 940) * 2) * Math.sin(y / 730 + Math.sin(x / 1130) * 2);
  return Math.min(1, sum * clumps) * Math.min(1, (16 - r) / 5);
};

// a point somewhere in the disc, more likely where it is thick with stars
const somewhere = (): Vec => {
  for (;;) {
    const p = disc(rnd() * TAU, Math.sqrt(rnd()) * 15.6, bell() * 0.13);
    if (rnd() < thickness(p[0], p[1])) return p;
  }
};

// ---------- sectors
const COUNT = 170,
  APART = 1.15 * KPC,
  spots: Vec[] = [[0, 0, 0]];
while (spots.length < COUNT) {
  const p = somewhere();
  if (len(sub(p, MIDDLE)) < 14.4 * KPC && spots.every((q) => len(sub(p, q)) > APART)) spots.push(p);
}
const holder = ([x, y]: Vec): Side | '' => {
  const lean = x + 1100 * Math.sin(y / 2600);
  return Math.abs(x) > 11500 ? '' : lean < 700 ? 'us' : 'them';
};
export let SECTORS: Sector[] = spots.map((at, i) => ({
  id: 'g' + i,
  i,
  name: i ? TEXT.galaxy.sector.replace('{n}', String(i + 1)) : TEXT.galaxy.home,
  at,
  stars: Array.from({ length: 14 }, () => mul([bell(), bell(), bell()], WIDE / 1.2)),
  side: holder(at),
}));
export const sectorOf = (id: string | null | undefined) => (id?.[0] === 'g' ? SECTORS[Number(id.slice(1))] : undefined);
export const nearestSector = (p: Vec) => SECTORS.reduce((a, b) => (len(sub(p, b.at)) < len(sub(p, a.at)) ? b : a));

// ---------- jump gates
const every = spots.map((_, i) => i),
  polar = ([x, y]: Vec) => ({ r: Math.hypot(x - MIDDLE[0], y - MIDDLE[1]) / KPC, b: Math.atan2(MIDDLE[0] - x, MIDDLE[1] - y) }),
  nearestArm = (r: number, b: number) => WINDS.map((_, arm) => ({ arm, off: aside(arm, r, b) })).reduce((x, y) => (y.off < x.off ? y : x));
// some shapes of the network keep sectors to certain places, and those are laid out anew. They crowd closer if they have to
const layOut = (shape: Shape): Vec[] => {
  const fits = PLACES[shape];
  if (!fits) return spots;
  seed = 9;
  const list = [spots[0]];
  for (let apart = APART; list.length < COUNT; apart *= 0.9995) {
    const [r, b] = [Math.sqrt(rnd()) * 14.2, rnd() * TAU],
      p = disc(b, r, bell() * 0.13);
    if (r > 2.2 && fits(r, b, nearestArm(r, b).off) && list.every((q) => len(sub(p, q)) > apart)) list.push(p);
  }
  return list;
};
export let LINKS: Link[] = [],
  // the gates of each sector: the link they are on, and the sector they lead to
  NEXT: { link: number; to: number }[][] = [];
export const setShape = (shape: Shape) => {
  const at = layOut(shape),
    flat = at.map(polar);
  SECTORS = SECTORS.map((s, i) => ({ ...s, at: at[i], side: holder(at[i]) }));
  LINKS = linksFor(shape, {
    at,
    out: flat.map(({ r }) => r),
    round: flat.map(({ b }) => b),
    arm: flat.map(({ r, b }) => nearestArm(r, b).arm),
  });
  NEXT = every.map((i) => LINKS.flatMap(({ a, b }, link) => (a === i ? [{ link, to: b }] : b === i ? [{ link, to: a }] : [])));
};
export const linkOf = (id: string | null | undefined) => (id?.[0] === 'l' ? Number(id.slice(1)) : -1);

// how many jumps away every sector is, through sectors that are `open` and gates that `work`, and the one before it on the way
export const reach = (from: number, open: (i: number) => boolean, work: (link: number) => boolean) => {
  const far = every.map(() => Infinity),
    back: number[] = [],
    queue = [from];
  far[from] = 0;
  for (const i of queue) {
    if (i !== from && !open(i)) continue;
    for (const { link, to } of NEXT[i])
      if (far[to] === Infinity && work(link)) {
        far[to] = far[i] + 1;
        back[to] = i;
        queue.push(to);
      }
  }
  return { far, back };
};

// the way with the fewest jumps, both ends included. Empty if there is none
export const route = (from: number, to: number, ...how: [open: (i: number) => boolean, work: (link: number) => boolean]): number[] => {
  const { far, back } = reach(from, ...how);
  if (far[to] === Infinity) return [];
  const way = [to];
  while (way[0] !== from) way.unshift(back[way[0]]);
  return way;
};

// ---------- the stars of the disc, as x, y, z one after another
const STARS = 26000;
export const SPECKS = new Float32Array(
  Array.from({ length: STARS }, (_, i): Vec => {
    if (i % 6) return somewhere();
    // the bar, and the bulge around it
    const bar = i % 18,
      long = bell() * (bar ? 3.2 : 1.8),
      wide = bell() * (bar ? 0.75 : 1.6),
      c = Math.cos(28 * DEG),
      s = Math.sin(28 * DEG);
    return add(MIDDLE, [(-long * s + wide * c) * KPC, (-long * c - wide * s) * KPC, bell() * (bar ? 0.3 : 0.7) * KPC]);
  }).flat(),
);
