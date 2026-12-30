import { add, apart, clamp, cross, dot, len, mix, mul, ramp, spin, sub, unit, type Vec, Z } from '../maths.ts';
import { still } from '../page.ts';
import { choosing } from '../ui/orders.ts';
import { under } from './marks.ts';
import { cx, cy, F, H, redraw, W } from './stage.ts';
import { nearest, type Star, STARS, UNIT } from '../war/galaxy.ts';
import { MIDDLE, nearestSector, type Sector } from '../war/milkyway.ts';
import { bodies, type World } from '../war/space.ts';
import { fleetBy, G, place, systemAt } from '../war/war.ts';

export const FAR = 62, // where the whole cluster shows, a whole system, and the whole galaxy
  WHOLE = 3.4,
  OUT = 36000;

// a place the view can hold on to: beside something with an id, or a spot in space
export interface Anchor {
  b: string | null;
  p: Vec;
}

export type Level = 'Auto' | 'Cluster' | 'Free';
export interface Camera {
  at: Anchor;
  d: number;
  V: Vec;
  n: Vec;
  level: Level;
  centered?: boolean; // the selection stays in the middle, until you switch that off or move away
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
  p: World | null;
}

// from here out you see the galaxy, and its sectors stand for the stars in them
export const EDGE = 230;

// pixels to a length in a system, and how far in that is: 0 where fleets are marks, and 1 where they are ships
export const scale = () => (UNIT * F) / cam.d;
export const close = () => clamp(Math.log(scale() / 4) / Math.log(9 / 4), 0, 1);

// the sector, star and planet or fight you are at, if you are close enough to be at one
export const home = (): Here => {
  const [s, a] = nearest(STARS, eye, G.t),
    at = cam.d < 9 && a < 2.6 ? s : null;
  return {
    g: cam.d < EDGE ? nearestSector(eye) : null,
    s: at,
    p: (at && cam.d < 0.05 && bodies(systemAt(at.star)).find((b) => apart(place(b.id)!, eye) < 40 * UNIT)) || null,
  };
};

// the galaxy is flat, so from straight above it works as a map. 1 there, and 0 once you tilt it or go into a sector
export const mapped = () => ramp(80, EDGE * 1.6, cam.d) * ramp(0.93, 0.985, -cam.V[2]);

// ---------- what the view goes along with: whatever moves that you went to or zoomed in on, or it would slide off the screen
const on = (b: string): Anchor => ({ b, p: [0, 0, 0] });
const beside = (b: string, p: Vec): Anchor => ({ b, p: sub(p, place(b)!) });
export const along = () => (cam.at.b && 'pfc'.includes(cam.at.b[0]) && place(cam.at.b) ? cam.at.b : null);
// a spot beside that. Right beside a planet that is always the planet, which would race away otherwise
const loose = (p: Vec): Anchor => {
  const b = along() ?? home().p?.id;
  return b ? beside(b, p) : { b: null, p };
};
export const gone = (at: Anchor) => !!at.b && !place(at.b);
let last: Vec = [0, 0, 0]; // where the view was, for when what it goes along with is gone
export const spotOf = (at: Anchor): Vec => (last = at.b ? add(place(at.b) ?? sub(last, at.p), at.p) : at.p);
export const detach = () => {
  cam.centered = false;
  cam.at = { b: null, p: eye };
  cam.at = loose(eye);
  fly = null;
};

// ---------- the origin: what the view turns around
// what is selected. With several fleets selected, the last one clicked
export const selected = (): Anchor | null => {
  const last = G.sel.at(-1);
  return last !== undefined && place('f' + last) ? on('f' + last) : G.look && place(G.look) ? on(G.look) : null;
};

export const onScreen = (q: Seen | null): q is Seen => !!q && q[0] > 0 && q[0] < W && q[1] > 0 && q[1] < H;

// not so deep that turning around it would throw you across the map
const inReach = (at: Anchor) => {
  const q = see(spotOf(at));
  return onScreen(q) && q[3] < cam.d * 3;
};

// whether something is in the middle of the screen, or will be in a moment
export const inMiddle = (id: string) => (fly ? cam.at.b === id : apart(eye, place(id) ?? eye) < cam.d * 0.02);

// from far off a fleet at a planet is one mark with it
export const markOf = (id: string) => (close() < 0.5 && fleetBy(id)?.in.world?.id) || id;

// where a ray through a place on the screen meets the level of something in a system
export const levelSpot = (s: Star, base: Vec, x = cx, y = cy): Vec | null => {
  const from = add(eye, V, -cam.d),
    ray = unit(add(add(V, R, (x - cx) / F), U, (cy - y) / F)),
    k = dot(sub(base, from), s.n) / dot(ray, s.n);
  return k > 0 ? add(from, ray, k) : null;
};

const ROOM = 1.6; // how far from its star the view can go in a system, just past the gates
// the stars behind a system are no part of it, and neither is what goes on there
const partOf = (s: Star, id: string) => {
  const p = place(id);
  return !!p && apart(p, s.at) < ROOM;
};
// what the view is about in a system: the selection if it is in reach there, or else what the view goes along with, or the star
export const subject = (s: Star): string => {
  const pick = selected(),
    id = pick && markOf(pick.b!);
  return id && partOf(s, id) && inReach(on(id)) ? id : (along() ?? s.id);
};

// The first of these that is in reach: the selection, what the view goes along with, and the middle of the system, cluster or galaxy you are
// in. That stays where it is when you move, so that turning goes on around what you look at. With none of them in reach it is the middle of
// the screen. In a system that is always on a grid: it is the spot there on the level of what the view is about, or straight above or below
// the middle if the level is too far off there
export const origin = (): Anchor => {
  if (fly) return cam.at;
  const { g, s } = home(),
    pick = selected(),
    b = s ? subject(s) : pick && inReach(pick) ? pick.b : (along() ?? g?.id),
    at = b ? on(b) : { b: null, p: MIDDLE };
  if (inReach(at)) return at;
  if (!s) return loose(eye);
  const base = place(b!)!,
    spot = levelSpot(s, base);
  return loose(spot && apart(spot, eye) < cam.d / 2 ? spot : add(eye, s.n, dot(sub(base, eye), s.n)));
};

// ---------- the horizon
export const LEVELS: Level[] = ['Auto', 'Cluster', 'Free'];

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

// Turning feels like rolling a ball around the origin by the point of it that faces you. This is the way there from the origin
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
  if (fly || cam.centered) return;
  // the origin keeps its place on screen. The horizon can lean with every step, so close in on it
  for (let i = 0; i < 3; i++) {
    eye = add(add(add(p, R, -x), U, -y), V, -z);
    frame();
  }
  cam.at = loose(eye);
};

const within = (s: Star, p: Vec, most = ROOM) => (apart(p, s.at) > most ? add(s.at, unit(sub(p, s.at)), most) : p);
// In a system the view stays at the same height, or the grid would come along, and it can go anywhere in there
const moveTo = (to: Vec) => {
  const { s } = home();
  eye = s ? within(s, to, Math.max(ROOM, apart(eye, s.at))) : to;
  detach();
  redraw();
};
const ahead = () => unit(cross(cam.n, R)); // where you look, but level
// what you drag stays under the pointer. In a system that is a spot on the grid
export const pan = (dx: number, dy: number) => {
  const m = cam.d / F,
    side = add(eye, R, -dx * m),
    down = dot(V, cam.n);
  moveTo(home().s ? add(side, ahead(), ((down > 0 ? -dy : dy) * m) / Math.max(0.35, Math.abs(down))) : add(side, U, dy * m));
};
// and the keys move you: sideways, forward or back, level with the horizon, and up or down
export const go = (right: number, far: number, up: number) => {
  const m = cam.d / F;
  moveTo(add(add(add(eye, R, right * m), ahead(), far * m), cam.n, up * m));
};

// as close as the view gets, and as far. Fleets cannot leave the cluster, so while you choose where they go the view does not either
const CLOSEST = 0.004;
const farthest = () => (choosing() ? Math.max(cam.d, FAR * 1.3) : OUT);
// a star comes no closer than where it is almost half as high as the screen, or it would hide everything
const closest = ({ b }: Anchor) => (b?.[0] === 's' ? (STARS[Number(b.slice(1))].r * F) / (H * 0.2) : CLOSEST);
// how far off a planet or a fleet is seen from when you go to it
export const besideIt = () => (UNIT * F) / 30;

const underneath = (x: number, y: number) => add(add(eye, R, ((x - cx) * cam.d) / F), U, ((cy - y) * cam.d) / F);

// What you zoom in on: what is nearest to the pointer. Up close it is the spot on the level under the pointer, unless you point right at
// something or at the sky. The keys have no pointer, so they zoom on the origin. It never leads out of a system, unless you see that from so
// far off that you can point at another star on purpose
const aimed = (x?: number, y?: number): Anchor => {
  if (x === undefined || y === undefined) return origin();
  const { s } = home(),
    near = (room = Infinity) => {
      const q = under(x, y, room, (b) => !s || cam.d > WHOLE * 1.5 || partOf(s, b));
      return q && on(markOf(q.b));
    };
  if (s && close() > 0.5) {
    const spot = levelSpot(s, place(subject(s))!, x, y),
      hit = near(22);
    if (hit) return hit;
    if (spot && apart(spot, eye) < cam.d) return loose(within(s, spot));
  }
  return near() ?? loose(underneath(x, y));
};

// Going out, the view goes back to all of the system, cluster or galaxy with its middle in the middle, wherever the pointer is. What it goes
// along with moves from where it is on the screen to where it will be then
const goOut = (mid: Anchor, whole: number, d: number) => {
  const [was, next] = [whole / cam.d, whole / d],
    c = spotOf(mid),
    now = sub(eye, c),
    b = along(),
    from = b ? sub(place(b)!, c) : mul(now, 1 / (1 - 1 / was)),
    middle = mul(from, 1 - 1 / next),
    still = add(from, sub(now, from), was / next);
  cam.d = d;
  eye = add(c, mix(middle, still, ((next - 1) / (was - 1)) ** 0.4));
  cam.at = next <= 1 ? mid : b && next > 1.02 ? beside(b, eye) : { b: null, p: eye };
  if (next <= 1) eye = c;
  frame();
};
const wholes = (): [Anchor, number][] => {
  const { g, s } = home();
  return [...(s ? [[on(s.id), WHOLE] as [Anchor, number]] : []), ...(g ? [[on(g.id), FAR] as [Anchor, number]] : []), [{ b: null, p: MIDDLE }, OUT]];
};

export const zoom = (k: number, x?: number, y?: number) => {
  redraw();
  if (fly) {
    fly.l1 = clamp(fly.l1 + Math.log(k), Math.log(CLOSEST), Math.log(farthest()));
    return;
  }
  if (cam.centered) {
    cam.d = clamp(cam.d * k, Math.min(cam.d, closest(cam.at)), farthest());
    return;
  }
  if (k > 1) {
    const [mid, whole] = wholes().find(([, whole]) => cam.d < whole / 1.02) ?? [];
    if (mid && whole) return goOut(mid, whole, Math.min(whole, farthest(), cam.d * k));
  }
  const held = hold(x, y),
    d = clamp(cam.d * k, Math.min(cam.d, closest(held.at)), farthest()),
    q = d / cam.d;
  if (q === 1) return;
  const p = spotOf(held.at),
    s = see(p);
  if (!s) {
    grip = null;
    return;
  }
  // the thing held may be nearer or farther than the focus. The focus settles to its depth as you zoom
  const w = s[3] * q,
    settle = Math.min(q, 1 / q) ** 2,
    // until you are close, it comes to the pointer on the way, so you end up at it
    pull = q < 1 && x !== undefined && y !== undefined && close() < 0.5,
    [tx, ty] = pull ? [x + (s[0] - x) * q, y + (s[1] - y) * q] : s;
  cam.d = w * (cam.d / s[3]) ** settle;
  eye = add(p, sub(eye, p), q);
  frame();
  eye = add(add(add(p, V, cam.d - w), R, ((cx - tx) * w) / F), U, ((ty - cy) * w) / F);
  // the view goes along with whatever moves from then on
  cam.at = held.at;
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
