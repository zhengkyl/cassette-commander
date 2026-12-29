import { add, type Axes, dot, len, mix, ramp, sub, TAU, unit, type Vec } from '../maths.ts';
import { C } from '../settings.ts';
import { cam, eye, R, see, type Seen, U, V } from './camera.ts';
import { balls } from './marks.ts';
import { cx, cy, g, H, W } from './stage.ts';

export const ink = (c: string, a: number, w: number, dash: number[] = []) => {
  g.strokeStyle = c;
  g.globalAlpha = a;
  g.lineWidth = w;
  g.setLineDash(dash);
};

export const line = (pts: Vec[]) => {
  let on = false;
  for (const p of pts) {
    const q = see(p);
    if (!q || Math.abs(q[0]) > 3e4 || Math.abs(q[1]) > 3e4) {
      on = false;
      continue;
    }
    if (on) g.lineTo(q[0], q[1]);
    else g.moveTo(q[0], q[1]);
    on = true;
  }
};

// a straight line that may run past the camera: cut off where it would go behind, and then at the edges of the screen
export const long = (a: Vec, b: Vec) => {
  const depth = (p: Vec) => dot(sub(p, eye), V) + cam.d,
    near = cam.d * 0.05,
    [da, db] = [depth(a), depth(b)];
  if (da < near && db < near) return;
  const cut = mix(a, b, (near - da) / (db - da)),
    p = see(da < near ? cut : a),
    q = see(db < near ? cut : b);
  if (!p || !q) return;
  let [from, to] = [0, 1];
  for (const [i, most] of [
    [0, W],
    [1, H],
  ]) {
    const way = q[i] - p[i],
      ends = [(-20 - p[i]) / way, (most + 20 - p[i]) / way];
    if (!way) {
      if (p[i] < -20 || p[i] > most + 20) return;
      continue;
    }
    from = Math.max(from, Math.min(...ends));
    to = Math.min(to, Math.max(...ends));
  }
  if (from >= to) return;
  g.moveTo(p[0] + (q[0] - p[0]) * from, p[1] + (q[1] - p[1]) * from);
  g.lineTo(p[0] + (q[0] - p[0]) * to, p[1] + (q[1] - p[1]) * to);
};

// draw only the stretches of a line where `shown` holds
export const pieces = (pts: Vec[], shown: (p: Vec) => boolean) => {
  let run: Vec[] = [];
  for (const p of pts)
    if (shown(p)) run.push(p);
    else {
      line(run);
      run = [];
    }
  line(run);
};

export const ring = (c: Vec, u: Vec, v: Vec, r: number, n = 72) =>
  Array.from({ length: n + 1 }, (_, i) => add(add(c, u, Math.cos((i / n) * TAU) * r), v, Math.sin((i / n) * TAU) * r));

// not hidden by the ball drawn at screen position b with a radius of r pixels
export const clearOf = (b: Seen, r: number) => (p: Vec) => {
  const e = see(p);
  return !(e && e[3] > b[3] && Math.hypot(e[0] - b[0], e[1] - b[1]) < r);
};

export const spot = (x: number, y: number, r: number, c: string) => {
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  ink(c, 0.22, 5);
  g.stroke();
  g.globalAlpha = 1;
  g.fillStyle = c;
  g.fill();
};

// ---------- small marks. Everything here is in pixels, in the ink there is
export type At = readonly number[] | null;
// the pen for what comes next, for lines and for what is filled
export const pen = (c: string, a = 1, w = 1, dash: number[] = []) => {
  ink(c, a, w, dash);
  g.fillStyle = c;
};
export const trace = (points: At[], close?: boolean) => {
  g.beginPath();
  let on = false;
  for (const p of points) {
    if (p) on ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]);
    on = !!p;
  }
  if (close && points.every((p) => p)) g.closePath();
  g.stroke();
};
export const circle = (x: number, y: number, r: number, part = 1) => {
  g.beginPath();
  g.arc(x, y, r, -TAU / 4, TAU * part - TAU / 4);
  g.stroke();
};
export const disc = (x: number, y: number, r: number) => {
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
};
// a line that dies away towards its far end
export const fading = (points: At[], a: number) => {
  for (let i = 1; i < points.length; i++) {
    g.globalAlpha = a * (1 - (i - 1) / (points.length - 1));
    trace([points[i - 1], points[i]]);
  }
};

// The shape says what something is and the color says whose. Yours are filled and theirs are hollow, for whoever can't tell the colors
// apart. A mark is one or more lines about a middle, that point to the right. A closed one can be filled
const MARKS = {
  fleet: { closed: true, lines: [[[1.6, 0], [-1.1, 1.1], [-0.5, 0], [-1.1, -1.1]]] },
  ship: { closed: true, lines: [[[1.3, 0], [-0.9, 0.85], [-0.9, -0.85]]] },
  crew: { closed: false, lines: [[[-1, 0], [1, 0]], [[0, -1], [0, 1]]] },
  gate: { closed: true, lines: [[[1.3, 0], [0, 1.3], [-1.3, 0], [0, -1.3]]] },
  clash: { closed: false, lines: [[[-1, -1], [1, 1]], [[-1, 1], [1, -1]]] },
};
// `a` is the way it points, and a hollow one hides what is behind it unless it is `clear`
export const stamp = (
  kind: keyof typeof MARKS,
  x: number,
  y: number,
  r: number,
  { a = 0, full = true, clear }: { a?: number; full?: boolean; clear?: boolean } = {},
) => {
  const { lines, closed } = MARKS[kind],
    [c, s] = [Math.cos(a) * r, Math.sin(a) * r],
    col = g.fillStyle;
  g.beginPath();
  for (const l of lines) {
    l.forEach(([p, q], i) => g[i ? 'lineTo' : 'moveTo'](x + p * c - q * s, y + p * s + q * c));
    if (closed) g.closePath();
  }
  if (!closed) return g.stroke();
  if (full) return g.fill();
  if (!clear) {
    g.fillStyle = C.bg;
    g.fill();
    g.fillStyle = col;
  }
  g.stroke();
};
// where to stop the crews on a link: two arrows that point at each other along the line, which goes the way `a`
export const pinch = (x: number, y: number, a: number) => {
  const [c, s] = [Math.cos(a), Math.sin(a)],
    p = (u: number, v: number) => [x + u * c - v * s, y + u * s + v * c];
  for (const k of [-1, 1]) trace([p(k * 9, -4.5), p(k * 3, 0), p(k * 9, 4.5)]);
};
// the corners of a frame round what is selected
export const brackets = (x: number, y: number, r: number) => {
  for (const [p, q] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ])
    trace([
      [x + p * r, y + q * r * 0.45],
      [x + p * r, y + q * r],
      [x + p * r * 0.45, y + q * r],
    ]);
};
// the way something in space points on the screen
export const heading = (p: Vec, v: Vec) => {
  const [a, b] = [see(p), see(add(p, v))];
  return a && b && Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-3 ? Math.atan2(b[1] - a[1], b[0] - a[0]) : -TAU / 4;
};

// a loop in space, `at` each part of the way round it from 0 to 1. It gets as many points as it takes to look round where you are close to it
export const loop = (at: (part: number) => Vec, n = 48) => {
  const points: Vec[] = [at(0)],
    half = [cx, cy];
  const split = (a: number, p: Vec, b: number, q: Vec, deep: number) => {
    const m = (a + b) / 2,
      o = at(m),
      [s, t, u] = [p, o, q].map(see);
    if (deep && (s || t || u)) {
      const all = s && t && u;
      let more = !all;
      if (all) {
        const wide = Math.hypot(u[0] - s[0], u[1] - s[1]) || 1,
          room = wide * 0.1 + 9,
          out = half.some((h, i) => Math.max(s[i], t[i], u[i]) < -room || Math.min(s[i], t[i], u[i]) > h * 2 + room);
        more = !out && Math.abs((u[0] - s[0]) * (t[1] - s[1]) - (u[1] - s[1]) * (t[0] - s[0])) / wide > 0.25;
      }
      if (more) {
        split(a, p, m, o, deep - 1);
        return split(m, o, b, q, deep - 1);
      }
    }
    points.push(q);
  };
  for (let i = 0; i < n; i++) split(i / n, points.at(-1)!, (i + 1) / n, at((i + 1) / n), 12);
  g.beginPath();
  for (let i = 1; i < points.length; i++) long(points[i - 1], points[i]);
  g.stroke();
};

// an arrow near the edge of the screen, clear of the panels, pointing to something out of sight
export const pointTo = (p: Vec) => {
  const o = sub(p, eye),
    [x, y] = [dot(o, R), -dot(o, U)],
    far = Math.hypot(x, y) || 1,
    [dx, dy] = [x / far, y / far],
    k = Math.min((cx - 24) / Math.abs(dx), (dy < 0 ? cy - 80 : H - 120 - cy) / Math.abs(dy)),
    [tx, ty] = [cx + dx * k, cy + dy * k];
  ink(C.names, 1, 1.4);
  g.fillStyle = C.names;
  g.beginPath();
  g.moveTo(tx, ty);
  g.lineTo(tx - dx * 18 - dy * 7, ty - dy * 18 + dx * 7);
  g.lineTo(tx - dx * 18 + dy * 7, ty - dy * 18 - dx * 7);
  g.closePath();
  g.fill();
};

// a wireframe globe with only its near side drawn
export const globe = (c: Vec, r: number, axes: Axes, col: string, light = 0.85) => {
  const q = see(c);
  if (!q) return;
  const px = r * q[2],
    cap = add(eye, V, -cam.d),
    out = unit(sub(cap, c)),
    edge = r / Math.max(r * 1.01, len(sub(cap, c)));
  balls.push([q[0], q[1], px, q[3]]);
  g.fillStyle = C.bg;
  g.globalAlpha = 1;
  g.beginPath();
  g.arc(q[0], q[1], px, 0, TAU);
  g.fill();
  ink(col, 1, 1.6);
  g.stroke();
  if (px < 9) return;
  const n = px > 60 ? 48 : 24,
    step = ((px > 90 ? 15 : 30) / 360) * TAU,
    near = (p: Vec) => dot(sub(p, c), out) / r > edge;
  const at = (la: number, lo: number) =>
    add(add(add(c, axes.u, r * Math.cos(la) * Math.cos(lo)), axes.v, r * Math.cos(la) * Math.sin(lo)), axes.n, r * Math.sin(la));
  ink(col, ramp(9, 24, px) * light, 1.1);
  g.beginPath();
  for (let la = step - TAU / 4; la < TAU / 4 - 0.01; la += step)
    pieces(
      Array.from({ length: n * 2 + 1 }, (_, i) => at(la, (i / n) * Math.PI)),
      near,
    );
  for (let lo = 0; lo < TAU - 0.01; lo += step)
    pieces(
      Array.from({ length: n + 1 }, (_, i) => at((i / n - 0.5) * Math.PI, lo)),
      near,
    );
  g.stroke();
};
