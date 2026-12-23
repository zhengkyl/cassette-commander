// ---------- small maths. Everything lives in one coordinate space: a planet's ships and the far side of the galaxy differ only in size

export type Vec = [number, number, number];

// three directions square to each other
export interface Axes {
  n: Vec;
  u: Vec;
  v: Vec;
}

export const TAU = Math.PI * 2;
export const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a: Vec) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: Vec) => mul(a, 1 / (len(a) || 1));
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const mix = (a: Vec, b: Vec, t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

// 0 at a, 1 at b, eased in between
export const ramp = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

let seed = 11;
export const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
export const X: Vec = [1, 0, 0],
  Y: Vec = [0, 1, 0],
  Z: Vec = [0, 0, 1];

// p turned by an angle about the unit axis n
export const spin = (p: Vec, n: Vec, a: number): Vec => {
  const c = Math.cos(a),
    s = Math.sin(a);
  return add(add(mul(p, c), cross(n, p), s), n, dot(n, p) * (1 - c));
};
