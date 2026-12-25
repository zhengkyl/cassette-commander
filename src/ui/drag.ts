// ---------- what the pointer is doing right now
// where an order would go: `hit` is a body itself, otherwise a point, maybe beside one
import { type Vec } from '../maths.ts';
import { type Anchor } from '../view/camera.ts';
import { type Hit } from '../view/marks.ts';
import { type Pitch } from '../war/pitches.ts';

export interface Target {
  b: string | null;
  p: Vec;
  hit?: boolean;
  foot?: Vec;
}

export interface Press {
  kind: 'order' | 'lend' | 'pan' | 'turn';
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
  way?: number[]; // the sectors a fleet would go through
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

// ships waiting to be shown which enemy to fire on
export let gunners: number[] | null = null;
export const setGunners = (ids: number[] | null) => {
  gunners = ids;
};

// a fleet being sent to another sector
export const lending = () => (drag?.kind === 'lend' && drag.moved && drag.way ? { x: drag.x, y: drag.y, way: drag.way } : null);

export const turning = () => (drag?.kind === 'turn' ? { about: drag.about, held: drag.held } : undefined);

// the order being aimed or thought about, if there is one
export interface Order {
  to: Target;
  ids: number[];
  pitch?: Pitch; // the plan it belongs to
}

// the stars a commander is talking about, plan by plan, which are numbered on the map
export let told: (number | null)[] = [];
export const setTold = (stars: (number | null)[]) => {
  told = stars;
};

// an order being thought about, shown as if it were aimed
let plan: Order | null = null;
export const setPlan = (o: Order | null) => {
  plan = o;
};

export const ordering = (): Order | null => (drag?.kind === 'order' && drag.moved && drag.to ? { to: drag.to, ids: drag.ids } : plan);
