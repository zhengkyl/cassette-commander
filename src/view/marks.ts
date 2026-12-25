// ---------- what this frame has put on screen, for the pointer and the labels to go by
import { type Vec } from '../maths.ts';
import { type Seen } from './camera.ts';
import { type Side } from '../war/galaxy.ts';

export interface Mark {
  x: number;
  y: number;
  r: number;
}

// a star, a planet or a sector
export interface Spot extends Mark {
  b: string;
}

// ships close enough together to share a dot
export interface Group extends Mark {
  side: Side;
  z: number;
  ids: number[];
  at: Vec;
  on: boolean;
}

export type Hit = Spot | Group;
export interface Tag extends Mark {
  text: string;
  short?: string; // shown instead, unless the pointer is on it
  pri: number; // the more important keeps its place
  a: number;
  z?: number;
  col?: string; // colored text, for ships
  holder?: Side | 'mixed' | ''; // a square in this side's color, for worlds
  box?: boolean;
}

export let balls: Seen[] = [], // globes, which hide what is behind them
  bodies: Spot[] = [],
  groups: Group[] = [],
  tags: Tag[] = [];
export const clearMarks = () => {
  balls = [];
  bodies = [];
  groups = [];
  tags = [];
};

export const tag = (x: number, y: number, r: number, text: string, pri: number, more: Partial<Tag>) =>
  tags.push({ x, y, r, text, pri, a: 1, ...more });

// the dot or body nearest a point on screen, within reach of it
export const under = (x: number, y: number, reach: number, bodiesOnly?: boolean): Hit | null => {
  let best: Hit | null = null,
    d = reach;
  const gap = (q: Mark) => Math.max(0, Math.hypot(q.x - x, q.y - y) - q.r);
  if (!bodiesOnly)
    for (const q of groups) {
      const e = Math.max(0, gap(q) - 4);
      if (e < d) {
        d = e;
        best = q;
      }
    }
  for (const q of bodies) {
    const e = gap(q);
    if (best ? e < d - 3 : e <= d) {
      d = e;
      best = q;
    }
  }
  return best;
};
