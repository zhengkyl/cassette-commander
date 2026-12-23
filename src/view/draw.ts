import { add, type Axes, cross, dot, len, mix, ramp, sub, TAU, unit, type Vec } from '../maths.ts';
import { C } from '../settings.ts';
import { cam, eye, R, see, type Seen, U, V } from './camera.ts';
import { balls, bodies, FAINT, type Mark, veil } from './marks.ts';
import { cx, cy, g, H, W } from './stage.ts';
import { G } from '../war/fleets.ts';
import { BODY, STARS, where } from '../war/galaxy.ts';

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

// how much of something shows, by how deep it is
export const shade = (z: number) => 1 - veil(z) * (1 - FAINT);

export const spot = (x: number, y: number, r: number, c: string, hollow?: boolean, a = 1) => {
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  if (a === 1) {
    ink(c, 0.22, 5);
    g.stroke();
  }
  g.globalAlpha = a;
  g.fillStyle = hollow ? C.bg : c;
  g.fill();
  if (hollow) {
    ink(c, a, 2.2);
    g.stroke();
  }
};

export const brackets = (x: number, y: number, r: number, col = C.names) => {
  const c = r * 0.55;
  ink(col, 1, 2.2);
  g.beginPath();
  for (const [i, j] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    g.moveTo(x + i * (r - c), y + j * r);
    g.lineTo(x + i * r, y + j * r);
    g.lineTo(x + i * r, y + j * (r - c));
  }
  g.stroke();
};

// a system's radius, and how wide it must be in pixels before you can tell its planets from its star
export const SYSTEM = 1.35,
  APART = 170;

// where a star or planet is on screen. From too far out to tell them apart, a planet's star stands for it
export const disc = (id: string): Mark | null => {
  if (!BODY[id]) return bodies.find((q) => q.b === id) ?? null;
  const star = STARS[BODY[id].star],
    s = see(star.at);
  if (s && SYSTEM * s[2] < APART) id = star.id;
  const q = see(where(id, G.t));
  return q && { x: q[0], y: q[1], r: Math.max(6, BODY[id].r * q[2]) };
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
export const globe = (c: Vec, r: number, axes: Axes, col: string) => {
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
  ink(col, ramp(9, 24, px) * 0.85, 1.1);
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

// a straight course with a flat tip lying level at its end
export const course = (from: Vec, to: Vec, n: Vec, col: string, full: boolean) => {
  const q = see(to),
    all = len(sub(to, from)),
    d = unit(sub(to, from));
  ink(col, full ? 1 : 0.6, full ? 2 : 1.2);
  g.beginPath();
  line([0, 0.25, 0.5, 0.75, 1].map((k) => mix(from, to, k)));
  g.stroke();
  if (!q) return;
  const s = Math.min((full ? 20 : 11) / q[2], all * 0.5),
    b = add(to, d, -s),
    w = unit(cross(d, n)),
    l = see(add(b, w, s * 0.42)),
    r = see(add(b, w, -s * 0.42));
  if (!l || !r) return;
  ink(col, shade(q[3]), 1.4);
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(l[0], l[1]);
  g.lineTo(q[0], q[1]);
  g.lineTo(r[0], r[1]);
  g.closePath();
  g.fill();
  g.stroke();
};
