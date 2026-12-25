// ---------- TEMPORARY: shapes for the sector, to choose between. Each is an animal or the like, in 3D, and the links are its bones. A
// star is called after the part it is in and its number there
import { type Vec } from '../maths.ts';

type Spot = [across: number, away: number, up: number]; // as the view starts out
export interface Shape {
  at: Record<string, Spot>; // the stars in the order they are listed in text.json, by part and number. The first is your home
  links: string;
}

export const SHAPES = {
  // a bear on the move, one front paw ahead. Its back and its chest are the two roads to the head
  bear: {
    at: {
      B1: [-19, 2, 4],
      HP1: [-15, -8, -12],
      HP2: [-23, 8, -9],
      FP1: [-2, -9, -13],
      C1: [-10, -2, -2],
      B3: [0, 2, 12],
      FP2: [7, 6, -4],
      H4: [9, -2, 3],
      B2: [-10, -3, 10],
      C2: [1, -1, 0],
      FP3: [12, 9, -11],
      H1: [7, -5, 14],
      H3: [17, -3, 6],
      H2: [9, 5, 15],
    },
    links: 'B1-B2 B2-B3 B1-C1 C1-C2 B1-HP1 C1-HP1 B1-HP2 C2-FP1 C1-FP1 C2-FP2 FP2-FP3 B3-H1 B3-H2 H1-H3 H2-H3 H3-H4 H4-C2 B3-C2',
  },
  // a stag, with an antler to each side of its head
  stag: {
    at: {
      B1: [-15, 2, 0],
      HL1: [-13, -5, -13],
      HL2: [-19, 6, -11],
      FL1: [-2, -6, -15],
      C1: [-6, 0, -5],
      B3: [1, 2, 2],
      FL2: [8, 6, -9],
      H2: [14, -3, 3],
      B2: [-8, -1, 4],
      LA2: [10, -11, 15],
      RA2: [14, 10, 14],
      LA1: [4, -6, 10],
      H1: [7, 0, 5],
      RA1: [7, 6, 12],
    },
    links: 'B1-B2 B2-B3 B3-H1 H1-H2 B1-C1 C1-B3 B1-HL1 B1-HL2 C1-HL1 B3-FL1 B3-FL2 C1-FL1 H1-LA1 LA1-LA2 H1-RA1 RA1-RA2',
  },
  // a scorpion, a claw for each side and a tail that curls up and over
  scorpion: {
    at: {
      LC1: [-15, -13, -4],
      LC2: [-19, -5, -1],
      LC3: [-9, -7, -8],
      T1: [-3, 12, -2],
      F1: [-8, 5, -20],
      B2: [1, 5, -7],
      T2: [-8, 13, 5],
      F2: [13, 7, -21],
      B1: [-1, -4, -8],
      T3: [-5, 7, 12],
      T4: [4, 0, 11],
      RC2: [19, -3, 2],
      RC1: [15, -12, -1],
      RC3: [10, -6, -7],
    },
    links: 'LC1-LC2 LC1-LC3 LC2-LC3 RC1-RC2 RC1-RC3 RC2-RC3 LC3-B1 RC3-B1 B1-B2 B2-F1 F1-LC3 B2-F2 F2-RC3 B2-T1 T1-T2 T2-T3 T3-T4',
  },
  // an eagle in mid-beat, a wing for each side
  eagle: {
    at: {
      LW1: [-20, 1, 12],
      LW2: [-11, -7, 13],
      LW3: [-13, 7, 2],
      T1: [-3, 12, -10],
      LW4: [-4, -2, 4],
      H1: [1, -9, 9],
      T2: [6, 14, -13],
      RW4: [7, 0, 4],
      C1: [-2, -8, -10],
      H2: [-1, -16, 7],
      C2: [6, -6, -13],
      RW2: [14, -2, 14],
      RW1: [23, 7, 8],
      RW3: [15, 10, 1],
    },
    links: 'LW1-LW2 LW1-LW3 LW2-LW4 LW3-LW4 RW1-RW2 RW1-RW3 RW2-RW4 RW3-RW4 LW4-H1 RW4-H1 H1-H2 LW4-T1 RW4-T2 T1-T2 LW4-C1 RW4-C2',
  },
  // a dragon with its wings up
  dragon: {
    at: {
      T1: [-20, -5, -4],
      T2: [-16, 4, -11],
      T3: [-9, 9, -9],
      F1: [1, -7, -13],
      B1: [-6, 1, -4],
      B2: [2, -2, -2],
      LW1: [-2, -8, 6],
      N1: [9, -3, 2],
      LW2: [-11, -12, 8],
      RW1: [2, 9, 9],
      RW2: [-7, 14, 13],
      N2: [9, 4, 7],
      H1: [15, 1, 11],
      H2: [18, -4, 6],
    },
    links: 'T1-T2 T2-T3 T3-B1 B1-B2 B2-N1 N1-N2 N2-H1 H1-H2 B2-LW1 LW1-LW2 LW2-B1 B2-RW1 RW1-RW2 RW2-B1 B1-F1 F1-B2 T1-LW2',
  },
  // no animal, but three loose rows
  rows: {
    at: {
      M1: [-20, -4, 0],
      T1: [-14, 6, 8],
      B1: [-13, -10, -9],
      M3: [1, -7, 2],
      M2: [-9, 5, -1],
      T3: [1, 6, 10],
      B2: [-4, 4, -14],
      M4: [10, 7, 0],
      T2: [-8, -4, 14],
      T4: [9, -8, 15],
      B3: [7, -6, -11],
      T5: [16, 1, 9],
      M5: [23, 2, -1],
      B4: [15, 8, -10],
    },
    links: 'T1-T2 T2-T3 T3-T4 T4-T5 M1-M2 M2-M3 M3-M4 M4-M5 B1-B2 B2-B3 B3-B4 M1-T1 M1-B1 M5-T5 M5-B4 T3-M3 B2-M2',
  },
} satisfies Record<string, Shape>;
export type ShapeName = keyof typeof SHAPES;

export const placed = ([across, away, up]: Spot): Vec => [across * 0.814 + away * 0.581, away * 0.814 - across * 0.581, up];

// the first letter of each word: a hind paw is HP
export const initials = (name: string) =>
  name
    .match(/\p{L}+/gu)!
    .map((w) => w[0].toUpperCase())
    .join('');
