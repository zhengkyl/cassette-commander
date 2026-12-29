// ---------- courses. The engines push evenly harder or softer from one end to the other, and what is in the middle bends the way.
// A course begins at the speed the fleet has, and ends at the speed of what it is going to
import { add, apart, cross, len, mul, square, sub, unit, type Vec } from '../maths.ts';
import { rate } from './galaxy.ts';
import {
  bodyAt,
  type Course,
  EDGE,
  type Fleet,
  gap,
  isField,
  isSystem,
  isWorld,
  middle,
  type Moon,
  type Plan,
  type Ring,
  ringFor,
  type Space,
  type Target,
  type World,
} from './space.ts';

export const LONGEST = 190; // ticks in the longest course

// what has to be flown round
const inTheWay = (z: Space): (World | Moon)[] => (isSystem(z) ? [...z.worlds, ...z.clashes] : isField(z) ? z.moons : []);

// where something will be at every tick from now, if nobody touches it
export const track = (z: Space, o: Target | Moon, n: number, deep = 0): Vec[] => {
  const every = (at: (i: number) => Vec) => Array.from({ length: n + 1 }, (_, i) => at(i));
  if (o.kind === 'planet' || o.kind === 'clash' || o.kind === 'moon') return every((i) => bodyAt(o, z.t + i * z.tick));
  if (o.kind === 'link') return every((i) => middle(o, z.t + i * z.tick));
  if (o.kind !== 'fleet') return every(() => o.pos);
  // round a ring, from where it is on it after `from` ticks
  const round = (ring: Ring, rel: Vec, from = 0) => {
    const u = square(ring.n, rel),
      side = cross(ring.n, u);
    return (i: number) => {
      const a = rate(z.pull, ring.R) * (i - from) * z.tick;
      return add(mul(u, Math.cos(a) * ring.R), side, Math.sin(a) * ring.R);
    };
  };
  if (o.ring) return every(round(o.ring, o.pos));
  if (deep > 6) return every(() => o.pos);
  if (o.with) {
    const { to, d } = o.with;
    return track(z, to, n, deep + 1).map((p) => add(p, d, gap(to)));
  }
  const plan = o.plan!,
    now = (z.t - plan.since) / z.tick,
    last = plan.path.length - 1,
    left = last - now;
  if (!plan.alone && (plan.to.kind === 'fleet' || isWorld(plan.to) || plan.to.kind === 'core')) {
    const then = track(z, plan.to, n, deep + 1);
    return every((i) => (i <= left ? onCourse(plan, now + i).p : add(then[i], plan.dir, gap(plan.to))));
  }
  const then = round(ringFor(z, plan.path[last], plan.vel[last]), plan.path[last], left);
  return every((i) => (i <= left ? onCourse(plan, now + i).p : then(i)));
};

// where the bodies that pull will be at every tick from now
let sky: { t: number; of: Space | null; at: number[][] } = { t: -1, of: null, at: [] };
const chart = (z: Space) => {
  if (sky.t === z.t && sky.of === z) return sky.at;
  const pulling = inTheWay(z).filter((p) => p.pull);
  sky = {
    t: z.t,
    of: z,
    at: Array.from({ length: LONGEST + 3 }, (_, i) => pulling.flatMap((p) => [...bodyAt(p, z.t + i * z.tick), p.pull])),
  };
  return sky.at;
};

interface End {
  p: Vec;
  v: Vec | null; // caught at any speed
}
const THREE = [0, 1, 2];
// a course of n ticks between two places and speeds. `bow` swings it out sideways, to get round something. It starts from a way with
// no gravity, and feels its way to one that has it
const solve = (z: Space, from: { p: Vec; v: Vec }, to: End, n: number, bow: Vec) => {
  const at = chart(z),
    { tick, pull } = z,
    near = z.inner * 0.05, // close enough to call it done
    T = n * tick,
    [path, vel, g] = THREE.map(() => THREE.map(() => new Float64Array(n + 1))),
    wide = Float64Array.from({ length: n + 1 }, (_, i) => Math.sin((i / n) * Math.PI) ** 2);
  for (let round = 0; round < 40; round++) {
    let most = 0;
    const a: number[] = [],
      b: number[] = [];
    for (let k = 0; k < 3; k++) {
      // how far gravity alone would carry it, and what the engines have to make up
      let V = 0,
        X = 0;
      for (let i = 1; i <= n; i++) {
        X += (V + (g[k][i - 1] * tick) / 4) * tick;
        V += ((g[k][i - 1] + g[k][i]) * tick) / 2;
      }
      const D = to.p[k] - from.p[k] - from.v[k] * T - X,
        E = to.v ? to.v[k] - from.v[k] - V : 0;
      // with no speed asked for at the end, the engines ease off to nothing
      b[k] = to.v ? (12 * ((E * T) / 2 - D)) / T ** 3 : (-3 * D) / T ** 3;
      a[k] = to.v ? E / T - (b[k] * T) / 2 : -b[k] * T;
      V = X = 0;
      for (let i = 0; i <= n; i++) {
        if (i) {
          X += (V + (g[k][i - 1] * tick) / 4) * tick;
          V += ((g[k][i - 1] + g[k][i]) * tick) / 2;
        }
        const t = i * tick,
          s = i / n,
          x = from.p[k] + from.v[k] * t + X + (a[k] * t * t) / 2 + (b[k] * t ** 3) / 6 + bow[k] * wide[i];
        most = Math.max(most, Math.abs(x - path[k][i]));
        path[k][i] = round > 1 ? path[k][i] + (x - path[k][i]) * 0.7 : x;
        vel[k][i] = from.v[k] + V + a[k] * t + (b[k] * t * t) / 2 + (bow[k] * Math.PI * Math.sin(2 * Math.PI * s)) / T;
      }
    }
    if (round && most < Math.max(0.03, near * 0.2)) {
      let peak = 0;
      for (let i = 0; i <= n; i++) {
        const turn = 2 * (Math.PI / T) ** 2 * Math.cos((2 * Math.PI * i) / n),
          [x, y, w] = THREE.map((k) => a[k] + b[k] * i * tick + bow[k] * turn);
        peak = Math.max(peak, Math.hypot(x, y, w));
      }
      const points = (l: Float64Array[]) => Array.from({ length: n + 1 }, (_, i): Vec => [l[0][i], l[1][i], l[2][i]]);
      return { path: points(path), vel: points(vel), peak };
    }
    if (most > z.outer * 3 && round > 3) return null;
    for (let i = 0; i <= n; i++) {
      const x = path[0][i],
        y = path[1][i],
        w = path[2][i],
        r = -pull / (x * x + y * y + w * w + 1) ** 1.5,
        now = at[i];
      let ax = x * r,
        ay = y * r,
        az = w * r;
      for (let k = 0; k < now.length; k += 4) {
        const dx = now[k] - x,
          dy = now[k + 1] - y,
          dz = now[k + 2] - w,
          q = now[k + 3] / (dx * dx + dy * dy + dz * dz + 0.5) ** 1.5;
        ax += dx * q;
        ay += dy * q;
        az += dz * q;
      }
      g[0][i] = ax;
      g[1][i] = ay;
      g[2][i] = az;
    }
  }
  return null;
};

const SWOOP = 18; // how fast fleets come in to a fight
// where a course should end, and how fast, if it takes n ticks. `way` is the direction it comes from
const meet = (f: Fleet, to: Target, dir: Vec, way: Vec, there: Vec[], n: number): End => {
  const z = f.in,
    along = () => mul(sub(there[n + 1], there[n]), 1 / z.tick);
  // it flies through a gate
  if (to.kind === 'gate') return { p: to.pos, v: to.out };
  // where it waits for a fleet or is to stand still it stops, and on a link it goes along with that
  if (to.kind === 'link' || (to.kind === 'place' && (to.wait || to.stop))) return { p: add(there[n], dir, gap(to)), v: along() };
  if (to.kind === 'place') {
    const p = add(to.pos, dir),
      u = unit(p);
    return { p, v: mul(square(u, way), rate(z.pull, len(p)) * len(p)) };
  }
  const v = along();
  // it falls in with one of its own, and across a system it comes in fast
  if (isSystem(z) && !(to.kind === 'fleet' && to.side === f.side))
    return isWorld(to) ? { p: add(there[n], dir, EDGE - 3), v: add(v, dir, -SWOOP) } : { p: add(there[n], dir, gap(to)), v: null };
  return { p: add(there[n], dir, gap(to)), v };
};
// clear of the middle, and of every body but the one it leaves and the one it, or what it is after, is going to
const clear = (z: Space, path: Vec[], to: Target) => {
  const then = to.kind === 'fleet' ? to.plan?.to : null,
    list = inTheWay(z).filter((q) => q !== to && q !== then && apart(path[0], bodyAt(q, z.t)) > z.room * 2.5);
  return path.every((p, i) => {
    const r = len(p);
    return r > z.inner && r < z.outer && list.every((q) => apart(p, bodyAt(q, z.t + i * z.tick)) > z.room);
  });
};
// the quickest course to one side of something that the engines can manage. `was` is the course shown a moment ago, which is kept for as
// long as it still works, so that a course never swaps for another by itself
export const course = (f: Fleet, to: Target, dir: Vec, { was, least = 0 }: { was?: Course | null; least?: number } = {}): Course | null => {
  const z = f.in,
    there = track(z, to, LONGEST + 1),
    way = unit(sub(to.pos, f.pos)),
    attempt = (n: number, bow: Vec): Course | null => {
      const c = solve(z, { p: f.pos, v: f.v }, meet(f, to, dir, way, there, n), n, bow);
      return c && clear(z, c.path, to) ? { ...c, n, T: n * z.tick, tick: z.tick, bow, to, dir, way } : null;
    };
  // one much like it
  if (was)
    for (const by of [0, 5, -5, 10, -10, 15]) {
      if (was.n + by < Math.max(20, least) || was.n + by > LONGEST) continue;
      const c = attempt(was.n + by, was.bow);
      if (c && c.peak < z.thrust * 1.25) return c;
    }
  const up = square(way, [0, 0, 1]),
    side = cross(way, up),
    bows = [1.2, 2.2].flatMap((k) =>
      Array.from({ length: 8 }, (_, i) =>
        mul(add(mul(up, Math.cos((i * Math.PI) / 4)), side, Math.sin((i * Math.PI) / 4)), k * Math.max(z.inner, z.room)),
      ),
    );
  // if there is no way within what the engines like, they push harder
  for (const most of [z.thrust, z.thrust * 2.2]) {
    let blocked = 0;
    for (let n = Math.max(20, least); n <= LONGEST; n += 5) {
      const T = n * z.tick;
      // too far to go in that time, before trying to find how
      if ((4 * apart(there[n], add(f.pos, f.v, T / 2))) / T ** 2 > most * 2.7) continue;
      const straight = attempt(n, [0, 0, 0]);
      if (straight && straight.peak <= most) return straight;
      // swinging wide costs more push than going straight, so it is only worth trying when straight is blocked
      if (straight || n < 50 || n % 10 || blocked++ > 5) continue;
      const best = bows
        .map((b) => attempt(n, b))
        .filter((c) => !!c && c.peak <= most)
        .sort((a, b) => a!.peak - b!.peak)[0];
      if (best) return best;
    }
  }
  return null;
};
// courses for several fleets at once, that get there at the same moment if they can
export const courses = (list: Fleet[], to: Target, dirs: Vec[], was: (Course | null | undefined)[] = []) => {
  const all = list.map((f, i) => (f.with?.to === to ? null : course(f, to, dirs[i], { was: was[i] }))),
    last = Math.max(...all.map((c) => c?.n ?? 0));
  return all.map((c, i) => (c && c.n < last ? (course(list[i], to, dirs[i], { was: was[i], least: last }) ?? c) : c));
};
// a place on a course, between two of its points
export const onCourse = ({ path, vel, tick }: Course, at: number): { p: Vec; v: Vec } => {
  const i = Math.max(0, Math.min(path.length - 2, Math.floor(at))),
    s = Math.max(0, Math.min(1, at - i)),
    [p, q, v, w] = [path[i], path[i + 1], vel[i], vel[i + 1]];
  return {
    p: add(add(add(mul(p, 1 - s * s * (3 - 2 * s)), q, s * s * (3 - 2 * s)), v, tick * s * (1 - s) ** 2), w, -tick * s * s * (1 - s)),
    v: add(mul(v, 1 - s), w, s),
  };
};
export const setOff = (f: Fleet, c: Course) => {
  const plan: Plan = { ...c, since: f.in.t, aside: [0, 0, 0], pace: [0, 0, 0] };
  Object.assign(f, { with: null, ring: null, plan });
};
// ticks until a fleet gets where it is going, and when that is
export const ticksLeft = (f: Fleet) => f.plan!.path.length - 1 - (f.in.t - f.plan!.since) / f.in.tick;
export const arrival = (f: Fleet) => f.plan!.since + (f.plan!.path.length - 1) * f.in.tick;

// bends what is left of a course to end where its target will be by then
export const amend = (f: Fleet) => {
  const z = f.in,
    { to, dir, way, path, vel, since } = f.plan!,
    n = path.length - 1,
    now = (z.t - since) / z.tick,
    from = Math.ceil(now),
    left = n - from;
  if (left < 5) return;
  // what it is going to counts its ticks from now, which falls between two points of this course
  const ticks = Math.floor(n - now),
    part = n - now - ticks,
    [a, b, c] = track(z, to, ticks + 2).slice(ticks),
    end = meet(f, to, dir, way, [add(mul(a, 1 - part), b, part), add(mul(b, 1 - part), c, part)], 0),
    p = sub(end.p, path[n]),
    v: Vec = end.v ? sub(end.v, vel[n]) : [0, 0, 0],
    T = left * z.tick;
  if (left > 12 && (6 * len(p)) / T ** 2 > z.thrust * 1.5) {
    // too far to bend, so it needs a new one
    const next = course(f, to, dir);
    if (next) setOff(f, next);
    return;
  }
  for (let i = from; i <= n; i++) {
    const s = (i - from) / left;
    path[i] = add(add(path[i], p, s * s * (3 - 2 * s)), v, T * s * s * (s - 1));
    vel[i] = add(add(vel[i], p, (6 * s * (1 - s)) / T), v, s * (3 * s - 2));
  }
};
