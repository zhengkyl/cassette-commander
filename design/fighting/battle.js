// ---------- fleets moving and fighting in one space, in every direction. No page needed, so it can be run by itself.
// A space is a whole system, with a star in the middle, or the battlefield round one planet, or a fight in the open
// with nothing in the middle. They all work the same way at their own scale. A fleet is always doing one of three
// things: circling, flying a course, or holding beside something. Its speed never jumps, whatever it does next
const SMALL = { hp: 10, dmg: 1, range: 4 },
  FLAG = { hp: 70, dmg: 3, range: 4.2 },
  GUNS = [
    { name: 'low', hp: 100, dmg: 1.2, belt: 0.35 },
    { name: 'medium', hp: 200, dmg: 2.2, belt: 0.6 },
    { name: 'high', hp: 350, dmg: 3.6, belt: 0.9 },
  ],
  GLOBE = 2, // how big a planet is
  REACH_GUNS = 5.4, // how far it shoots from its middle
  gap = (to) => (to.core ? 4 : 2.7), // how far off a fleet stays from what it attacks
  EDGE = 14, // of a battlefield
  LONGEST = 160; // ticks in the longest course

let B; // the space being worked on

const space = (more) => ({ t: 0, pos: [0, 0, 0], v: [0, 0, 0], core: null, bodies: [], fleets: [], shots: [], bursts: [], ...more }),
  // `inner` and `outer` are as near the middle and as far from it as a course may go, `lane` is where fleets circle, `thrust`
  // is the hardest a fleet can push, `tick` is between points on a course, and `room` is how far courses stay from bodies
  battlefield = (more) => space({ pull: 14, inner: 3, outer: 19, lane: [5, 12], thrust: 1.2, tick: 0.1, room: 1.3, plotted: { us: 0, them: 0 }, ...more });
const tilted = (a, by) => [Math.sin(by) * Math.cos(a), Math.sin(by) * Math.sin(a), Math.cos(by)],
  flat = (a) => [Math.cos(a), Math.sin(a), 0],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  apart = (a, b) => len(sub(a, b)),
  between = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b)))), // the angle, for two directions
  // a direction square to another, as near as it can be to a third
  square = (n, like) => {
    const q = sub(like, mul(n, dot(n, like)));
    return len(q) > 1e-3 ? unit(q) : unit(cross(n, Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
  },
  // one direction turned towards another, by no more than an angle
  towards = (from, to, by) => {
    const a = between(from, to);
    if (a <= by) return to;
    return add(mul(from, Math.cos(by)), square(from, to), Math.sin(by));
  },
  fleetsOf = (side) => B.fleets.filter((f) => f.side === side);

const raise = (side, name, n, shape = 'sphere') => {
  const lead = { hp: FLAG.hp, max: FLAG.hp, cd: 0, off: [0, 0, 0], lead: true };
  return { side, name, lead, shape, pos: [0, 0, 0], v: [0, 0, 0], axis: [1, 0, 0], u: [0, 0, 1], plan: null, with: null, ring: null, idle: 0, ships: [lead, ...Array.from({ length: n }, () => recruit([0, 0, 0]))] };
};
const recruit = (off) => ({ hp: SMALL.hp, max: SMALL.hp, cd: Math.random(), off });

// ---------- what an order can be about: a fleet, a body, or a {place}. A body goes round the middle, unless it is the core.
// A fight in the open is a body too, that is adrift
const fleetTo = (to) => !!to.ships,
  friendly = (f, to) => !!to.core && to.own === f.side,
  gone = (to) => fleetTo(to) && !B.fleets.includes(to),
  spin = (pull, R) => Math.sqrt(pull / Math.max(R, 1) ** 3);
const bodyAt = (p, t) => {
  if (p.core) return [0, 0, 0];
  if (!p.adrift) return mul(flat(p.a + p.turn * t), p.R);
  const R = len(p.pos),
    u = unit(p.pos),
    a = spin(B.pull, R) * (t - B.t);
  return add(mul(u, Math.cos(a) * R), square(u, p.v), Math.sin(a) * R);
};
const bodySpeed = (p) => (p.core ? [0, 0, 0] : p.adrift ? p.v : mul(cross([0, 0, 1], p.pos), p.turn));

// ---------- circling the middle, on a ring that can lean any way
const ringFor = (rel, v) => {
  const n = cross(rel, v);
  return { n: len(n) > 0.05 ? unit(n) : square(unit(rel), [0, 0, 1]), R: Math.max(B.lane[0], Math.min(B.lane[1], len(rel))) };
};
const circleRound = (f) => {
  f.plan = f.with = null;
  f.idle = 0;
  f.ring = ringFor(f.pos, f.v);
};
// the point of its ring nearest to a place, and how fast that goes along it
const onRing = (ring, pos) => {
  const u = square(ring.n, pos),
    w = spin(B.pull, ring.R);
  return { u, w, p: mul(u, ring.R), v: mul(cross(ring.n, u), ring.R * w) };
};

// where something will be at every tick from now, if nobody touches it
const track = (o, n, deep = 0) => {
  const every = (at) => Array.from({ length: n + 1 }, (_, i) => at(i));
  if (o.body) return every((i) => bodyAt(o, B.t + i * B.tick));
  if (o.link) return every((i) => middle(o, B.t + i * B.tick));
  if (!fleetTo(o)) return every(() => o.pos);
  // round a ring, from where it is on it after `from` ticks
  const along = (ring, rel, from = 0) => {
    const u = square(ring.n, rel),
      side = cross(ring.n, u);
    return (i) => {
      const a = spin(B.pull, ring.R) * (i - from) * B.tick;
      return add(mul(u, Math.cos(a) * ring.R), side, Math.sin(a) * ring.R);
    };
  };
  if (o.ring) return every(along(o.ring, o.pos));
  if (deep > 6) return every(() => o.pos);
  if (o.with) return track(o.with.to, n, deep + 1).map((p) => add(p, o.with.d, gap(o.with.to)));
  const { plan } = o,
    now = (B.t - plan.since) / B.tick,
    last = plan.path.length - 1,
    left = last - now;
  if (!plan.alone && (fleetTo(plan.to) || plan.to.body)) {
    const then = track(plan.to, n, deep + 1);
    return every((i) => (i <= left ? onCourse(plan, now + i).p : add(then[i], plan.dir, gap(plan.to))));
  }
  const then = along(ringFor(plan.path[last], plan.vel[last]), plan.path[last], left);
  return every((i) => (i <= left ? onCourse(plan, now + i).p : then(i)));
};

// ---------- courses. The engines push evenly harder or softer from one end to the other, and what is in
// the middle bends the way. A course begins at the speed the fleet has, and ends at the speed of what it is going to
// where the bodies will be at every tick from now
let sky = { t: -1 };
const chart = () => {
  if (sky.t === B.t && sky.of === B) return sky.at;
  sky = { t: B.t, of: B, at: Array.from({ length: LONGEST + 3 }, (_, i) => B.bodies.filter((p) => p.pull).flatMap((p) => [...bodyAt(p, B.t + i * B.tick), p.pull])) };
  return sky.at;
};
// a course of n ticks between two places and speeds. `bow` swings it out sideways, to get round something.
// It starts from a way with no gravity, and feels its way to one that has it
const solve = (from, to, n, bow) => {
  const at = chart(),
    { tick, pull } = B,
    near = B.inner * 0.05, // close enough to call it done
    T = n * tick,
    path = [0, 1, 2].map(() => new Float64Array(n + 1)),
    vel = [0, 1, 2].map(() => new Float64Array(n + 1)),
    g = [0, 1, 2].map(() => new Float64Array(n + 1)),
    wide = Float64Array.from({ length: n + 1 }, (_, i) => Math.sin((i / n) * Math.PI) ** 2);
  let peak = 0;
  for (let round = 0; round < 40; round++) {
    let most = 0;
    const a = [],
      b = [];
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
      for (let i = 0; i <= n; i++) {
        const s = i / n;
        peak = Math.max(peak, Math.hypot(...[0, 1, 2].map((k) => a[k] + b[k] * i * tick + bow[k] * 2 * (Math.PI / T) ** 2 * Math.cos(2 * Math.PI * s))));
      }
      const points = (l) => Array.from({ length: n + 1 }, (_, i) => [l[0][i], l[1][i], l[2][i]]);
      return { path: points(path), vel: points(vel), peak };
    }
    if (most > B.outer * 3 && round > 3) return null;
    for (let i = 0; i <= n; i++) {
      const x = path[0][i],
        y = path[1][i],
        z = path[2][i],
        r = -pull / (x * x + y * y + z * z + 1) ** 1.5,
        sky = at[i];
      let ax = x * r,
        ay = y * r,
        az = z * r;
      for (let k = 0; k < sky.length; k += 4) {
        const dx = sky[k] - x,
          dy = sky[k + 1] - y,
          dz = sky[k + 2] - z,
          q = sky[k + 3] / (dx * dx + dy * dy + dz * dz + 0.5) ** 1.5;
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
// where a course should end, and how fast, if it takes n ticks. `way` is the direction it comes from. A fleet is caught
// at any speed, unless you are `firm` about the side to come in from
const meet = (f, to, dir, way, there, n, firm) => {
  // where it waits for a fleet it stops, and on a link it goes along with that
  if (to.wait || to.link) return { p: add(there[n], dir, gap(to)), v: mul(sub(there[n + 1], there[n]), 1 / B.tick) };
  if (!to.body && !fleetTo(to)) {
    const p = add(to.pos, dir),
      u = unit(p);
    return { p, v: mul(square(u, way), spin(B.pull, len(p)) * len(p)) };
  }
  // a planet is swung past at any speed
  if (to.past) return { p: add(there[n], dir), v: null };
  const v = mul(sub(there[n + 1], there[n]), 1 / B.tick);
  // it falls in with one of its own
  if (to.side === f.side) return { p: add(there[n], dir, gap(to)), v };
  // across a system it comes in fast from its side, so it has to go round to get there from behind
  if (B.star) return { p: add(there[n], dir, to.field ? EDGE - 3 : gap(to)), v: to.field || firm ? add(v, dir, -B.swoop) : null };
  return { p: add(there[n], dir, gap(to)), v };
};
// clear of the middle, and of every body but the one it leaves and the one it, or what it is after, is going to.
// The path begins `after` so many ticks
const clear = (path, to, after = 0) => {
  const bodies = B.bodies.filter((q) => q !== to && q !== to.past && q !== to.plan?.to && apart(path[0], bodyAt(q, B.t + after * B.tick)) > B.room * 2.5);
  return path.every((p, i) => {
    const r = len(p);
    return r > B.inner && r < B.outer && bodies.every((q) => Math.abs(p[2] - q.pos[2]) > B.room || apart(p, bodyAt(q, B.t + (after + i) * B.tick)) > B.room);
  });
};
// the quickest course to one side of something that the engines can manage. `was` is the course shown a moment ago,
// which is kept for as long as it still works, so that a course never swaps for another by itself. `most` is the
// longest it may take, and `plain` leaves out the ways round things, with engines no harder than `hard`
const course = (f, to, dir, { was, least = 0, most: longest = LONGEST, plain, hard = 1.5, firm } = {}) => {
  const there = track(to, LONGEST + 1),
    way = unit(sub(to.pos, f.pos)),
    attempt = (n, bow) => {
      const c = solve({ p: f.pos, v: f.v }, meet(f, to, dir, way, there, n, firm), n, bow);
      return c && clear(c.path, to) ? { ...c, n, T: n * B.tick, tick: B.tick, bow, to, dir, way, firm } : null;
    };
  // one much like it
  if (was)
    for (const by of [0, 5, -5, 10, -10, 15]) {
      if (was.n + by < Math.max(20, least) || was.n + by > LONGEST) continue;
      const c = attempt(was.n + by, was.bow);
      if (c && c.peak < B.thrust * 1.25) return c;
    }
  const up = square(way, [0, 0, 1]),
    side = cross(way, up),
    bows = [1.2, 2.2].flatMap((k) => Array.from({ length: 8 }, (_, i) => mul(add(mul(up, Math.cos((i * Math.PI) / 4)), side, Math.sin((i * Math.PI) / 4)), k * Math.max(B.inner, B.room))));
  // if there is no way within what the engines like, they push harder
  for (const most of plain ? [B.thrust * hard] : [B.thrust, B.thrust * 2.2]) {
    let blocked = 0;
    for (let n = Math.max(20, least); n <= longest; n += 5) {
      const T = n * B.tick;
      // too far to go in that time, before trying to find how
      if ((4 * apart(there[n], add(f.pos, f.v, T / 2))) / T ** 2 > most * 2.7) continue;
      const straight = attempt(n, [0, 0, 0]);
      if (straight && straight.peak <= most) return straight;
      // swinging wide costs more push than going straight, so it is only worth trying when straight is blocked
      if (straight || plain || n < 50 || n % 10 || blocked++ > 5) continue;
      const best = bows.map((b) => attempt(n, b)).filter((c) => c && c.peak <= most).sort((a, b) => a.peak - b.peak)[0];
      if (best) return best;
    }
  }
  return null;
};
// courses for several fleets at once, that get there at the same moment if they can
const courses = (list, to, dirs, was = []) => {
  const all = list.map((f, i) => (f.with?.to === to ? null : course(f, to, dirs[i], { was: was[i] }))),
    last = Math.max(...all.map((c) => c?.n ?? 0));
  return all.map((c, i) => (c && c.n < last ? (course(list[i], to, dirs[i], { was: was[i], least: last }) ?? c) : c));
};
// a place on a course, between two of its points
const onCourse = ({ path, vel, tick }, at) => {
  const i = Math.max(0, Math.min(path.length - 2, Math.floor(at))),
    s = Math.max(0, Math.min(1, at - i)),
    [p, q, v, w] = [path[i], path[i + 1], vel[i], vel[i + 1]];
  return {
    p: add(add(add(mul(p, 1 - s * s * (3 - 2 * s)), q, s * s * (3 - 2 * s)), v, tick * s * (1 - s) ** 2), w, -tick * s * s * (1 - s)),
    v: add(mul(v, 1 - s), w, s),
  };
};
// bends what is left of a course to end where its target will be by then
const amend = (f) => {
  const { to, dir, way, firm, path, vel, since } = f.plan,
    n = path.length - 1,
    now = (B.t - since) / B.tick,
    from = Math.ceil(now),
    left = n - from;
  if (left < 5) return;
  // what it is going to counts its ticks from now, which falls between two points of this course
  const ticks = Math.floor(n - now),
    part = n - now - ticks,
    [a, b, c] = track(to, ticks + 2).slice(ticks),
    end = meet(f, to, dir, way, [add(mul(a, 1 - part), b, part), add(mul(b, 1 - part), c, part)], 0, firm),
    p = sub(end.p, path[n]),
    v = end.v ? sub(end.v, vel[n]) : [0, 0, 0],
    T = left * B.tick;
  if (left > 12 && (6 * len(p)) / T ** 2 > B.thrust * 1.5) {
    // too far to bend, so it needs a new one
    const next = course(f, to, dir, { firm });
    if (next) setOff(f, next);
    return;
  }
  for (let i = from; i <= n; i++) {
    const s = (i - from) / left;
    path[i] = add(add(path[i], p, s * s * (3 - 2 * s)), v, T * s * s * (s - 1));
    vel[i] = add(add(vel[i], p, (6 * s * (1 - s)) / T), v, s * (3 * s - 2));
  }
};

// `aside` is how far it has been nudged off its course
const setOff = (f, c) => Object.assign(f, { with: null, ring: null, plan: { ...c, since: B.t, aside: [0, 0, 0], pace: [0, 0, 0] } });

// ---------- orders
const hold = (f, to, want) => Object.assign(f, { with: { to, d: unit(sub(f.pos, to.pos)), want }, ring: null, plan: null });
// two fleets cannot both steer by each other. Whoever is already on the way here flies on to where it was going
const untie = (f, to) => {
  for (let g = to, i = 0; g && i < 9; i++) {
    const next = g.with?.to ?? (g.plan?.alone ? null : g.plan?.to);
    if (next === f) {
      if (g.with) circleRound(g);
      else g.plan.alone = true;
      return;
    }
    g = next;
  }
};
// go to one side of a fleet or a planet, or to a place
const order = (f, to, dir, planned) => {
  f.idle = 0;
  // round a planet of its own it just circles
  if (friendly(f, to)) [to, dir] = [{ pos: mul(dir, 6) }, [0, 0, 0]];
  if (f.with?.to === to) f.with.want = dir;
  // it holds on to this fleet already, so they go round each other
  else if (to.with?.to === f) to.with.want = mul(dir, -1);
  else if ((fleetTo(to) || to.core) && !B.star && apart(to.pos, f.pos) < gap(to) + 1.2) {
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
const sendAll = (list, to, dirs, was) => {
  const all = courses(list, to, dirs, was);
  list.forEach((f, i) => order(f, to, dirs[i], all[i]));
};
const arrive = (f) => {
  const { to, dir } = f.plan;
  if (B.star) return landfall(f, to, dir);
  if ((!to.core && !fleetTo(to)) || friendly(f, to) || apart(f.pos, to.pos) > gap(to) + 2 || to.with?.to === f) circleRound(f);
  else {
    untie(f, to);
    hold(f, to, dir);
  }
};

const move = (f, dt) => {
  f.idle += dt;
  if (f.with && (gone(f.with.to) || friendly(f, f.with.to))) circleRound(f);
  if (f.plan && gone(f.plan.to)) B.star ? follow(f) : circleRound(f);
  // fleets and planets it has no business with keep it off
  let push = [0, 0, 0];
  const off = (pos, room) => {
    const d = sub(f.pos, pos),
      l = len(d);
    if (l < room && l > 0.01) push = add(push, d, Math.min(5, 6 * (room - l)) / l);
  };
  const busy = (o) => [f.with?.to, f.plan?.to].includes(o);
  for (const g of B.fleets) if (g !== f && !busy(g) && g.with?.to !== f && g.plan?.to !== f) off(g.pos, B.star ? 5 : 2.6);
  for (const p of B.bodies) if (!busy(p) && !p.field) off(p.pos, 2);
  if (f.plan) {
    // on a course it is only nudged aside a little, and drifts back
    const { plan } = f,
      at = (B.t - plan.since) / B.tick,
      { p, v } = onCourse(plan, at);
    plan.pace = add(plan.pace, add(add(push, plan.aside, -3), plan.pace, -3.5), dt);
    plan.aside = add(plan.aside, plan.pace, dt);
    Object.assign(f, { pos: add(p, plan.aside), v: add(v, plan.pace) });
    if (at >= plan.path.length - 1) arrive(f);
    else if (!plan.alone && (plan.checked ?? plan.since) < B.t - 0.2) {
      plan.checked = B.t;
      amend(f);
    }
    return;
  }
  // everything else is a pull towards where it should be, that dies away as it gets there
  let goal, speed;
  if (f.with) {
    const { to, d, want } = f.with,
      next = unit(towards(d, want, 0.7 * dt));
    goal = add(to.pos, next, gap(to));
    speed = add(to.v, sub(next, d), gap(to) / dt);
    f.with.d = next;
  } else {
    const { u, w, p, v } = onRing(f.ring, f.pos);
    [goal, speed] = [p, v];
    push = add(push, u, -w * w * f.ring.R);
  }
  push = add(add(push, sub(goal, f.pos), 5), sub(speed, f.v), 4.5);
  const l = len(push);
  f.v = add(f.v, push, dt * Math.min(1, 6 / Math.max(l, 1e-6)));
  f.pos = add(f.pos, f.v, dt);
};

// ---------- shapes. Each says where its ships fly round an axis, and how it does in each direction:
// `hit` is what it deals that way and `take` what it suffers from there, by the angle from the axis
const GOLD = 2.39996;
const SHAPES = {
  sphere: {
    name: 'Sphere',
    at: (n) =>
      Array.from({ length: n }, (_, k) => {
        const h = 1 - (2 * (k + 0.5)) / n,
          r = 0.45 + 0.24 * Math.sqrt(n);
        return [h * r, Math.sqrt(1 - h * h) * r, k * GOLD];
      }),
    back: 0,
    hit: () => 1,
    take: () => 0.64,
    weak: [],
  },
  cone: {
    name: 'Cone',
    at: (n) =>
      Array.from({ length: n }, (_, k) => {
        const s = Math.sqrt((k + 0.7) / n);
        return [1.5 - s * 2.6, s * 1.25, k * GOLD];
      }),
    soft: 1.24, // how wide its weak sides are, from the middle of them
    back: -0.8,
    hit: (a) => (a < 0.9 ? 1.35 : a < 1.9 ? 0.9 : 0.5),
    take: (a) => (a < 0.9 ? 0.8 : a < 1.9 ? 1.1 : 2.2),
    weak: [-1],
  },
  cylinder: {
    name: 'Cylinder',
    at: (n) => Array.from({ length: n }, (_, k) => [-1.6 + (3.2 * (k + 0.5)) / n, 0.8, k * GOLD]),
    soft: 0.82,
    back: 0,
    hit: (a) => (Math.abs(a - Math.PI / 2) < 0.75 ? 1.18 : 0.5),
    take: (a) => (Math.abs(a - Math.PI / 2) < 0.75 ? 0.81 : 2.2),
    weak: [1, -1],
  },
};
// flies its ships into their places, and turns the shape to face the nearest enemy, but slowly
const settleShips = (f, dt) => {
  const foe = (f.foe = nearestFoe(f));
  if (foe && apart(foe.pos, f.pos) < 11) {
    const d = unit(sub(foe.pos, f.pos));
    f.axis = unit(towards(f.axis, f.shape === 'cylinder' ? square(d, f.axis) : d, 0.4 * Math.min(dt, 1)));
  } else if (len(f.v) > 0.3) f.axis = unit(towards(f.axis, unit(f.v), 0.8 * Math.min(dt, 1)));
  f.u = square(f.axis, f.u);
  const w = cross(f.axis, f.u),
    { at, back } = SHAPES[f.shape],
    places = [[back, 0, 0], ...at(f.ships.length - 1)];
  f.ships.forEach((s, k) => {
    const [x, r, a] = places[k],
      turn = a + B.t * 0.3,
      to = add(add(mul(f.axis, x), f.u, Math.cos(turn) * r), w, Math.sin(turn) * r),
      d = sub(to, s.off),
      l = len(d);
    s.off = add(s.off, d, l > 1e-6 ? Math.min(1, dt * 3, (5 * dt) / l) : 1);
    s.pos = add(f.pos, s.off);
  });
};
// it keeps facing the same enemy until another is clearly nearer
const nearestFoe = (f) => {
  const far = (g) => apart(g.pos, f.pos) - (g === f.foe ? 1.5 : 0);
  return B.fleets.filter((g) => g.side !== f.side).sort((a, b) => far(a) - far(b))[0];
};

// ---------- shooting
const strike = (s, f, n) => {
  s.hp -= n;
  if (s.hp > 0 || !f.ships.includes(s)) return;
  f.ships.splice(f.ships.indexOf(s), 1);
  B.bursts.push({ p: s.pos, t: 0, side: f.side, big: s.lead });
  if (!s.lead) return;
  // its small ships go to the nearest lead left
  B.fleets.splice(B.fleets.indexOf(f), 1);
  for (const x of f.ships) enlist(f.side, x);
  f.ships = [];
};
const enlist = (side, s) => {
  const l = fleetsOf(side);
  if (!l.length) return;
  const f = l.reduce((a, b) => (apart(b.pos, s.pos) + b.ships.length * 0.6 < apart(a.pos, s.pos) + a.ships.length * 0.6 ? b : a));
  s.off = sub(s.pos, f.pos);
  f.ships.push(s);
};
// what a shot is worth between two fleets, by which sides of them face each other
const worth = (f, g) => {
  const d = unit(sub(g.pos, f.pos));
  return SHAPES[f.shape].hit(between(f.axis, d)) * SHAPES[g.shape].take(between(g.axis, mul(d, -1)));
};
// two sides that are far enough apart to catch a fleet between them
const CROSSFIRE = 1.6,
  opposed = (a, b) => between(a, b) > 1.9,
  caught = (f, g) => {
    const from = (h) => unit(sub(h.pos, g.pos));
    return B.fleets.some((h) => h !== f && h.side === f.side && apart(h.pos, g.pos) < 9 && opposed(from(h), from(f)));
  };
const open = (p, pos) => Math.abs(Math.asin(dot(unit(sub(pos, p.pos)), p.axis))) > GUNS[p.level].belt; // over a pole, out of its guns
const shoot = (f, dt) => {
  const foes = B.fleets.filter((g) => g.side !== f.side && apart(g.pos, f.pos) < 9);
  for (const s of f.ships) {
    if ((s.cd -= dt) > 0) continue;
    const { range, dmg } = s.lead ? FLAG : SMALL,
      seen = foes.flatMap((g) => g.ships.map((t) => [t, g, apart(t.pos, s.pos)])).filter(([, , d]) => d < range);
    let hit = null;
    if (seen.length) {
      seen.sort((a, b) => a[2] - b[2]);
      const [t, g] = seen[Math.floor(Math.random() * Math.min(4, seen.length))],
        both = caught(f, g),
        n = worth(f, g) * (both ? CROSSFIRE : 1);
      hit = { b: t.pos, cross: both || n > 1.7 };
      strike(t, g, dmg * n);
    } else {
      const p = B.core;
      if (!p?.own || !p.open[f.side] || p.hp <= 0 || len(s.pos) > range + GLOBE) continue;
      p.hp -= dmg;
      hit = { b: mul(unit(s.pos), GLOBE) };
    }
    s.cd = 0.8 + Math.random() * 0.4;
    B.shots.push({ a: s.pos, side: f.side, t: 0, ...hit });
  }
};
const guns = (p, dt) => {
  const sides = new Set(B.fleets.filter((f) => len(f.pos) < 5.5).map((f) => f.side)),
    taker = sides.size === 1 ? [...sides][0] : '';
  if (taker && p.open[taker] && p.hp <= 0) {
    p.hold += dt / 2.5;
    p.taker = taker;
    if (p.hold >= 1) Object.assign(p, { own: taker, hold: 0, hp: 4 });
    return;
  }
  p.hold = Math.max(0, p.hold - dt / 2);
  if (!p.own) return;
  const { hp, dmg } = GUNS[p.level],
    foes = B.fleets.filter((f) => f.side !== p.own && len(f.pos) < 8),
    on = foes.flatMap((f) => f.ships.filter((s) => len(s.pos) < REACH_GUNS && !open(p, s.pos)).map((s) => [s, f]));
  if (!foes.some((f) => p.open[f.side])) p.hp = Math.min(hp, p.hp + (hp / 30) * dt);
  if (on.length && p.hp > 0 && (p.cd -= dt) <= 0) {
    const [s, f] = pick(on);
    p.cd = 0.35;
    B.shots.push({ a: mul(unit(s.pos), GLOBE), b: s.pos, side: p.own, t: 0 });
    strike(s, f, dmg);
  }
};

// the sides worth attacking from: where a shape is weak, or over a planet's poles
const weakSides = (o) => {
  if (o.core) return o.own ? [o.axis, mul(o.axis, -1)] : [];
  return o.shape ? SHAPES[o.shape].weak.map((k) => mul(o.axis, k)) : [];
};
// how wide those sides are, from the middle of them
const softness = (o) => (o.core ? Math.PI / 2 - GUNS[o.level].belt : SHAPES[o.shape].soft);
const sideFor = (f, to) => {
  const here = unit(sub(f.pos, to.pos));
  return weakSides(to).sort((a, b) => between(a, here) - between(b, here))[0] ?? here;
};

// ---------- what a fleet does in a battle by itself. Yours only go for what is nearest, by the shortest way
const plot = (side) => {
  const clever = side === 'them';
  for (const f of fleetsOf(side)) {
    if (f.plan || f.stay) continue;
    // a planet that can't be taken yet is left alone, from out of its reach
    const shut = B.core && !B.core.open[side];
    if (shut && f.with?.to === B.core) {
      circleRound(f);
      f.ring.R = 7;
    }
    if (f.with) {
      // slides round to a weak side, now and then
      if (clever && Math.random() < 0.2) order(f, f.with.to, sideFor(f, f.with.to));
      continue;
    }
    const good = (o) => (fleetTo(o) ? 12 - (clever ? o.ships.length * 0.5 : 0) + (clever ? B.fleets.filter((g) => g.side === side && (g.with?.to === o || g.plan?.to === o)).length * 9 : 0) : o.own ? 5 - o.hp * 0.015 : 8) - apart(o.pos, f.pos) * 0.5 + Math.random() * 3,
      to = [...B.fleets.filter((g) => g.side !== side), ...(B.core && !shut ? [B.core] : [])].sort((a, b) => good(b) - good(a))[0],
      front = to && unit(sub(f.pos, to.pos));
    if (to) order(f, to, !clever ? front : Math.random() < 0.5 ? sideFor(f, to) : unit(add(front, unit([Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]))));
  }
};

// everything that happens in one space
const fight = (dt) => {
  if (!B.star)
    for (const side of ['us', 'them']) {
      if ((B.plotted[side] += dt) < 2.5) continue;
      B.plotted[side] = 0;
      plot(side);
    }
  B.t += dt;
  for (const p of B.bodies) if (!p.adrift) p.pos = bodyAt(p, B.t);
  // whoever is being followed moves first
  const depth = (f, n = 0) => (f.with && fleetTo(f.with.to) && n < 6 ? depth(f.with.to, n + 1) + 1 : 0);
  for (const f of [...B.fleets].sort((a, b) => depth(a) - depth(b))) move(f, dt);
  for (const f of B.fleets) settleShips(f, dt);
  if (B.star) return;
  for (const f of [...B.fleets]) shoot(f, dt);
  if (B.core) guns(B.core, dt);
  for (const l of [B.shots, B.bursts]) for (const s of l) s.t += dt;
  B.shots = B.shots.filter((s) => s.t < 0.14);
  B.bursts = B.bursts.filter((s) => s.t < 0.6);
};
