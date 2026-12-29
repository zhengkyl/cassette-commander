import { add, apart, clamp, cross, dot, len, mix, mul, ramp, spin, sub, unit, type Vec, Z } from '../maths.ts';
import { still } from '../page.ts';
import { choosing } from '../ui/orders.ts';
import { bodies as marked, under } from './marks.ts';
import { cx, cy, F, H, redraw, W } from './stage.ts';
import { nearest, type Star, STARS, UNIT } from '../war/galaxy.ts';
import { MIDDLE, nearestSector, type Sector } from '../war/milkyway.ts';
import { bodies, type World } from '../war/space.ts';
import { fleetBy, G, place, systemAt } from '../war/war.ts';

export const FAR = 62, // where the whole cluster shows, a whole system, and the whole galaxy
  WHOLE = 3.4,
  OUT = 36000;

// a place the view can hold on to: beside something with an id, or a spot in space. With `fix` the view follows it
export interface Anchor {
  b: string | null;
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

// ---------- following
export const onBody = (b: string): Anchor => ({ b, p: [0, 0, 0], fix: true });
const beside = (b: string, p: Vec): Anchor => ({ b, p: sub(p, place(b)!) });

// a loose spot. Right beside a planet it is carried along, so the planet does not slide out of view, and so it is by whatever the view went
// along with already
export const loose = (p: Vec): Anchor => {
  const near = home().p,
    { b } = cam.at;
  if (near) return beside(near.id, p);
  return home().s && b && moves(b) && place(b) ? beside(b, p) : { b: null, p };
};
// whether something in a system moves, or at least is not its middle
const moves = (id: string) => 'pfcj'.includes(id[0]);
export const gone = (at: Anchor) => !!at.b && !place(at.b);
let last: Vec = [0, 0, 0]; // where the view was, for when what it follows is gone
export const spotOf = (at: Anchor): Vec => (last = at.b ? add(place(at.b) ?? sub(last, at.p), at.p) : at.p);
export const detach = () => {
  cam.at = loose(eye);
  fly = null;
};

// ---------- the origin: what the view turns around
// what is selected. With several fleets selected, the last one clicked
export const selected = (): Anchor | null => {
  const last = G.sel.at(-1);
  return last !== undefined && place('f' + last) ? onBody('f' + last) : G.look && place(G.look) ? onBody(G.look) : null;
};

export const onScreen = (q: Seen | null): q is Seen => !!q && q[0] > 0 && q[0] < W && q[1] > 0 && q[1] < H;

// not so deep that turning around it would throw you across the map
const inReach = (at: Anchor) => {
  const q = see(spotOf(at));
  return onScreen(q) && q[3] < cam.d * 3;
};

// a fleet at a planet stands for the planet
export const host = (id: string) => {
  const f = fleetBy(id);
  return f?.in.world ? f.in.world.id : id;
};
// what the view goes along with in a system, if that is not its star
export const along = () => (cam.at.b && moves(cam.at.b) && place(cam.at.b) ? cam.at.b : null);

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
// what the view is about in a system: the selection if it is in reach there, or else what the view goes along with, or the star. From far
// off a fleet at a planet is one mark with it
export const subject = (s: Star): string => {
  const pick = selected(),
    id = pick?.b && (close() > 0.5 ? pick.b : host(pick.b));
  return id && partOf(s, id) && inReach(onBody(id)) ? id : (along() ?? s.id);
};

// In a system the view turns round what it is about, for as long as you can see it. A star that is not selected has to be about in the middle.
// Otherwise it is the place in the middle of the screen on that thing's level, or straight above or below the middle if the level is
// too far off there. The grid is round it too
const pivot = (s: Star): Anchor => {
  const b = subject(s),
    base = place(b)!,
    q = see(base);
  if (b !== s.id || G.look === b ? onScreen(q) : q && Math.hypot(q[0] - cx, q[1] - cy) < H / 4) return { b, p: [0, 0, 0] };
  const spot = levelSpot(s, base);
  return loose(spot && apart(spot, eye) < cam.d / 2 ? spot : add(eye, s.n, dot(sub(base, eye), s.n)));
};

// Elsewhere it is what you follow, or else the first of these that is in reach: the selection, the middle of the cluster or galaxy you are in,
// and the middle of the screen
export const origin = (): Anchor => {
  if (cam.at.fix || fly) return cam.at;
  const { g, s } = home();
  if (s) return pivot(s);
  return [selected(), g ? onBody(g.id) : { b: null, p: MIDDLE }].find((at) => at && inReach(at)) || loose(eye);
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
  if (cam.at.fix || fly) return;
  // the origin keeps its place on screen. The horizon can lean with every step, so close in on it
  for (let i = 0; i < 3; i++) {
    eye = add(add(add(p, R, -x), U, -y), V, -z);
    frame();
  }
  cam.at = loose(eye);
};

const within = (s: Star, p: Vec, most = ROOM) => (apart(p, s.at) > most ? add(s.at, unit(sub(p, s.at)), most) : p);
// In a system the view stays at the same height, or the grid would come along, and it can go anywhere in there
export const pan = (dx: number, dy: number) => {
  const m = cam.d / F,
    { s } = home();
  if (s) {
    const down = dot(V, cam.n),
      away = unit(cross(cam.n, R)),
      to = add(add(eye, R, -dx * m), away, ((down > 0 ? -dy : dy) * m) / Math.max(0.35, Math.abs(down))),
      most = Math.max(ROOM, apart(eye, s.at));
    eye = within(s, to, most);
  } else eye = add(add(eye, R, -dx * m), U, dy * m);
  detach();
  redraw();
};

// as close as the view gets, and as far. Fleets cannot leave the cluster, so while you choose where they go the view does not either
const CLOSEST = 0.004;
const farthest = () => (choosing() ? Math.max(cam.d, FAR * 1.3) : OUT * 1.1);
// how far off a planet or a fleet is seen from when you go to it
export const besideIt = () => (UNIT * F) / 30;

// the thing in a system nearest to a place on the screen
const around = (s: Star, x: number, y: number, most = Infinity) => {
  const far = (q: { x: number; y: number }) => Math.hypot(q.x - x, q.y - y),
    [best] = marked.filter((q) => far(q) < most && partOf(s, q.b)).sort((a, b) => far(a) - far(b));
  return best?.b;
};
const underneath = (x: number, y: number) => add(add(eye, R, ((x - cx) * cam.d) / F), U, ((cy - y) * cam.d) / F);

// What keeps its place on screen as you zoom: what you follow, or else what is under the pointer, the selection if it is in
// reach, and the spot the pointer is on, as deep as the view. The keys have no pointer, so they zoom on the origin.
// Coming closer in a system it is what is under the pointer or nearest to it, and up close the spot on the level there, or on the sky
// the nearest thing. It never leads out of the system, unless you see it from so far off that you can point at another star on purpose
const aimed = (x?: number, y?: number): Anchor => {
  if (x === undefined || y === undefined) return origin();
  const { s } = home(),
    any = under(x, y, 22),
    h = !any || !s || cam.d > WHOLE * 1.5 || partOf(s, any.b) ? any : null;
  if (s) {
    const near = close() > 0.5 ? null : around(s, x, y, H / 4), // from well around it, since there is only empty space between things
      id = h ? (close() > 0.5 ? h.b : host(h.b)) : near;
    if (id && id === cam.at.b && cam.at.fix) return cam.at;
    if (id) return { b: id, p: [0, 0, 0] };
    const spot = levelSpot(s, place(subject(s))!, x, y);
    if (spot && apart(spot, eye) < cam.d) return loose(within(s, spot));
    const seen = around(s, x, y); // the pointer is on the sky, where there is nothing to come closer to
    return seen ? { b: seen, p: [0, 0, 0] } : loose(within(s, underneath(x, y)));
  }
  if (cam.at.fix) return cam.at;
  if (h) return onBody(h.b);
  const pick = selected();
  return pick && inReach(pick) ? pick : loose(underneath(x, y));
};

// Going out in a system, the view goes back to all of it with the star in the middle, wherever the pointer is. What it goes along with moves
// from where it is on the screen to where it will be then
const goOut = (s: Star, d: number) => {
  const [was, next] = [WHOLE / cam.d, WHOLE / d],
    now = sub(eye, s.at),
    b = along(),
    from = b ? sub(place(b)!, s.at) : mul(now, 1 / (1 - 1 / was)),
    middle = mul(from, 1 - 1 / next),
    still = add(from, sub(now, from), was / next);
  cam.d = d;
  eye = add(s.at, mix(middle, still, ((next - 1) / (was - 1)) ** 0.4));
  cam.at = b && next > 1.02 ? { b, p: sub(eye, place(b)!) } : next > 1 ? { b: null, p: eye } : { b: s.id, p: [0, 0, 0] };
  if (next <= 1) eye = s.at;
  frame();
};

export const zoom = (k: number, x?: number, y?: number) => {
  redraw();
  if (fly) {
    fly.l1 = clamp(fly.l1 + Math.log(k), Math.log(CLOSEST), Math.log(farthest()));
    return;
  }
  const { s: star } = home();
  if (star && k > 1 && cam.d < WHOLE / 1.02) return goOut(star, Math.min(WHOLE, cam.d * k));
  const held = hold(x, y),
    d = clamp(cam.d * k, Math.min(cam.d, CLOSEST), farthest()),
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
  // coming closer in a system, the view goes along with that from then on
  const { b } = held.at;
  cam.at = star && b && moves(b) ? { b, p: sub(eye, place(b)!) } : loose(eye);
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
