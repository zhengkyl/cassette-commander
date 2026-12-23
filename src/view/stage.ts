// ---------- the canvas everything is drawn on
import { $ } from '../page.ts';

export const cv = $<HTMLCanvasElement>('map');
export const g = cv.getContext('2d')!;
export let W = 0,
  H = 0,
  F = 1, // pixels per unit of length, one unit away
  cx = 0,
  cy = 0;

// nothing is redrawn until something asks for it
export let dirty = true;
export const redraw = () => {
  dirty = true;
};

export const drawn = () => {
  dirty = false;
};

const MOST = 6e6; // pixels. More than this is slow to fill on a large screen
export const size = () => {
  W = innerWidth;
  H = innerHeight;
  const r = Math.min(2, devicePixelRatio || 1, Math.sqrt(MOST / (W * H)));
  cv.width = W * r;
  cv.height = H * r;
  g.setTransform(r, 0, 0, r, 0, 0);
  F = Math.min(W < H ? W * 1.45 : W, H * 1.25) * 0.95;
  cx = W / 2;
  cy = H / 2 + 16;
  redraw();
};
