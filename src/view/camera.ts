import { add, clamp, cross, dot, len, mix, mul, ramp, spin, sub, unit, type Vec, Z } from '../maths.ts';
import { still } from '../page.ts';
import { ordering } from '../ui/drag.ts';
import { groups, under } from './marks.ts';
import { cx, cy, F, H, redraw, W } from './stage.ts';
import { alive, centre, G, place } from '../war/fleets.ts';
import { BODY, nearest, type Planet, PLANETS, type Star, STARS, where } from '../war/galaxy.ts';
import { MIDDLE, nearestSector, type Sector } from '../war/milkyway.ts';
import { chosen } from '../war/names.ts';

export const FAR = 62, // where the whole cluster shows, and the whole galaxy
  OUT = 36000;

// a place the view can hold on to: beside a body, on some ships, or a spot in space. With `fix` the view follows it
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
  turn?: [from: Vec, to: Vec]; // the way it looks, if that changes too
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
  g: Sector | null;
  s: Star | null;
  p: Planet | null;
}

// from here out you see the galaxy, and its sectors stand for the stars in them
export const EDGE = 230;

// the sector, star and planet you are at, if you are close enough to be at one
export const home = (): Here => {
  const [s, a] = nearest(STARS, eye, G.t),
    [p, b] = nearest(PLANETS, eye, G.t);
  return { g: cam.d < EDGE ? nearestSector(eye) : null, s: cam.d < 9 && a < 2.6 ? s : null, p: cam.d < 0.6 && b < 0.16 ? p : null };
};

// the galaxy is flat, so from straight above it works as a map. 1 there, and 0 once you tilt it or go into a sector
export const mapped = () => ramp(80, EDGE * 1.6, cam.d) * ramp(0.93, 0.985, -cam.V[2]);

// ---------- following
export const onBody = (id: string): Anchor => ({ b: id, p: [0, 0, 0], fix: true });
export const onShips = (ids: number[]): Anchor => ({ ships: ids, p: [0, 0, 0], fix: true });

// a loose spot. Right beside a planet it is carried along, so the planet does not slide out of view
export const loose = (p: Vec): Anchor => {
  const b = home().p;
  return b ? { b: b.id, p: sub(p, where(b.id, G.t)) } : { b: null, p };
};

export const crew = (at: Anchor) => (at.ships || []).map((i) => G.ships[i]).filter(alive);
export const gone = (at: Anchor) => !!at.ships && !crew(at).length;
export const spotOf = (at: Anchor) => (at.ships ? centre(crew(at), G.t) : place(at, G.t));
export const detach = () => {
  cam.at = loose(eye);
  fly = null;
};

// ---------- the origin: what the view turns around
// what is selected. With several dots selected, the last one clicked
export const selected = (): Anchor | null => {
  const last = chosen().at(-1);
  if (last) return onShips(groups.find((q) => q.ids.includes(last.id))?.ids || [last.id]);
  return G.look ? onBody(G.look) : null;
};

export const onScreen = (q: Seen | null): q is Seen => !!q && q[0] > 0 && q[0] < W && q[1] > 0 && q[1] < H;

// not so deep that turning around it would throw you across the map
const inReach = (at: Anchor) => {
  const q = see(spotOf(at));
  return onScreen(q) && q[3] < cam.d * 3;
};

// What you follow, or else the first of these that is in reach: the selection, the middle of the planet, system, cluster or
// galaxy you are in, and the middle of the screen
export const origin = (): Anchor => {
  if (cam.at.fix || fly) return cam.at;
  const { g, s, p } = home(),
    here = p || s || g,
    list = [selected(), here ? onBody(here.id) : { b: null, p: MIDDLE }];
  return list.find((at) => at && inReach(at)) || loose(eye);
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
const TURN = 0.006; // radians for each pixel

// Turning feels like rolling a ball around the origin by the point of it that faces you. It is always as big on screen as the ball
// that rolls under the pointer at this speed, this many pixels from its middle
export const BALL = 1 / TURN;
// the way to that point from the origin
export const facing = (about: Anchor) => unit(sub(add(eye, V, -cam.d), spotOf(about)));

export const turn = (dx: number, dy: number, about = origin()) => {
  const p = gone(about) ? eye : spotOf(about),
    o = sub(p, eye),
    [x, y, z] = [dot(o, R), dot(o, U), dot(o, V)],
    pitch = Math.asin(clamp(-dot(cam.V, cam.n), -1, 1)),
    to = clamp(pitch + dy * TURN, -1.47, 1.47);
  cam.V = unit(spin(spin(cam.V, R, pitch - to), cam.n, -dx * TURN));
  frame();
  redraw();
  if (cam.at.fix || fly) return;
  // the origin keeps its place on screen. The horizon can lean with every step, so close in on it
  for (let i = 0; i < 3; i++) {
    eye = add(add(add(p, R, -x), U, -y), V, -z);
    frame();
  }
  cam.at = loose(eye);
};

export const pan = (dx: number, dy: number) => {
  const m = cam.d / F;
  eye = add(add(eye, R, -dx * m), U, dy * m);
  detach();
  redraw();
};

const closest = (at: Anchor) => (at.fix && at.b && BODY[at.b] ? BODY[at.b].r * 4 : 0.02);
// ships cannot leave the cluster, so while you aim an order the view does not either
const farthest = () => (ordering() ? Math.max(cam.d, FAR * 1.3) : OUT * 1.1);

// What keeps its place on screen as you zoom: what you follow, or else what is under the pointer, the selection if it is in
// reach, and the spot the pointer is on, as deep as the view. The keys have no pointer, so they zoom on the origin
const aimed = (x?: number, y?: number): Anchor => {
  if (cam.at.fix || x === undefined || y === undefined) return origin();
  const h = under(x, y, 22);
  if (h) return 'ids' in h ? onShips(h.ids) : onBody(h.b);
  const pick = selected(),
    m = cam.d / F;
  return pick && inReach(pick) ? pick : loose(add(add(eye, R, (x - cx) * m), U, (cy - y) * m));
};

export const zoom = (k: number, x?: number, y?: number) => {
  redraw();
  if (fly) {
    fly.l1 = clamp(fly.l1 + Math.log(k), Math.log(closest(cam.at)), Math.log(farthest()));
    return;
  }
  const held = hold(x, y),
    d = clamp(cam.d * k, Math.min(cam.d, closest(held.at)), farthest()),
    q = d / cam.d;
  if (held.at === cam.at || q === 1) {
    cam.d = d;
    return;
  }
  const p = spotOf(held.at),
    s = see(p);
  if (!s) {
    grip = null;
    return;
  }
  // the thing held may be nearer or farther than the focus. The focus settles to its depth as you zoom
  const w = s[3] * q,
    settle = Math.min(q, 1 / q) ** 2;
  cam.d = w * (cam.d / s[3]) ** settle;
  eye = add(p, sub(eye, p), q);
  frame();
  eye = add(add(add(p, V, cam.d - w), R, ((cx - s[0]) * w) / F), U, ((s[1] - cy) * w) / F);
  cam.at = loose(eye);
};

interface Grip {
  x?: number;
  y?: number;
  t: number;
  at: Anchor;
}

let grip: Grip | null = null;

// take hold of what to zoom on, once for each run of the wheel
const hold = (x?: number, y?: number): Grip => {
  const now = performance.now(),
    moved = Math.hypot((x ?? 0) - (grip?.x ?? 0), (y ?? 0) - (grip?.y ?? 0)) > 30;
  if (!grip || now - grip.t > 350 || moved || gone(grip.at)) {
    grip = { x, y, t: now, at: aimed(x, y) };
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
