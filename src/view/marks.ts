// ---------- what this frame has put on screen, for the pointer and the labels to go by
import { ramp, type Vec } from '../maths.ts';
import { gunners, ordering } from '../ui/drag.ts';
import { cam, type Seen } from './camera.ts';
import { type Side } from '../war/galaxy.ts';

export interface Mark {
  x: number;
  y: number;
  r: number;
}

// something to point at. What is within viewing distance has its name showing, and is picked before anything behind it. Past
// that is `far`, or `backdrop` once you are inside a system, which only an order can reach. The labels decide which
interface Thing extends Mark {
  z: number; // how deep it is
  sight?: 'far' | 'backdrop';
}

// a star or planet
export interface Spot extends Thing {
  b: string;
}

// ships close enough together to share a dot
export interface Group extends Thing {
  side: Side;
  ids: number[];
  at: Vec;
  on: boolean;
}

export type Hit = Spot | Group;
export interface Tag extends Mark {
  text: string;
  short?: string; // shown instead, unless the pointer is on it
  id?: string; // when several have the same text
  mid?: boolean; // written across the point instead of beside it
  pri: number; // the more important keeps its place
  a: number;
  of?: Hit; // what it names
  col?: string; // colored text, for ships
  holder?: Side | 'mixed' | ''; // a square in this side's color, for worlds
  order?: boolean; // where an order would go: always shown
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

// inside a system, how many times as deep as the view something can be before it is backdrop
export const DEEP = 1.9;
// 0 for what is in play and 1 for backdrop, which is drawn so that nobody tries to click it. An order can reach anything, so while
// you aim one, all of it is in play
export const veil = (z: number) => (ordering() || gunners ? 0 : ramp(6.5, 5, cam.d) * ramp(DEEP - 0.3, DEEP, z / cam.d));
export const FAINT = 0.35; // how much of the backdrop still shows

export const REACH = 20; // how near the pointer has to be, in pixels

// what a click at a point on screen means, within reach of it. Ships come before the world they are at, and otherwise the
// nearer of two things that overlap
export const under = (x: number, y: number, reach: number, fits: (q: Hit) => boolean = (q) => q.sight !== 'backdrop'): Hit | null => {
  const found = [...groups, ...bodies]
    .filter((q) => fits(q))
    .map((q) => {
      const ship = 'ids' in q;
      return { q, ship, gap: Math.max(0, Math.hypot(q.x - x, q.y - y) - q.r - (ship ? 4 : 0)) };
    })
    .filter((o) => o.gap <= reach);
  found.sort((a, b) => Number(!!a.q.sight) - Number(!!b.q.sight) || a.gap - b.gap || Number(b.ship) - Number(a.ship) || a.q.z - b.q.z);
  return found[0]?.q ?? null;
};
export const isFoe = (q: Hit) => 'ids' in q && q.side === 'them';

// the same thing, though it is drawn anew each frame
export const same = (a: Hit | null, b: Hit | null) => (a && 'ids' in a ? a.ids[0] : a?.b) === (b && 'ids' in b ? b.ids[0] : b?.b);
