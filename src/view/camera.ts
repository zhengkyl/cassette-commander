import { add, clamp, cross, dot, len, mix, mul, ramp, spin, sub, unit, type Vec, Z } from '../maths.ts';
import { still } from '../page.ts';
import { under } from './marks.ts';
import { cx, cy, F, redraw } from './stage.ts';
import { alive, centre, G, place } from '../war/fleets.ts';
import { BODY, nearest, type Planet, PLANETS, type Star, STARS, where } from '../war/galaxy.ts';

export const FAR = 62;
export interface Anchor {
  b?: string | null;
  ships?: number[];
  p: Vec;
  fix?: boolean;
}

export type Level = 'Auto' | 'Cluster' | 'Free';
export interface Camera {
  at: Anchor;
  d: number;
  V: Vec;
  n: Vec;
  level: Level;
}

export const cam: Camera = { at: { b: null, p: [0, 0, 0] }, d: FAR, V: unit([0.53, 0.743, -0.408]), n: Z, level: 'Auto' };

// where it looks from: right, up and forward
export let eye: Vec = [0, 0, 0],
  R: Vec,
  U: Vec,
  V: Vec;
export const lookAt = (p: Vec) => {
  eye = p;
};

// a flight in progress, made in flight.ts
export interface Flight {
  s: number;
  T: number;
  from: Anchor;
  l0: number;
  l1: number;
  rise: number;
  covered: number[];
}

export let fly: Flight | null = null;
export const setFlight = (f: Flight | null) => {
  fly = f;
};

let leveling = false;
export type Seen = [x: number, y: number, scale: number, depth: number];

// a point in space as [x, y, pixels per unit of length, depth], or null behind the camera
export const see = (p: Vec): Seen | null => {
  const o = sub(p, eye),
    w = dot(o, V) + cam.d;
  if (w < cam.d * 0.04) return null;
  const k = F / w;
  return [cx + dot(o, R) * k, cy - dot(o, U) * k, k, w];
};

export interface Here {
  s: Star | null;
  p: Planet | null;
}

// the star and planet you are at, if you are close enough to be at one
export const home = (): Here => {
  const [s, a] = nearest(STARS, eye, G.t),
    [p, b] = nearest(PLANETS, eye, G.t);
  return { s: cam.d < 9 && a < 2.6 ? s : null, p: cam.d < 0.6 && b < 0.16 ? p : null };
};

// ---------- attaching
export const onBody = (id: string): Anchor => ({ b: id, p: [0, 0, 0], fix: true });
export const onShips = (ids: number[]): Anchor => ({ ships: ids, p: [0, 0, 0], fix: true });

// a loose spot. Right beside a planet it is carried along, so the planet does not slide out of view
export const loose = (p: Vec): Anchor => {
  const b = home().p;
  return b ? { b: b.id, p: sub(p, where(b.id, G.t)) } : { b: null, p };
};

export const crew = (at: Anchor) => (at.ships || []).map((i) => G.ships[i]).filter(alive);
export const spotOf = (at: Anchor) => (at.ships ? centre(crew(at), G.t) : place(at, G.t));
export const detach = () => {
  cam.at = loose(eye);
  fly = null;
};

// ---------- the horizon
export const LEVELS: Record<Level, string> = {
  Auto: 'levels to each system',
  Cluster: 'level with the cluster',
  Free: 'stays as you leave it',
};

// Auto leans from the cluster's level to a system's as you come in, so it only ever moves when you do
const levelAt = (): Vec => {
  if (cam.level === 'Free') return cam.n;
  if (cam.level === 'Cluster') return Z;
  const [s, a] = nearest(STARS, eye, G.t);
  return unit(mix(Z, s.n, ramp(16, 6, cam.d) * ramp(3, 1.5, a)));
};

// lean the whole view over with the horizon, so what you look at keeps its angle to it
export const frame = (k = 1) => {
  const to = levelAt(),
    c = cross(cam.n, to),
    s = len(c),
    a = Math.atan2(s, dot(cam.n, to));
  if (a > 1e-7) {
    const axis = s > 1e-6 ? mul(c, 1 / s) : cam.V;
    cam.V = unit(spin(cam.V, axis, a * k));
    cam.n = unit(spin(cam.n, axis, a * k));
  }
  V = cam.V;
  R = unit(cross(V, cam.n));
  U = cross(R, V);
  return a * (1 - k);
};

export const setLevel = (name: Level) => {
  cam.level = name;
  leveling = true;
  redraw();
};

// ease towards a horizon that was just switched. Says whether there is more to do
export const settle = (dt: number) => {
  const left = frame(leveling && !still.matches ? Math.min(1, dt * 7) : 1) > 0.001;
  if (!left) leveling = false;
  return left;
};

export const roll = (a: number) => {
  cam.level = 'Free';
  cam.n = unit(spin(cam.n, V, a));
  redraw();
};

// ---------- moving
export const turn = (dx: number, dy: number) => {
  const pitch = Math.asin(clamp(-dot(cam.V, cam.n), -1, 1)),
    to = clamp(pitch + dy * 0.006, -1.47, 1.47);
  cam.V = unit(spin(spin(cam.V, R, pitch - to), cam.n, -dx * 0.006));
  frame();
  redraw();
};

export const pan = (dx: number, dy: number) => {
  const m = cam.d / F;
  eye = add(add(eye, R, -dx * m), U, dy * m);
  detach();
  redraw();
};

const closest = (at: Anchor) => (at.fix && at.b ? BODY[at.b].r * 4 : 0.02);

// Attached, a zoom changes the distance and nothing else. Loose, whatever is under the pointer stays under the pointer
export const zoom = (k: number, x = cx, y = cy) => {
  redraw();
  if (fly) {
    fly.l1 = clamp(fly.l1 + Math.log(k), Math.log(closest(cam.at)), Math.log(FAR * 1.3));
    return;
  }
  const held = cam.at.fix ? cam : hold(x, y),
    d = clamp(cam.d * k, Math.min(cam.d, closest(held.at)), FAR * 1.3),
    q = d / cam.d;
  if (cam.at.fix || q === 1) {
    cam.d = d;
    return;
  }
  const p = spotOf(held.at),
    s = see(p);
  if (!s) {
    grip = null;
    return;
  }
  // the thing under the pointer may be nearer or farther than the focus. Coming in, the focus settles to its depth
  const w = s[3] * q,
    settle = q < 1 ? q ** 2 : 1;
  cam.d = w * (cam.d / s[3]) ** settle;
  eye = add(p, sub(eye, p), q);
  frame();
  eye = add(add(add(p, V, cam.d - w), R, ((cx - s[0]) * w) / F), U, ((s[1] - cy) * w) / F);
  cam.at = loose(eye);
};

interface Grip {
  x: number;
  y: number;
  t: number;
  at: Anchor;
}

let grip: Grip | null = null;

// take hold of what is under the pointer, once for each run of the wheel
const hold = (x: number, y: number): Grip => {
  const now = performance.now();
  if (!grip || now - grip.t > 350 || Math.hypot(x - grip.x, y - grip.y) > 30 || (grip.at.ships && !crew(grip.at).length)) {
    const h = under(x, y, 22),
      m = cam.d / F;
    grip = { x, y, t: now, at: !h ? loose(add(add(eye, R, (x - cx) * m), U, (cy - y) * m)) : 'ids' in h ? onShips(h.ids) : onBody(h.b) };
  }
  grip.t = now;
  return grip;
};

// the wheel, eased out over the next few frames
let pushed = 0,
  wheelAt: [number, number] = [0, 0];
export const push = (amount: number, x: number, y: number) => {
  pushed += amount;
  wheelAt = [x, y];
};

export const stopPush = () => {
  pushed = 0;
};

export const coast = (dt: number) => {
  if (Math.abs(pushed) <= 0.002) return stopPush();
  const p = still.matches ? pushed : pushed * Math.min(1, dt * 11);
  pushed -= p;
  zoom(Math.exp(p), ...wheelAt);
};
