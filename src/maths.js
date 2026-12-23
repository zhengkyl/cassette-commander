// ---------- small maths. Everything lives in one coordinate space: a planet's ships and the far side of the galaxy differ only in size
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len = (a) => Math.hypot(a[0], a[1], a[2]),
  unit = (a) => mul(a, 1 / (len(a) || 1)),
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const ramp = (a, b, x) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  },
  clamp = (x, a, b) => Math.max(a, Math.min(b, x));
let seed = 11;
const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const X = [1, 0, 0],
  Y = [0, 1, 0],
  Z = [0, 0, 1];
// p turned by an angle about the unit axis n
const spin = (p, n, a) => {
  const c = Math.cos(a),
    s = Math.sin(a);
  return add(add(mul(p, c), cross(n, p), s), n, dot(n, p) * (1 - c));
};
