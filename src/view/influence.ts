import { clamp } from '../maths.ts';
import { still } from '../page.ts';
import { C, LAY } from '../settings.ts';
import { see, type Seen } from './camera.ts';
import { ink } from './draw.ts';
import { g, H, redraw, W } from './stage.ts';
import { lines } from './supply.ts';
import { G } from '../war/fleets.ts';
import { type Side, STARS } from '../war/galaxy.ts';
import { LINKED, WORLDS } from '../war/supply.ts';

type Points = (Seen | null)[]; // the stars on screen
interface Shape {
  side: Side;
  r: number[];
  stars: number[];
  joins: [number, number, number][];
  z: number;
  k: number;
  cut: boolean;
}

interface Grid {
  x0: number;
  y0: number;
  nx: number;
  ny: number;
}

// ---------- influence: how far each side's hold on a star reaches. A ball looks like a circle from anywhere, so this is
// worked out flat on the screen. Near neighbours melt into one shape; shapes that are not neighbours overlap, nearest on top
const reach = { us: STARS.map(() => 0), them: STARS.map(() => 0) };
const CELL = 9; // screen pixels between samples
let settled = false,
  depth = new Float32Array(0);
const spread = () => {
  for (const side of ['us', 'them'] as const)
    STARS.forEach((_, i) => {
      const worlds = WORLDS[i],
        n = worlds.filter((p) => G.own[p.id] === side).length / worlds.length;
      const now = reach[side][i],
        to = n ? 2.6 + 2.5 * n : 0;
      if (!settled || still.matches || Math.abs(to - now) < 0.01) reach[side][i] = to;
      else {
        reach[side][i] += (to - now) * 0.08;
        redraw();
      }
    });
  settled = true;
};

// stars of one side, gathered with the neighbours they reach. What is cut off comes apart from the rest
const shapesOf = (side: Side, at: Points): Shape[] => {
  const r = reach[side],
    root = STARS.map((_, i) => i),
    find = (i: number): number => (root[i] === i ? i : find(root[i]));
  const joins = LINKED.filter(([i, j]) => r[i] >= 1 && r[j] >= 1 && at[i] && at[j] && lines[side].has(i) === lines[side].has(j)),
    sets = new Map<number, number[]>();
  for (const [i, j] of joins) root[find(i)] = find(j);
  STARS.forEach((_, i) => {
    if (r[i] > 0.05 && at[i]) sets.set(find(i), [...(sets.get(find(i)) || []), i]);
  });
  return [...sets.values()].map((stars) => ({
    side,
    r,
    stars,
    joins: joins.filter(([i]) => stars.includes(i)),
    z: stars.reduce((q, i) => q + at[i]![3], 0) / stars.length,
    k: stars.reduce((q, i) => q + at[i]![2], 0) / stars.length,
    cut: !stars.some((i) => lines[side].has(i)),
  }));
};

// how deep each point of a coarse grid lies inside a shape, in pixels. Returns the grid, or null if it is off screen
const sound = ({ r, stars, joins, k }: Shape, at: Points): Grid | null => {
  const melt = 1.15 * k,
    lim = melt * 7,
    soft = (1.6 * k) ** 2,
    pad = melt * 2 + CELL * 2;
  const discs = stars.map((i) => [at[i]![0], at[i]![1], r[i] * at[i]![2]]);
  const necks = joins.map(([i, j, D]) => {
    const p = at[i]!,
      q = at[j]!,
      dx = q[0] - p[0],
      dy = q[1] - p[1],
      a = r[i] * p[2] * 0.8,
      b = r[j] * q[2] * 0.8;
    const waist = (Math.min(r[i], r[j]) * clamp(0.95 - (D - r[i] - r[j]) / 11, 0.35, 0.8) * (p[2] + q[2])) / 2;
    return { x: p[0], y: p[1], dx, dy, inv: 1 / (dx * dx + dy * dy || 1), a, b, pinch: 16 * Math.max(0, (a + b) / 2 - waist) };
  });
  const x0 = Math.max(Math.min(...discs.map((b) => b[0] - b[2])) - pad, -40),
    x1 = Math.min(Math.max(...discs.map((b) => b[0] + b[2])) + pad, W + 40);
  const y0 = Math.max(Math.min(...discs.map((b) => b[1] - b[2])) - pad, -40),
    y1 = Math.min(Math.max(...discs.map((b) => b[1] + b[2])) + pad, H + 40);
  const nx = Math.ceil((x1 - x0) / CELL) + 1,
    ny = Math.ceil((y1 - y0) / CELL) + 1;
  if (nx < 3 || ny < 3) return null;
  if (depth.length < nx * ny) depth = new Float32Array(nx * ny);
  for (let j = 0, n = 0; j < ny; j++)
    for (let i = 0; i < nx; i++, n++) {
      depth[n] = -lim;
      if (!i || !j || i === nx - 1 || j === ny - 1) continue;
      const x = x0 + i * CELL,
        y = y0 + j * CELL;
      let sum = 0;
      for (const b of discs) {
        const e = x - b[0],
          f = y - b[1],
          d = Math.sqrt(e * e + f * f) - b[2];
        if (d < lim) sum += Math.exp(-d / melt);
      }
      for (const b of necks) {
        const e = x - b.x,
          f = y - b.y,
          t = clamp((e * b.dx + f * b.dy) * b.inv, 0, 1),
          u = e - b.dx * t,
          v = f - b.dy * t;
        const wide = b.a + (b.b - b.a) * t - b.pinch * (t * (1 - t)) ** 2,
          d = Math.sqrt(u * u + v * v + soft) - Math.sqrt(wide * wide + soft);
        if (d < lim) sum += Math.exp(-d / melt);
      }
      if (sum > 0) depth[n] = Math.max(-lim, melt * Math.log(sum));
    }
  return { x0, y0, nx, ny };
};

type Cut = [number, number, number];

// the silhouette, traced between samples as closed loops
const outline = ({ x0, y0, nx, ny }: Grid) => {
  const next = new Map<number, Cut>(),
    path = new Path2D();
  // where the edge crosses between two samples that sit side by side. Each crossing has its own number
  const cut = (n: number, m: number): Cut => {
    const t = depth[n] / (depth[n] - depth[m]),
      i = n % nx,
      j = (n - i) / nx,
      a = m % nx,
      b = (m - a) / nx;
    return [Math.min(n, m) * 2 + (Math.abs(m - n) === 1 ? 0 : 1), x0 + (i + (a - i) * t) * CELL, y0 + (j + (b - j) * t) * CELL];
  };
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const n = j * nx + i,
        q = [n, n + 1, n + nx + 1, n + nx],
        inside = q.map((m) => depth[m] > 0),
        out: Cut[] = [],
        back: Cut[] = [];
      q.forEach((m, e) => {
        const f = (e + 1) % 4;
        if (inside[e] !== inside[f]) (inside[e] ? out : back).push(cut(m, q[f]));
      });
      if (out.length === 2 && q.reduce((s, m) => s + depth[m], 0) > 0) back.reverse();
      out.forEach((o, e) => next.set(o[0], [o[1], o[2], back[e][0]]));
    }
  while (next.size) {
    let k = next.keys().next().value!,
      first = true;
    for (let o: Cut | undefined; (o = next.get(k)); k = o[2]) {
      next.delete(k);
      if (first) path.moveTo(o[0], o[1]);
      else path.lineTo(o[0], o[1]);
      first = false;
    }
    path.closePath();
  }
  return path;
};

// squares that halve at each step inwards. They belong to the shape and grow with it, and new lines fade in between the old
const squares = ({ x0, y0, nx, ny }: Grid, { side, r, stars, k }: Shape, at: Points, a: number) => {
  const unitPx = 1.21 * k,
    n = Math.floor(Math.log2(unitPx / 20)),
    gap = unitPx / 2 ** n,
    fade = gap / 20 - 1;
  const mx = stars.reduce((q, i) => q + at[i]![0], 0) / stars.length,
    my = stars.reduce((q, i) => q + at[i]![1], 0) / stars.length;
  // a step is a height on a ball, so steps crowd together near the edge the way a globe falls away
  const deep = Math.max(...stars.map((i) => r[i])) * k,
    [low, high] = [0.55, 0.85].map((h) => deep * (1 - Math.sqrt(1 - h * h)));
  // walk the samples beside a line and hand over each stretch deeper than `level`
  const walk = (
    count: number,
    from: number,
    stride: number,
    frac: number,
    side2: number,
    start: number,
    level: number,
    seg: (p: number, q: number) => void,
  ) => {
    let on = false,
      open = 0,
      was = 0;
    for (let q = 0; q < count; q++) {
      const m = from + q * stride,
        v = depth[m] + (depth[m + side2] - depth[m]) * frac - level;
      if (v > 0 !== on) {
        const p = start + (q - v / (v - was)) * CELL;
        if (on) seg(open, p);
        else open = p;
        on = !on;
      }
      was = v;
    }
  };
  const rule = (step: number, shift: number, alpha: number, level: number) => {
    if (alpha < 0.02) return;
    ink(C[side], a * alpha, 1);
    g.beginPath();
    const each = (mid: number, start: number, count: number, size: number, draw: (p: number, e: number, frac: number) => void) => {
      for (
        let i = Math.ceil((Math.max(start, -2) - mid - shift) / step), p;
        (p = mid + shift + i * step) < Math.min(start + count * CELL, size + 2);
        i++
      ) {
        const c = (p - start) / CELL,
          e = Math.floor(c);
        if (e >= 0 && e < count - 1) draw(p, e, c - e);
      }
    };
    each(mx, x0, nx, W, (x, e, f) =>
      walk(ny, e, nx, f, 1, y0, level, (p, q) => {
        g.moveTo(x, p);
        g.lineTo(x, q);
      }),
    );
    each(my, y0, ny, H, (y, e, f) =>
      walk(nx, e * nx, 1, f, nx, x0, level, (p, q) => {
        g.moveTo(p, y);
        g.lineTo(q, y);
      }),
    );
    g.stroke();
  };
  rule(gap, 0, 1, 0);
  rule(gap, gap / 2, fade, 0);
  rule(gap, gap / 2, 1 - fade, low);
  rule(gap / 2, gap / 4, fade, low);
  rule(gap / 2, gap / 4, 1 - fade, high);
  rule(gap / 4, gap / 8, fade, high);
};

export const influence = (a: number) => {
  spread();
  if (a < 0.02) return;
  const at = STARS.map((s) => see(s.at)),
    strong = LAY.strength / 100;
  for (const shape of (['us', 'them'] as const).flatMap((side) => shapesOf(side, at)).sort((p, q) => q.z - p.z)) {
    const grid = sound(shape, at);
    if (!grid) continue;
    const edge = outline(grid);
    g.fillStyle = C.bg;
    g.globalAlpha = a * (0.3 + 0.55 * strong);
    g.fill(edge, 'evenodd');
    if (!shape.cut) squares(grid, shape, at, a * strong);
    ink(C[shape.side], a * (0.35 + 0.6 * strong), 1.5, shape.cut ? [3, 6] : undefined);
    g.stroke(edge);
  }
};
