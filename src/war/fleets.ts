// ---------- fleets: how they fly, and the shapes they fly in. Their speed never jumps, whatever they do next
import { add, angle, apart, cross, dot, len, mul, square, sub, TAU, towards, unit, type Vec } from '../maths.ts';
import { amend, course, courses, onCourse, setOff } from './courses.ts';
import { type Side } from './galaxy.ts';
import { type Core, type Course, type Fleet, foesIn, gap, isField, isSystem, onRing, ringFor, type Shape, type Ship, type Space, type Target } from './space.ts';
import { follow, landfall } from './systems.ts';

export const SMALL = { hp: 10, dmg: 1, range: 4 },
  FLAG = { hp: 70, dmg: 3, range: 4.2 },
  // the defences a planet can have. `belt` is how far from its middle its guns reach, as an angle, so that its poles are open
  GUNS = [
    { hp: 100, dmg: 1.2, belt: 0.35 },
    { hp: 200, dmg: 2.2, belt: 0.6 },
    { hp: 350, dmg: 3.6, belt: 0.9 },
  ];

export const recruit = (name: string, cd: number, off: Vec = [0, 0, 0]): Ship => ({
  name,
  hp: SMALL.hp,
  max: SMALL.hp,
  cd,
  off,
  pos: [0, 0, 0],
  lead: false,
});
export const raise = (id: number, side: Side, name: string, ships: string[], z: Space): Fleet => ({
  kind: 'fleet',
  id,
  side,
  name,
  in: z,
  ships: ships.map((s, i) => ({ ...recruit(s, Math.random()), ...(i ? {} : { hp: FLAG.hp, max: FLAG.hp, lead: true }) })),
  shape: 'sphere',
  pos: [0, 0, 0],
  v: [0, 0, 0],
  axis: [1, 0, 0],
  u: [0, 0, 1],
  lift: 0,
  plan: null,
  with: null,
  ring: null,
  foe: null,
  stay: false,
  placed: false,
  post: null,
  next: null,
  clash: null,
  team: null,
  trip: null,
});

// ---------- orders
const friendly = (f: Fleet, to: Target) => to.kind === 'core' && to.own === f.side;
const gone = (z: Space, to: Target) => to.kind === 'fleet' && !z.fleets.includes(to);
export const circleRound = (f: Fleet) => {
  f.plan = f.with = null;
  f.ring = ringFor(f.in, f.pos, f.v);
};
export const hold = (f: Fleet, to: Target, want: Vec) => Object.assign(f, { with: { to, d: unit(sub(f.pos, to.pos)), want }, ring: null, plan: null });
// two fleets cannot both steer by each other. Whoever is already on the way here flies on to where it was going
const untie = (f: Fleet, to: Target) => {
  let g: Target | null = to;
  for (let i = 0; g?.kind === 'fleet' && i < 9; i++) {
    const next: Target | null = g.with?.to ?? (g.plan?.alone ? null : (g.plan?.to ?? null));
    if (next === f) {
      if (g.with) circleRound(g);
      else g.plan!.alone = true;
      return;
    }
    g = next;
  }
};
// go to one side of a fleet or a planet, or to a place
export const order = (f: Fleet, to: Target, dir: Vec, planned?: Course | null): boolean => {
  // round a planet of its own it just circles
  if (friendly(f, to)) [to, dir] = [{ kind: 'place', pos: mul(dir, 6), v: [0, 0, 0] }, [0, 0, 0]];
  if (f.with?.to === to) f.with.want = dir;
  // it holds on to this fleet already, so they go round each other
  else if (to.kind === 'fleet' && to.with?.to === f) to.with.want = mul(dir, -1);
  else if ((to.kind === 'fleet' || to.kind === 'core') && !isSystem(f.in) && apart(to.pos, f.pos) < gap(to) + 1.2) {
    untie(f, to);
    hold(f, to, dir);
  } else {
    const c = planned ?? course(f, to, dir);
    if (!c) return false;
    untie(f, to);
    setOff(f, c);
  }
  return true;
};
export const orderAll = (list: Fleet[], to: Target, dirs: Vec[]) => {
  const all = courses(list, to, dirs);
  list.forEach((f, i) => order(f, to, dirs[i], all[i]));
};
const arrive = (f: Fleet) => {
  const { to, dir } = f.plan!;
  if (isSystem(f.in)) return landfall(f, to, dir);
  const holds = (to.kind === 'core' || to.kind === 'fleet') && !friendly(f, to) && apart(f.pos, to.pos) <= gap(to) + 2;
  if (!holds || (to.kind === 'fleet' && to.with?.to === f)) return circleRound(f);
  untie(f, to);
  hold(f, to, dir);
};

export const move = (f: Fleet, dt: number) => {
  const z = f.in,
    across = isSystem(z);
  if (f.with && (gone(z, f.with.to) || friendly(f, f.with.to))) circleRound(f);
  if (f.plan && gone(z, f.plan.to)) across ? follow(f) : circleRound(f);
  // fleets and moons it has no business with keep it off
  let push: Vec = [0, 0, 0];
  const off = (pos: Vec, room: number) => {
    const d = sub(f.pos, pos),
      l = len(d);
    if (l < room && l > 0.01) push = add(push, d, Math.min(5, 6 * (room - l)) / l);
  };
  const mine = [f.with?.to, f.plan?.to];
  for (const g of z.fleets) if (g !== f && !mine.includes(g) && g.with?.to !== f && g.plan?.to !== f) off(g.pos, across ? 5 : 2.6);
  if (isField(z)) for (const m of z.moons) off(m.pos, 2);
  if (f.plan) {
    // on a course it is only nudged aside a little, and drifts back
    const { plan } = f,
      at = (z.t - plan.since) / z.tick,
      { p, v } = onCourse(plan, at);
    plan.pace = add(plan.pace, add(add(push, plan.aside, -3), plan.pace, -3.5), dt);
    plan.aside = add(plan.aside, plan.pace, dt);
    f.pos = add(p, plan.aside);
    f.v = add(v, plan.pace);
    if (at >= plan.path.length - 1) arrive(f);
    else if (!plan.alone && (plan.checked ?? plan.since) < z.t - 0.2) {
      plan.checked = z.t;
      amend(f);
    }
    return;
  }
  // everything else is a pull towards where it should be, that dies away as it gets there
  let goal: Vec, speed: Vec;
  if (f.with) {
    const { to, d, want } = f.with,
      next = unit(towards(d, want, 0.7 * dt));
    goal = add(to.pos, next, gap(to));
    speed = add(to.kind === 'gate' ? [0, 0, 0] : to.v, sub(next, d), gap(to) / dt);
    f.with.d = next;
  } else {
    const ring = f.ring!,
      { u, w, p, v } = onRing(z, ring, f.pos);
    [goal, speed] = [p, v];
    push = add(push, u, -w * w * ring.R);
  }
  push = add(add(push, sub(goal, f.pos), 5), sub(speed, f.v), 4.5);
  f.v = add(f.v, push, dt * Math.min(1, 6 / Math.max(len(push), 1e-6)));
  f.pos = add(f.pos, f.v, dt);
};

// ---------- shapes. Each says where its ships fly round an axis, as [ahead, aside, round], and how it does in each direction: `hit` is
// what it deals that way and `take` what it suffers from there, by the angle from the axis
const GOLD = 2.39996;
const places = (n: number, at: (k: number) => [number, number]) =>
  Array.from({ length: n }, (_, k): Vec => {
    const [ahead, aside] = at(k);
    return [ahead, aside, k * GOLD];
  });
export const SHAPES: Record<
  Shape,
  {
    at: (n: number) => Vec[];
    back: number; // where the lead is
    hit: (a: number) => number;
    take: (a: number) => number;
    weak: number[]; // the ends that are weak
    soft: number; // and how wide that is, from the middle of it
  }
> = {
  sphere: {
    at: (n) =>
      places(n, (k) => {
        const h = 1 - (2 * (k + 0.5)) / n,
          r = 0.45 + 0.24 * Math.sqrt(n);
        return [h * r, Math.sqrt(1 - h * h) * r];
      }),
    back: 0,
    hit: () => 1,
    take: () => 0.64,
    weak: [],
    soft: 0,
  },
  cone: {
    at: (n) =>
      places(n, (k) => {
        const s = Math.sqrt((k + 0.7) / n);
        return [1.5 - s * 2.6, s * 1.25];
      }),
    back: -0.8,
    hit: (a) => (a < 0.9 ? 1.35 : a < 1.9 ? 0.9 : 0.5),
    take: (a) => (a < 0.9 ? 0.8 : a < 1.9 ? 1.1 : 2.2),
    weak: [-1],
    soft: 1.24,
  },
  cylinder: {
    at: (n) => places(n, (k) => [-1.6 + (3.2 * (k + 0.5)) / n, 0.8]),
    back: 0,
    hit: (a) => (Math.abs(a - TAU / 4) < 0.75 ? 1.18 : 0.5),
    take: (a) => (Math.abs(a - TAU / 4) < 0.75 ? 0.81 : 2.2),
    weak: [1, -1],
    soft: 0.82,
  },
};
// worked out once for each shape and number of ships, since every fleet needs them at every moment
const known = new Map<string, Vec[]>();
const spotsOf = (shape: Shape, n: number) => {
  const key = shape + n,
    { back, at } = SHAPES[shape];
  let spots = known.get(key);
  if (!spots) known.set(key, (spots = [[back, 0, 0], ...at(n - 1)]));
  return spots;
};
// it keeps facing the same enemy until another is clearly nearer
const nearestFoe = (f: Fleet): Fleet | null => {
  const far = (g: Fleet) => apart(g.pos, f.pos) - (g === f.foe ? 1.5 : 0);
  return foesIn(f.in, f.side).reduce<Fleet | null>((a, b) => (a && far(a) <= far(b) ? a : b), null);
};
// flies its ships into their places, and turns the shape to face the nearest enemy, but slowly
export const settleShips = (f: Fleet, dt: number) => {
  const foe = (f.foe = nearestFoe(f)),
    slow = Math.min(dt, 1);
  if (foe && apart(foe.pos, f.pos) < 11) {
    const d = unit(sub(foe.pos, f.pos));
    f.axis = unit(towards(f.axis, f.shape === 'cylinder' ? square(d, f.axis) : d, 0.4 * slow));
  } else if (len(f.v) > 0.3) f.axis = unit(towards(f.axis, unit(f.v), 0.8 * slow));
  f.u = square(f.axis, f.u);
  const w = cross(f.axis, f.u),
    spots = spotsOf(f.shape, f.ships.length);
  // This goes on for every ship at every moment, so it is written out. No vectors are made but the two that stay
  const [ax, ay, az] = f.axis,
    [ux, uy, uz] = f.u,
    [wx, wy, wz] = w,
    [px, py, pz] = f.pos;
  f.ships.forEach((s, k) => {
    const [x, r, a] = spots[k],
      turn = a + f.in.t * 0.3,
      [c, d] = [Math.cos(turn) * r, Math.sin(turn) * r],
      [ox, oy, oz] = s.off,
      dx = ax * x + ux * c + wx * d - ox,
      dy = ay * x + uy * c + wy * d - oy,
      dz = az * x + uz * c + wz * d - oz,
      l = Math.sqrt(dx * dx + dy * dy + dz * dz),
      part = l > 1e-6 ? Math.min(1, dt * 3, (5 * dt) / l) : 1,
      [x1, y1, z1] = [ox + dx * part, oy + dy * part, oz + dz * part];
    s.off = [x1, y1, z1];
    s.pos = [px + x1, py + y1, pz + z1];
  });
};

// the sides worth attacking from: where a shape is weak, or over a planet's poles
export const weakSides = (o: Fleet | Core): Vec[] =>
  o.kind === 'core' ? (o.own ? [o.axis, mul(o.axis, -1)] : []) : SHAPES[o.shape].weak.map((k) => mul(o.axis, k));
export const firstWeak = (o: Fleet | Core): Vec | undefined => weakSides(o)[0];
export const sideFor = (f: Fleet, to: Fleet | Core) => {
  const here = unit(sub(f.pos, to.pos));
  return weakSides(to).sort((a, b) => angle(a, here) - angle(b, here))[0] ?? here;
};
// how far out over a pole a direction is
export const overPole = (dir: Vec, axis: Vec) => Math.abs(Math.asin(Math.max(-1, Math.min(1, dot(dir, axis)))));
