// ---------- what the pointer is doing right now
import { type Vec } from '../maths.ts';
import { type Anchor } from '../view/camera.ts';

export interface Press {
  kind: 'pan' | 'turn' | 'lift';
  x: number;
  y: number;
  x0: number;
  y0: number;
  button: number;
  t: number; // when it was pressed
  moved: boolean;
  about?: Anchor; // the origin, while turning
  held?: Vec; // and the way from there to the point held on the ball around it
  from?: Vec; // the place in the open that is raised or lowered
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

// a press may still be a click, and select something else to turn around. It counts as turning once it moves or is held this long
export const HOLD = 250;
export const turning = () =>
  drag?.kind === 'turn' && (drag.moved || performance.now() - drag.t >= HOLD) ? { about: drag.about, held: drag.held } : rounding;

// the same while the arrow keys turn the view
let rounding: { about: Anchor; held: Vec } | undefined;
export const setRounding = (r?: typeof rounding) => {
  rounding = r;
};
