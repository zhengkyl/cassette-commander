// ---------- drawing inside a system, in its own lengths, or in a battlefield with the middle of that as the middle
import { add, type Vec } from '../maths.ts';
import { cam, see, type Seen } from './camera.ts';
import { heading } from './draw.ts';
import { outOf, type Star, UNIT } from '../war/galaxy.ts';

let star: Star,
  from: Vec = [0, 0, 0];
export const within = <T>(s: Star, middle: Vec, act: () => T): T => {
  const was = [star, from] as const;
  [star, from] = [s, middle];
  const x = act();
  [star, from] = was;
  return x;
};
export const at = (p: Vec): Vec => outOf(star, add(from, p));
export const look = (p: Vec): Seen | null => see(at(p));
// the way a direction in the system points on the screen, from a place in it
export const points = (p: Vec, v: Vec) => {
  const far = (cam.d / UNIT) * 0.05,
    size = Math.hypot(...v) || 1,
    [a, b] = [at(p), at(add(p, v, far / size))];
  return heading(a, [b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
};
