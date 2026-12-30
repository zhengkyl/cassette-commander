// ---------- what this frame has put on screen, for the pointer and the labels to go by
import { type Seen } from './camera.ts';
import { type Side } from '../war/galaxy.ts';
import { type Fleet } from '../war/space.ts';

export interface Mark {
  x: number;
  y: number;
  r: number;
}

// anything with an id that you can point at: a star, a planet, a sector, a gate, a fight in the open or a fleet
export interface Spot extends Mark {
  b: string;
  f?: Fleet;
}

export type Box = [left: number, top: number, right: number, bottom: number];
export interface Tag extends Mark {
  text: string;
  key?: string; // what it is about, if the text changes
  short?: string; // shown instead, unless the pointer is on it
  pri: number; // the more important keeps its place
  a: number;
  z?: number;
  col?: string; // colored text, for ships and orders
  holder?: Side | 'mixed' | ''; // a square in this side's color, for worlds
  hops?: boolean; // it goes wherever there is room, at once
  button?: boolean; // a frame round it, since a click on it does something
  on?: boolean; // and filled while you point at it
  box?: Box; // where it went
}

export let balls: Seen[] = [], // globes, which hide what is behind them
  suns: Mark[] = [], // stars big enough for a name to be over one
  bodies: Spot[] = [],
  tags: Tag[] = [],
  taken: Box[] = []; // where no names go
export const clearMarks = () => {
  balls = [];
  suns = [];
  bodies = [];
  tags = [];
  taken = [];
};

export const tag = (x: number, y: number, r: number, text: string, pri: number, more: Partial<Tag> = {}): Tag => {
  const t = { x, y, r, text, pri, a: 1, ...more };
  tags.push(t);
  return t;
};
export const take = (x: number, y: number, r: number) => taken.push([x - r, y - r, x + r, y + r]);

// the thing nearest to a point on screen, within reach of it. A fleet comes before what it is at
export const under = (x: number, y: number, reach: number, fits: (id: string) => boolean = () => true): Spot | null => {
  let best: Spot | null = null,
    d = reach;
  for (const q of bodies) {
    const e = Math.max(q.f ? -1 : 0, Math.hypot(q.x - x, q.y - y) - q.r - (q.f ? 3 : 0));
    if (e < d && fits(q.b)) {
      d = e;
      best = q;
    }
  }
  return best;
};
