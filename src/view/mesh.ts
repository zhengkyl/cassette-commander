// ---------- the gravity mesh: a round window, always the same size on screen, onto a surface that belongs to the system.
// The star and planets press wells into it. Every size here is a fixed distance in space, so zooming never changes its shape
import { add, clamp, dot, sub, TAU, type Vec } from '../maths.ts';
import { C } from '../settings.ts';
import { cam, eye } from './camera.ts';
import { ink, line } from './draw.ts';
import { g } from './stage.ts';
import { PLANETS, type Star } from '../war/galaxy.ts';

const SAG = 0.03,
  STAR_WELL = { deep: 0.6, wide: 0.14 },
  WORLD_WELL = 0.06;
export const press = (s: Star, t: number) => {
  const wells = PLANETS.filter((p) => p.star === s.star).map((p) => {
    const a = p.a + (TAU * t) / p.T;
    return [Math.cos(a) * p.R, Math.sin(a) * p.R, 0.022 + p.r * 2.5];
  });
  return (x: number, y: number) => {
    let h = -SAG - STAR_WELL.deep / (1 + (x * x + y * y) / STAR_WELL.wide ** 2) ** 2;
    for (const [a, b, deep] of wells) h -= deep / (1 + ((x - a) ** 2 + (y - b) ** 2) / WORLD_WELL ** 2) ** 2;
    return h;
  };
};

// into and out of a system's own flat coordinates
export const flat = (s: Star, p: Vec) => {
  const o = sub(p, s.at);
  return [dot(o, s.u), dot(o, s.v)];
};

export const lay = (s: Star, x: number, y: number, z: number) => add(add(add(s.at, s.u, x), s.v, y), s.n, z);
const RINGS = [
  [0.3, 0.95],
  [0.5, 0.72],
  [0.7, 0.5],
  [0.86, 0.32],
  [2, 0.18],
]; // fainter towards the edge of the window
export const mesh = (s: Star, t: number, a: number) => {
  if (a < 0.02) return;
  const h = press(s, t),
    at = (x: number, y: number) => lay(s, x, y, h(x, y)),
    [ex, ey] = flat(s, eye),
    R = cam.d * 0.8;
  // Coming closer, a new line fades in halfway between each pair. When it is fully there it counts as one of the pair, and so on down
  const cell = 0.1 * 2 ** Math.ceil(Math.log2(R / 28 / 0.1)),
    between = clamp((28 - R / cell) / 12, 0, 1),
    dash = Math.min(cell / 2, WORLD_WELL * 0.8);
  const lines = [0, 1].map(() => RINGS.map((): Vec[][] => []));
  const ways: [number, number, (q: number, c: number) => Vec][] = [
    [ex, ey, at],
    [ey, ex, (q, c) => at(c, q)],
  ];
  for (const [u, v, point] of ways)
    for (let i = Math.ceil((u - R) / cell); i * cell < u + R; i++) {
      const odd = i & 1,
        q = i * cell,
        m = Math.sqrt(Math.max(0, R * R - (q - u) ** 2));
      if (odd && between < 0.02) continue;
      let run: Vec[] = [],
        was = -1;
      const put = (c: number) => {
        const d = Math.hypot(q - u, c - v) / R,
          now = RINGS.findIndex((x) => d < x[0]),
          p = point(q, c);
        if (now !== was) {
          if (run.length) run.push(p);
          run = [];
          lines[odd][now].push(run);
          was = now;
        }
        run.push(p);
      };
      put(v - m);
      for (let j = Math.ceil((v - m) / dash); j * dash < v + m; j++) put(j * dash);
      put(v + m);
    }
  lines.forEach((set, odd) =>
    set.forEach((l, i) => {
      ink(C.mesh, a * RINGS[i][1] * (odd ? between : 1), 1);
      g.beginPath();
      l.forEach(line);
      g.stroke();
    }),
  );
  // the rim, marked off like a compass
  const rim = (i: number, k: number) => {
    const b = (i / 72) * TAU;
    return at(ex + Math.cos(b) * R * k, ey + Math.sin(b) * R * k);
  };
  ink(C.mesh, a * 0.7, 1.3);
  g.beginPath();
  line(Array.from({ length: 145 }, (_, i) => rim(i / 2, 1)));
  for (let i = 0; i < 72; i++) line([rim(i, 1), rim(i, i % 6 ? 1.012 : 1.03)]);
  g.stroke();
};
