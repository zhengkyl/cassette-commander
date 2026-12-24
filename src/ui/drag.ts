// ---------- what the pointer is doing right now
// where an order would go: `hit` is a body itself, otherwise a point, maybe beside one
import { type Vec } from '../maths.ts';
import { type Anchor } from '../view/camera.ts';
import { type Hit } from '../view/marks.ts';

export interface Target {
  b: string | null;
  p: Vec;
  hit?: boolean;
  foot?: Vec;
}

export interface Press {
  kind: 'order' | 'pan' | 'turn';
  x: number;
  y: number;
  x0: number;
  y0: number;
  button: number;
  hit: Hit | null;
  moved: boolean;
  ids: number[];
  to?: Target;
  base?: Vec;
  baseY: number;
  about?: Anchor; // the origin, while turning
  held?: Vec; // and the way from there to the point held on the ball around it
}

interface Fingers {
  d: number;
  a: number;
  x: number;
  y: number;
}

export interface Pinch {
  kind: 'pinch';
  from: Fingers;
  p: Fingers;
  moves?: boolean;
  twists?: boolean;
}

export let drag: Press | Pinch | null = null;
export const setDrag = (d: Press | Pinch | null) => {
  drag = d;
};

export let hover: [number, number] | null = null;
export const setHover = (at: [number, number] | null) => {
  hover = at;
};

export const turning = () => (drag?.kind === 'turn' ? { about: drag.about, held: drag.held } : undefined);

// the order being aimed, if there is one
export interface Order {
  to: Target;
  ids: number[];
}

export const ordering = (): Order | null => (drag?.kind === 'order' && drag.moved && drag.to ? { to: drag.to, ids: drag.ids } : null);
