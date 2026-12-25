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
} satisfies Record<string, Shape>;
export type ShapeName = keyof typeof SHAPES;

export const placed = ([across, away, up]: Spot): Vec => [across * 0.814 + away * 0.581, away * 0.814 - across * 0.581, up];
export const LETTERS = 'αβγδεζη';
