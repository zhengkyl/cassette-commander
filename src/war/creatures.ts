// ---------- the creatures the stars of a sector make. The links are their bones, and a star is named after the part it is in and its
// number there. The rules are the same for all, so that you can find a star in a sector you have never seen:
// - A letter is always the same part. They are listed in PARTS
// - Numbers count from the head
// - Of a pair, the odd one is on the creature's left and the even one on its right
// - You start at the tail and the enemy at the head, and the view opens with the head to the right
import { type Vec } from '../maths.ts';

const PARTS: Record<string, string> = {
  H: '[Head]',
  A: '[Antler]',
  B: '[Back]',
  R: '[Ribs]',
  T: '[Tail]',
  W: '[Wing]',
  C: '[Claw]',
  L: '[Leg]',
  P: '[Paw]',
  F: '[Fin]',
};
export const partOf = (code: string) => PARTS[code[0]] + ' ' + code.slice(1);

type Spot = [across: number, away: number, up: number]; // as the view starts out
export interface Creature {
  name: string;
  at: Record<string, Spot>; // the first three stars are yours when a war begins and the last three the enemy's
  links: string;
}

// the first is the sector you play in
export const CREATURES: Creature[] = [
  {
    name: 'Scorpion',
    at: {
      T2: [-18, 3, 9],
      T1: [-13, 0, 4],
      T3: [-19, 4, 16],
      T5: [-7, 5, 17],
      T4: [-12, 2, 19],
      L1: [2, 8, -7],
      L4: [-11, -9, -7],
      B1: [1, -2, 1],
      B2: [-6, -1, 1],
      L3: [-11, 7, -7],
      L2: [1, -11, -7],
      C1: [12, 7, 3],
      H1: [8, -3, -1],
      C2: [16, -8, 0],
    },
    links: 'C1-H1 C2-H1 H1-B1 B1-B2 B2-T1 T1-T2 T2-T3 T3-T4 T4-T5 L1-B1 L1-B2 L2-B1 L2-B2 L3-B2 L3-T1 L4-B2 L4-T1',
  },
  {
    name: 'Whale',
    at: {
      T1: [-12, 1, 6],
      T2: [-15, -8, 17],
      T3: [-17, 0, 9],
      R2: [-1, 1, 0],
      R3: [-7, 1, 3],
      B2: [0, 6, 14],
      F1: [2, 14, 1],
      B1: [7, 3, 14],
      B3: [-7, 6, 11],
      R1: [5, -2, 0],
      F2: [3, -6, -2],
      H2: [14, -3, 11],
      H1: [18, -7, 6],
      H3: [12, -3, 2],
    },
    links: 'H1-H2 H2-B1 B1-B2 B2-B3 B3-T1 H1-H3 H3-R1 R1-R2 R2-R3 R3-T1 T1-T2 T1-T3 R1-F1 R1-F2 B2-R2',
  },
  {
    name: 'Bear',
    at: {
      T1: [-21, -3, 4],
      B4: [-16, 1, 9],
      P3: [-21, 2, -7],
      P1: [5, 7, -6],
      R2: [-8, 0, 2],
      B2: [-5, 6, 13],
      P2: [-1, -2, -8],
      B1: [2, 4, 14],
      B3: [-11, 5, 13],
      P4: [-12, -5, -8],
      R1: [2, 0, 2],
      H2: [10, -3, 11],
      H1: [16, -10, 6],
      H3: [8, -1, 4],
    },
    links: 'T1-B4 B4-B3 B3-B2 B2-B1 B1-H2 H2-H1 H1-H3 H3-R1 R1-R2 R2-B4 B4-P3 B4-P4 R2-P4 R1-P1 R1-P2 T1-P3 B1-R1',
  },
  {
    name: 'Stag',
    at: {
      B3: [-13, -6, 1],
      L3: [-17, -6, -11],
      L4: [-9, -8, -13],
      L1: [3, 7, -8],
      R1: [-2, 1, -5],
      B1: [0, 3, 1],
      L2: [0, -3, -14],
      A2: [6, -1, 10],
      B2: [-7, -1, 2],
      A3: [5, 9, 15],
      A4: [13, -4, 14],
      H1: [13, 1, 3],
      H2: [7, 2, 7],
      A1: [3, 6, 10],
    },
    links: 'B3-B2 B2-B1 B1-H2 H2-H1 H2-A1 A1-A3 H2-A2 A2-A4 B1-R1 R1-B3 R1-L1 R1-L2 B3-L3 B3-L4 L4-R1',
  },
  {
    name: 'Dragon',
    at: {
      T3: [-13, -8, -7],
      T2: [-9, -14, -7],
      T1: [-2, -14, -4],
      W1: [-5, 9, 11],
      B3: [1, -8, -1],
      B1: [4, 8, 2],
      W3: [-15, 4, 15],
      R1: [6, 2, -7],
      B2: [2, 0, -1],
      W2: [10, -2, 9],
      W4: [8, -15, 11],
      H2: [13, 12, 13],
      H1: [19, 15, 8],
      H3: [7, 11, 8],
    },
    links: 'H1-H2 H2-H3 H3-B1 B1-B2 B2-B3 B3-T1 T1-T2 T2-T3 B1-W1 W1-W3 W3-B2 B1-W2 W2-W4 W4-B2 H3-R1 R1-B3',
  },
];

// where its stars are from the middle of its sector, and the pairs of them that are linked
export const starsOf = ({ at }: Creature) =>
  Object.values(at).map(([across, away, up]): Vec => [across * 0.814 + away * 0.581, away * 0.814 - across * 0.581, up]);
export const linksOf = ({ at, links }: Creature) => {
  const codes = Object.keys(at);
  return links.split(' ').map((l) => l.split('-').map((code) => codes.indexOf(code)) as [number, number]);
};
