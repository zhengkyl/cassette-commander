// ---------- the grids in a system. One is at the level of the star, and another at the level of what the view is about, in a color of its
// own. That one only shows once the two are apart. Both are flat, fixed in space, and only a round window onto them moves, right above
// or below what the view turns round
import { clamp, dot, sub, type Vec } from '../maths.ts';
import { still } from '../page.ts';
import { C } from '../settings.ts';
import { cam, eye, origin, scale, spotOf, subject, V } from './camera.ts';
import { ink, long } from './draw.ts';
import { at, within } from './local.ts';
import { g, redraw } from './stage.ts';
import { into, type Star, UNIT } from '../war/galaxy.ts';
import { place } from '../war/war.ts';

const FADES = [
  [0.3, 0.95],
  [0.5, 0.72],
  [0.7, 0.5],
  [0.86, 0.32],
  [1, 0.18],
]; // fainter towards the edge of the window

// the plane at the height of `from`, with two lines that cross there. `size` is how wide the window is, against how far off it is
const grid = (from: Vec, spot: Vec, a: number, col: string, size: number) => {
  const mid: Vec = [spot[0], spot[1], from[2]],
    wide = (dot(sub(at(mid), eye), V) + cam.d) / UNIT;
  if (wide <= 0 || a < 0.02) return;
  const R = wide * size,
    // coming closer, a new line fades in halfway between each pair. When it is fully there it counts as one of the pair
    fine = (wide * 0.36) / 28,
    cell = 2 ** Math.ceil(Math.log2(fine)),
    between = clamp((1 - fine / cell) * 2.33, 0, 1);
  for (const [k, [, bright]] of FADES.entries())
    for (const odd of [0, 1]) {
      const light = a * bright * (odd ? between : 1);
      if (light < 0.01) continue;
      ink(col, light, 1);
      g.beginPath();
      for (const i of [0, 1]) {
        const [u, v] = [mid[i], mid[1 - i]],
          end = (q: number, c: number) => at(i ? [c, q, from[2]] : [q, c, from[2]]);
        for (let n = Math.ceil((u - R - from[i]) / cell); from[i] + n * cell < u + R; n++) {
          if ((n & 1) !== odd) continue;
          const q = from[i] + n * cell,
            half = (r: number) => Math.sqrt(Math.max(0, (r * R) ** 2 - (q - u) ** 2)),
            [near, far] = [k ? half(FADES[k - 1][0]) : 0, half(FADES[k][0])];
          if (far > near) for (const s of [-1, 1]) long(end(q, v + s * near), end(q, v + s * far));
        }
      }
      g.stroke();
    }
};

let floor = 1, // how bright the grid at the star is
  last = 0;
const layers = new Map<string, number>(); // and the ones at what the view is about, or was a moment ago
const localOf = (s: Star, id: string): Vec | null => {
  const p = place(id);
  return p && into(s, p);
};
// the grid at a thing is only a small patch round it, for as long as the one at the star is there too. On its own it fills the view
const patch = (s: Star, id: string, focus: Vec, a: number) => {
  const p = localOf(s, id);
  if (p) grid(p, id === subject(s) ? focus : p, a, C.patch, 0.36 - 0.2 * floor);
};
const focusOf = (s: Star) => into(s, spotOf(origin()));

export const drawGrids = (s: Star, a: number) => {
  const here = subject(s),
    id = here === s.id ? null : here,
    p = id && localOf(s, id),
    focus = focusOf(s),
    now = performance.now(),
    dt = Math.min(0.1, (now - last) / 1000),
    part = (x: number) => clamp(x, 0, 1),
    lean = Math.abs(dot(V, s.n)),
    // the first one fades out up close, when it is far off, or when its lines would race past something that moves
    away = 1 + ((Math.abs(focus[2]) / Math.max(0.2, lean)) * UNIT) / cam.d,
    keep = !id || !p ? 1 : Math.min(part(Math.log(7 / away) / Math.log(3)), id[0] === 'j' ? 1 : part(1 - Math.log(scale()) / Math.log(4))),
    ease = (was: number, to: number) => {
      if (still.matches || Math.abs(was - to) < 0.004) return to;
      redraw();
      return to + (was - to) * Math.exp(-dt * 6);
    };
  last = now;
  floor = ease(floor, keep);
  if (id && !layers.has(id)) layers.set(id, 0);
  for (const [o, was] of layers) {
    const q = localOf(s, o),
      next = !q ? 0 : ease(was, o === id ? Math.max(1 - keep, part((Math.abs(q[2]) * scale() * Math.sqrt(1 - lean * lean)) / 80)) : 0);
    if (o === id || next > 0.01) layers.set(o, next);
    else layers.delete(o);
  }
  within(s, [0, 0, 0], () => {
    grid([0, 0, 0], focus, 0.5 * a * floor * (1 - 0.5 * Math.max(0, ...layers.values())), C.mesh, 0.36);
    for (const [o, bright] of layers) patch(s, o, focus, a * (0.5 + 0.3 * floor) * bright);
  });
};
// the grid goes through the middle of a planet, so in front it is over it
export const gridOver = (s: Star, id: string) => within(s, [0, 0, 0], () => patch(s, id, focusOf(s), 0.5 * (layers.get(id) ?? 0)));
