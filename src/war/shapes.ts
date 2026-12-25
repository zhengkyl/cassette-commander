// ---------- TEMPORARY: shapes for the sector, to choose between. Each is a few figures of stars, and the links are its lines. A star
// is called after its figure and its letter in it, which run from the side's home outwards, or along a road from you to the enemy
import { type Vec } from '../maths.ts';

type Spot = [across: number, away: number, up: number]; // as the view starts out
export interface Shape {
  at: Spot[]; // the stars in the order they are listed in text.json. The homes are 0 and 12
  links: string; // in pairs
  figures: number[][];
}

const round = (across: number, r: number, degrees: number): Spot => {
  const a = (degrees * Math.PI) / 180;
  return [across, r * Math.cos(a), r * Math.sin(a)];
};
// turned a little, so that one home is nearer than the other
const turned = ([across, away, up]: Spot): Spot => [across * 0.88 - away * 0.47, across * 0.47 + away * 0.88, up];
export const SHAPES = {
  // a tilted hoop with a bar across it: a road over the top, one through the middle and one underneath
  hoop: {
    at: [
      [-21, 0, 0],
      [-14, 7, 1],
      [-14, -7, -1],
      [0, -9, -14],
      [-7, 0, 0],
      [0, 9, 14],
      [-8, -9, -10],
      [7, 0, 0],
      [-8, 9, 10],
      [8, 6, 12],
      [8, -6, -12],
      [14, 1, 7],
      [21, 0, 0],
      [14, -1, -7],
    ],
    links: '0-1 0-2 1-4 2-4 11-12 12-13 7-11 7-13 4-7 1-8 5-8 5-9 9-11 2-6 3-6 3-10 10-13',
    figures: [
      [0, 1, 2, 4],
      [12, 11, 13, 7],
      [8, 5, 9],
      [6, 3, 10],
    ],
  },
  // a spindle: a home at each end, and three roads that bulge out between them
  spindle: {
    at: [
      [-21, 0, 0],
      round(-14, 9, 80),
      round(-14, 9, 200),
      round(-5, 14, 320),
      round(-14, 9, 320),
      round(-5, 14, 80),
      round(-5, 14, 200),
      round(14, 9, 320),
      round(5, 14, 80),
      round(5, 14, 200),
      round(5, 14, 320),
      round(14, 9, 80),
      [21, 0, 0],
      round(14, 9, 200),
    ].map((p) => turned(p as Spot)),
    links: '0-1 1-5 5-8 8-11 11-12 0-2 2-6 6-9 9-13 12-13 0-4 3-4 3-10 7-10 7-12',
    figures: [[0], [12], [1, 5, 8, 11], [2, 6, 9, 13], [4, 3, 10, 7]],
  },
  // a tent: a road along the ground, two over the poles, and a ridge
  tent: {
    at: [
      [-20, 0, -9],
      [-13, 5, -2],
      [-13, -5, -2],
      [0, -13, 12],
      [-7, 0, -9],
      [0, 13, 12],
      [-7, -9, 5],
      [7, 0, -9],
      [-7, 9, 5],
      [7, 9, 5],
      [7, -9, 5],
      [13, 5, -2],
      [20, 0, -9],
      [13, -5, -2],
    ].map((p) => turned(p as Spot)),
    links: '0-1 1-8 5-8 5-9 9-11 11-12 0-2 2-6 3-6 3-10 10-13 12-13 0-4 4-7 7-12 3-5',
    figures: [[0], [12], [1, 8, 5, 9, 11], [2, 6, 3, 10, 13], [4, 7]],
  },
  // two loops, one flat and one upright, that meet in a single star, and a handle over them
  basket: {
    at: [
      [-20, 0, -4],
      [-15, 8, -4],
      [-15, -8, -4],
      [0, 0, 16],
      [-6, -7, -4],
      [0, 0, -4],
      [-8, 5, 12],
      [6, 0, -11],
      [-7, 7, -4],
      [7, 0, 3],
      [9, 0, 12],
      [15, 0, 4],
      [20, 0, -4],
      [14, 0, -12],
    ],
    links: '0-1 1-8 5-8 0-2 2-4 4-5 5-9 9-11 11-12 5-7 7-13 12-13 6-8 3-6 3-10 10-11',
    figures: [[0, 1, 8, 4, 2], [12, 11, 9, 7, 13], [6, 3, 10], [5]],
  },
  // a butterfly: a wing each, folded towards you, and a body between them that both sides have to hold
  butterfly: {
    at: [
      [-20, -10, 3],
      [-15, -6, 12],
      [-14, -6, -8],
      [0, 5, -11],
      [-7, -1, -12],
      [0, 5, 10],
      [0, 5, 3],
      [7, -1, -12],
      [-7, -1, 13],
      [7, -1, 13],
      [0, 5, -4],
      [15, -6, 12],
      [20, -10, 3],
      [14, -6, -8],
    ].map((p) => p.map((x) => x * 0.9) as Spot),
    links: '0-1 1-8 5-8 0-2 2-4 3-4 5-6 6-10 3-10 5-9 9-11 11-12 3-7 7-13 12-13',
    figures: [
      [0, 1, 8, 4, 2],
      [12, 11, 9, 7, 13],
      [5, 6, 10, 3],
    ],
  },
} satisfies Record<string, Shape>;
export type ShapeName = keyof typeof SHAPES;

export const placed = ([across, away, up]: Spot): Vec => [across * 0.814 + away * 0.581, away * 0.814 - across * 0.581, up];

// ways to label the stars. Two go by a star's place in its figure. The other two use its own name, given out in alphabetical order
// from your home to the enemy's, so that the further a letter is in the alphabet, the further away the star
export const LABELS = ['greek', 'latin', 'initial', 'code'] as const;
export type Labels = (typeof LABELS)[number];
export const LETTERS: Partial<Record<Labels, string>> = { greek: 'αβγδεζη', latin: 'ABCDEFG' };
// the first letters of a name, as few as tell it from the others
export const initial = (name: string, all: string[]) => {
  let n = 1;
  while (all.some((x) => x !== name && x.startsWith(name.slice(0, n)))) n++;
  return name.slice(0, n);
};
