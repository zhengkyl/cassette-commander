// ---------- a battle inside one system, in every direction. No page needed, so it can be run by itself.
// The star is at the middle and its planets go round it on a level disc, but fleets go round it any way at all.
// A fleet is always doing one of three things: circling, flying a course, or holding beside something. Its speed
// never jumps, whatever it does next
const SMALL = { hp: 10, dmg: 1, range: 4 },
  FLAG = { hp: 70, dmg: 3, range: 4.2 },
  GUNS = [
    { name: 'low', hp: 40, dmg: 1.2, belt: 0.35 },
    { name: 'medium', hp: 80, dmg: 2.2, belt: 0.6 },
    { name: 'high', hp: 140, dmg: 3.6, belt: 0.9 },
  ],
  REACH_GUNS = 3.6, // how far a planet shoots
  GAP = 2.7, // how far off a fleet stays from what it attacks
  NEAR = 2.2, // and from a planet of its own
  EDGE = 14, // where the roads come in
  PULL = 14, // of the star
  THRUST = 1.2, // the hardest a fleet can push. With the pull of the star and planets, this is what a course's time comes from
  TICK = 0.1; // between points on a course

let B; // the battle being fought

const tilted = (a, by) => [Math.sin(by) * Math.cos(a), Math.sin(by) * Math.sin(a), Math.cos(by)],
  PLANETS = [
    { name: 'I', R: 4, a: 1.75, own: '', level: 0, pull: 2, axis: tilted(1, 0.5) },
    { name: 'II', R: 6.8, a: 3.5, own: 'us', level: 1, pull: 3.4, axis: tilted(2.6, 1.1) },
    { name: 'III', R: 8.4, a: 0.2, own: 'them', level: 1, pull: 3.4, axis: tilted(4.4, 1.2) },
    { name: 'IV', R: 11.5, a: 4.9, own: '', level: 2, pull: 5.5, axis: tilted(0.4, 0.8) },
  ],
  // small ships, then where it starts: round, out and up. The last is which way it is going, from level up to straight up
  FLEETS = [
    ['us', 'First', 10, 3.14, 11, 0.1, 0.5],
    ['us', 'Second', 8, 2.7, 10, 0.75, -0.3],
    ['us', 'Third', 8, 3.6, 10, -0.6, -1.2],
    ['them', 'Hammer', 10, 0, 11, -0.1, 0.6],
    ['them', 'Anvil', 8, 0.45, 10, -0.75, 0.3],
    ['them', 'Tongs', 9, -0.45, 10, 0.6, 1.2],
  ],
  SHAPED = { Hammer: 'cone', Anvil: 'cylinder' };
const gate = (side) => [side === 'us' ? -EDGE : EDGE, 0, 0],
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

const engage = () => {
  B = { t: 0, planets: [], fleets: [], shots: [], bursts: [], due: { us: 4, them: 6 }, shut: {} };
  B.planets = PLANETS.map((p) => ({ ...p, turn: Math.sqrt(PULL / p.R ** 3), hp: p.own ? GUNS[p.level].hp : 0, hold: 0, cd: 0 }));
  for (const p of B.planets) p.pos = bodyAt(p, 0);
  for (const [side, name, n, a, R, up, climb] of FLEETS) {
    const u = [...mul(flat(a), Math.cos(up)).slice(0, 2), Math.sin(up)],
      east = unit(cross([0, 0, 1], u)),
      ahead = add(mul(east, Math.cos(climb)), cross(u, east), Math.sin(climb)),
      lead = { hp: FLAG.hp, max: FLAG.hp, cd: 0, off: [0, 0, 0], lead: true },
      f = { side, name, lead, pos: mul(u, R), v: mul(ahead, Math.sqrt(PULL / R)), shape: SHAPED[name] ?? 'sphere', axis: ahead, u, plan: null, with: null, ring: null };
    f.ships = [lead, ...Array.from({ length: n }, () => recruit([0, 0, 0]))];
    B.fleets.push(f);
    circleRound(f);
    settleShips(f, 99);
  }
  return B;
};
const recruit = (off) => ({ hp: SMALL.hp, max: SMALL.hp, cd: Math.random(), off });

// ---------- what an order can be about: a fleet, a planet, or a {place}
const bodyAt = (p, t) => mul(flat(p.a + p.turn * t), p.R),
  bodySpeed = (p) => mul(cross([0, 0, 1], p.pos), p.turn),
  friendly = (f, to) => !!to.R && to.own === f.side,
  gone = (to) => !!to.v && !B.fleets.includes(to);

// ---------- circling the star, or a planet, on a ring that can lean any way
const ringFor = (rel, v, planet) => {
  const n = cross(rel, v);
  return { planet, n: len(n) > 0.05 ? unit(n) : square(unit(rel), [0, 0, 1]), R: planet ? NEAR : Math.max(3.6, Math.min(12.5, len(rel))) };
};
const circleRound = (f, planet = null) => {
  f.plan = f.with = null;
  f.ring = planet ? ringFor(sub(f.pos, planet.pos), sub(f.v, bodySpeed(planet)), planet) : ringFor(f.pos, f.v, null);
};
const ringTurn = ({ planet, R }) => (planet ? 0.9 : Math.sqrt(PULL / R ** 3));
// the point of its ring nearest to a place, and how fast that goes along it
const onRing = (ring, pos) => {
  const c = ring.planet?.pos ?? [0, 0, 0],
    u = square(ring.n, sub(pos, c)),
    w = ringTurn(ring);
  return { u, w, p: add(c, u, ring.R), v: add(mul(cross(ring.n, u), ring.R * w), ring.planet ? bodySpeed(ring.planet) : [0, 0, 0]) };
};

// where something will be at every tick from now, if nobody touches it
const track = (o, n, deep = 0) => {
  const every = (at) => Array.from({ length: n + 1 }, (_, i) => at(i));
  if (o.R) return every((i) => bodyAt(o, B.t + i * TICK));
  if (!o.v) return every(() => o.pos);
  // round a ring, from where it is on it after `from` ticks
  const along = (ring, rel, from = 0) => {
    const u = square(ring.n, rel),
      side = cross(ring.n, u);
    return (i) => {
      const a = ringTurn(ring) * (i - from) * TICK;
      return add(add(ring.planet ? bodyAt(ring.planet, B.t + i * TICK) : [0, 0, 0], u, Math.cos(a) * ring.R), side, Math.sin(a) * ring.R);
    };
  };
  if (o.ring) return every(along(o.ring, sub(o.pos, o.ring.planet?.pos ?? [0, 0, 0])));
  if (deep > 6) return every(() => o.pos);
  if (o.with) return track(o.with.to, n, deep + 1).map((p) => add(p, o.with.d, GAP));
  const { plan } = o,
    now = (B.t - plan.since) / TICK,
    last = plan.path.length - 1,
    end = plan.path[last],
    left = last - now,
    planet = friendly(o, plan.to) ? plan.to : null;
  if (!planet && !plan.alone && (plan.to.v || plan.to.R)) {
    const then = track(plan.to, n, deep + 1);
    return every((i) => (i <= left ? onCourse(plan, now + i).p : add(then[i], plan.dir, GAP)));
  }
  const rel = planet ? mul(plan.dir, NEAR) : end,
    then = along(ringFor(rel, planet ? square(plan.dir, plan.way) : plan.vel[last], planet), rel, left);
  return every((i) => (i <= left ? onCourse(plan, now + i).p : then(i)));
};

// ---------- courses. The engines push evenly harder or softer from one end to the other, and the star and
// planets bend the way. A course begins at the speed the fleet has, and ends at the speed of what it is going to
const LONGEST = 16;
// where the planets will be at every tick from now
let sky = { t: -1 };
const chart = () => {
  if (sky.t === B.t && sky.of === B) return sky.at;
  sky = { t: B.t, of: B, at: Array.from({ length: Math.round(LONGEST / TICK) + 3 }, (_, i) => B.planets.flatMap((p) => [...bodyAt(p, B.t + i * TICK), p.pull])) };
  return sky.at;
};
// a course of n ticks between two places and speeds. `bow` swings it out sideways, to get round something.
// It starts from a way with no gravity, and feels its way to one that has it
const solve = (from, to, n, bow) => {
  const at = chart(),
    T = n * TICK,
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
        X += (V + (g[k][i - 1] * TICK) / 4) * TICK;
        V += ((g[k][i - 1] + g[k][i]) * TICK) / 2;
      }
      const D = to.p[k] - from.p[k] - from.v[k] * T - X,
        E = to.v[k] - from.v[k] - V;
      b[k] = (12 * ((E * T) / 2 - D)) / T ** 3;
      a[k] = E / T - (b[k] * T) / 2;
      V = X = 0;
      for (let i = 0; i <= n; i++) {
        if (i) {
          X += (V + (g[k][i - 1] * TICK) / 4) * TICK;
          V += ((g[k][i - 1] + g[k][i]) * TICK) / 2;
        }
        const t = i * TICK,
          s = i / n,
          x = from.p[k] + from.v[k] * t + X + (a[k] * t * t) / 2 + (b[k] * t ** 3) / 6 + bow[k] * wide[i];
        most = Math.max(most, Math.abs(x - path[k][i]));
        path[k][i] = round > 1 ? path[k][i] + (x - path[k][i]) * 0.7 : x;
        vel[k][i] = from.v[k] + V + a[k] * t + (b[k] * t * t) / 2 + (bow[k] * Math.PI * Math.sin(2 * Math.PI * s)) / T;
      }
    }
    if (round && most < 0.03) {
      for (let i = 0; i <= n; i++) {
        const s = i / n;
        peak = Math.max(peak, Math.hypot(...[0, 1, 2].map((k) => a[k] + b[k] * i * TICK + bow[k] * 2 * (Math.PI / T) ** 2 * Math.cos(2 * Math.PI * s))));
      }
      const points = (l) => Array.from({ length: n + 1 }, (_, i) => [l[0][i], l[1][i], l[2][i]]);
      return { path: points(path), vel: points(vel), peak };
    }
    if (most > 60 && round > 3) return null;
    for (let i = 0; i <= n; i++) {
      const x = path[0][i],
        y = path[1][i],
        z = path[2][i],
        r = -PULL / (x * x + y * y + z * z + 1) ** 1.5,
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
// where a course should end, and how fast, if it takes n ticks. `way` is the direction it comes from
const meet = (f, to, dir, way, there, n) => {
  if (!to.R && !to.v) {
    const p = add(to.pos, dir),
      u = unit(p);
    return { p, v: mul(square(u, way), Math.sqrt(PULL / Math.max(len(p), 3.6))) };
  }
  const v = mul(sub(there[n + 1], there[n]), 1 / TICK);
  return friendly(f, to) ? { p: add(there[n], dir, NEAR), v: add(v, square(dir, way), 0.9 * NEAR) } : { p: add(there[n], dir, GAP), v };
};
// clear of the star, and of every planet
const clear = (path) =>
  path.every((p, i) => {
    const r = len(p);
    return r > 2.4 && r < 19 && B.planets.every((q) => Math.abs(p[2]) > 1.3 || apart(p, bodyAt(q, B.t + i * TICK)) > 1.3);
  });
// the quickest course to one side of something that the engines can manage. `was` is the course shown a moment ago,
// which is kept for as long as it still works, so that a course never swaps for another by itself
const course = (f, to, dir, { was, least = 0 } = {}) => {
  const there = track(to, Math.round(LONGEST / TICK) + 1),
    way = unit(sub(to.pos, f.pos)),
    attempt = (T, bow) => {
      const n = Math.round(T / TICK),
        c = solve({ p: f.pos, v: f.v }, meet(f, to, dir, way, there, n), n, bow);
      return c && clear(c.path) ? { ...c, T, bow, to, dir, way } : null;
    };
  // or one much like it
  if (was)
    for (const by of [0, 0.5, -0.5, 1, -1, 1.5]) {
      if (was.T + by < Math.max(2, least) || was.T + by > LONGEST) continue;
      const c = attempt(was.T + by, was.bow);
      if (c && c.peak < THRUST * 1.25) return c;
    }
  const up = square(way, [0, 0, 1]),
    side = cross(way, up),
    bows = [3, 5.5].flatMap((k) => Array.from({ length: 8 }, (_, i) => add(mul(up, Math.cos((i * Math.PI) / 4) * k), side, Math.sin((i * Math.PI) / 4) * k)));
  // if there is no way within what the engines like, they push harder
  for (const most of [THRUST, THRUST * 2.2]) {
    let blocked = 0;
    for (let T = Math.max(2, least); T <= LONGEST; T += 0.5) {
      // too far to go in that time, before trying to find how
      if ((4 * apart(there[Math.round(T / TICK)], add(f.pos, f.v, T / 2))) / T ** 2 > most + 2) continue;
      const straight = attempt(T, [0, 0, 0]);
      if (straight && straight.peak <= most) return straight;
      // swinging wide costs more push than going straight, so it is only worth trying when straight is blocked
      if (straight || T < 5 || T % 1 || blocked++ > 5) continue;
      const best = bows.map((b) => attempt(T, b)).filter((c) => c && c.peak <= most).sort((a, b) => a.peak - b.peak)[0];
      if (best) return best;
    }
  }
  return null;
};
// courses for several fleets at once, that get there at the same moment if they can
const courses = (list, to, dirs, was = []) => {
  const all = list.map((f, i) => (f.with?.to === to ? null : course(f, to, dirs[i], { was: was[i] }))),
    last = Math.max(0, ...all.map((c) => c?.T ?? 0));
  return all.map((c, i) => (c && c.T < last ? (course(list[i], to, dirs[i], { was: was[i], least: last }) ?? c) : c));
};
// a place on a course, between two of its points
const onCourse = ({ path, vel }, at) => {
  const i = Math.max(0, Math.min(path.length - 2, Math.floor(at))),
    s = Math.max(0, Math.min(1, at - i)),
    [p, q, v, w] = [path[i], path[i + 1], vel[i], vel[i + 1]];
  return {
    p: add(add(add(mul(p, 1 - s * s * (3 - 2 * s)), q, s * s * (3 - 2 * s)), v, TICK * s * (1 - s) ** 2), w, -TICK * s * s * (1 - s)),
    v: add(mul(v, 1 - s), w, s),
  };
};
// bends what is left of a course to end where its target will be by then
const amend = (f) => {
  const { to, dir, way, path, vel, since } = f.plan,
    n = path.length - 1,
    now = (B.t - since) / TICK,
    from = Math.ceil(now),
    left = n - from;
  if (left < 5) return;
  // `there` counts from now, which falls between two points of the course
  const ticks = Math.round(n - now),
    end = meet(f, to, dir, way, track(to, ticks + 1), ticks),
    p = sub(end.p, path[n]),
    v = sub(end.v, vel[n]),
    T = left * TICK;
  if ((6 * len(p)) / T ** 2 > THRUST * 1.5) {
    // too far to bend, so it needs a new one
    const c = course(f, to, dir);
    if (c) setOff(f, c);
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
  if (f.with?.to === to) f.with.want = dir;
  // it holds on to this fleet already, so they go round each other
  else if (to.with?.to === f) to.with.want = mul(dir, -1);
  else if ((to.v || (to.R && !friendly(f, to))) && apart(to.pos, f.pos) < GAP + 1.2) {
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
  if (friendly(f, to)) circleRound(f, to);
  else if ((!to.R && !to.v) || apart(f.pos, to.pos) > GAP + 2 || to.with?.to === f) circleRound(f);
  else {
    untie(f, to);
    hold(f, to, dir);
  }
};

const move = (f, dt) => {
  if (f.with && (gone(f.with.to) || friendly(f, f.with.to))) circleRound(f, f.with.to.R ? f.with.to : null);
  if (f.ring?.planet && f.ring.planet.own !== f.side) circleRound(f);
  if (f.plan && gone(f.plan.to)) circleRound(f);
  // fleets and planets it has no business with keep it off
  let push = [0, 0, 0];
  const off = (pos, room) => {
    const d = sub(f.pos, pos),
      l = len(d);
    if (l < room && l > 0.01) push = add(push, d, (6 * (room - l)) / l);
  };
  const busy = (o) => [f.with?.to, f.plan?.to, f.ring?.planet].includes(o);
  for (const g of B.fleets) if (g !== f && !busy(g) && g.with?.to !== f && g.plan?.to !== f) off(g.pos, 2.6);
  for (const p of B.planets) if (!busy(p)) off(p.pos, 2);
  if (f.plan) {
    // on a course it is only nudged aside a little, and drifts back
    const { plan } = f,
      at = (B.t - plan.since) / TICK,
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
    goal = add(to.pos, next, GAP);
    speed = add(to.R ? bodySpeed(to) : to.v, sub(next, d), GAP / dt);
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
    back: -0.8,
    hit: (a) => (a < 0.9 ? 1.35 : a < 1.9 ? 0.9 : 0.5),
    take: (a) => (a < 0.9 ? 0.8 : a < 1.9 ? 1.1 : 2.2),
    weak: [-1],
  },
  cylinder: {
    name: 'Cylinder',
    at: (n) => Array.from({ length: n }, (_, k) => [-1.6 + (3.2 * (k + 0.5)) / n, 0.8, k * GOLD]),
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
        n = worth(f, g);
      hit = { b: t.pos, cross: n > 1.7 };
      strike(t, g, dmg * n);
    } else {
      const p = B.planets.find((p) => p.own && p.own !== f.side && p.hp > 0 && apart(p.pos, s.pos) < range);
      if (!p) continue;
      p.hp -= dmg;
      hit = { b: p.pos };
    }
    s.cd = 0.8 + Math.random() * 0.4;
    B.shots.push({ a: s.pos, side: f.side, t: 0, ...hit });
  }
};
const guns = (dt) => {
  for (const p of B.planets) {
    const near = B.fleets.filter((f) => apart(f.lead.pos, p.pos) < 4.5),
      sides = new Set(near.map((f) => f.side)),
      taker = sides.size === 1 ? [...sides][0] : '';
    if (taker && taker !== p.own && p.hp <= 0) {
      p.hold += dt / 2.5;
      p.taker = taker;
      if (p.hold >= 1) Object.assign(p, { own: taker, hold: 0, hp: 4 });
      continue;
    }
    p.hold = Math.max(0, p.hold - dt / 2);
    if (!p.own) continue;
    const { hp, dmg } = GUNS[p.level],
      foes = B.fleets.filter((f) => f.side !== p.own && apart(f.pos, p.pos) < 6),
      on = foes.flatMap((f) => f.ships.filter((s) => apart(s.pos, p.pos) < REACH_GUNS && !open(p, s.pos)).map((s) => [s, f]));
    if (!foes.length) p.hp = Math.min(hp, p.hp + (hp / 30) * dt);
    else if (on.length && p.hp > 0 && (p.cd -= dt) <= 0) {
      const [s, f] = pick(on);
      p.cd = 0.35;
      B.shots.push({ a: p.pos, b: s.pos, side: p.own, t: 0 });
      strike(s, f, dmg);
    }
  }
};

// the sides worth attacking from: where a shape is weak, or over a planet's poles
const weakSides = (o) => {
  if (o.R) return o.own ? [o.axis, mul(o.axis, -1)] : [];
  return o.shape ? SHAPES[o.shape].weak.map((k) => mul(o.axis, k)) : [];
};
const sideFor = (f, to) => {
  const here = unit(sub(f.pos, to.pos));
  return weakSides(to).sort((a, b) => between(a, here) - between(b, here))[0] ?? here;
};

// ---------- what the enemy does
const plot = (side) => {
  const mine = fleetsOf(side);
  for (const f of mine) {
    if (f.plan || (side === 'them' && B.t < 5)) continue;
    const near = (s) => B.fleets.filter((g) => g.side === s && apart(g.pos, f.pos) < 6).reduce((n, g) => n + g.ships.length + 4, 0),
      own = B.planets.filter((p) => p.own === side).sort((a, b) => apart(a.pos, f.pos) - apart(b.pos, f.pos))[0],
      weak = near(other(side)) && near(side) < near(other(side)) * 0.6;
    if ((weak || f.lead.hp < 20) && own && !f.ring?.planet) {
      if (order(f, own, unit(sub(f.pos, own.pos)))) continue;
    }
    if (f.ring?.planet && f.lead.hp < 20 && !near(other(side))) continue;
    if (f.with) {
      // slides round to a weak side, now and then
      if (Math.random() < 0.2) order(f, f.with.to, sideFor(f, f.with.to));
      continue;
    }
    const good = (o) => (o.v ? 12 - o.ships.length * 0.5 + B.fleets.filter((g) => g.side === side && (g.with?.to === o || g.plan?.to === o)).length * 9 : o.own ? 5 - o.hp * 0.04 : 8) - apart(o.pos, f.pos) * 0.5 + Math.random() * 3,
      to = [...B.fleets.filter((g) => g.side !== side), ...B.planets.filter((p) => p.own !== side)].sort((a, b) => good(b) - good(a))[0];
    if (to) order(f, to, Math.random() < 0.5 ? sideFor(f, to) : unit(add(unit(sub(f.pos, to.pos)), unit([Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]))));
  }
};

let plotted = 0;
const fight = (dt) => {
  if (!dt) return;
  if ((plotted += dt) > 2.5) {
    plotted = 0;
    if (!B.over) plot('them');
  }
  B.t += dt;
  for (const p of B.planets) p.pos = bodyAt(p, B.t);
  // whoever is being followed moves first
  const depth = (f, n = 0) => (f.with?.to.v && n < 6 ? depth(f.with.to, n + 1) + 1 : 0);
  for (const f of [...B.fleets].sort((a, b) => depth(a) - depth(b))) move(f, dt);
  for (const f of B.fleets) settleShips(f, dt);
  for (const f of [...B.fleets]) shoot(f, dt);
  guns(dt);
  // small ships come in along the road from home, unless an enemy lead is near it
  B.shut = {};
  for (const side of ['us', 'them']) {
    const at = gate(side);
    B.shut[side] = B.fleets.some((f) => f.side !== side && apart(f.pos, at) < 3.5);
    if (B.shut[side] || fleetsOf(side).reduce((n, f) => n + f.ships.length, 0) >= 26 || (B.due[side] -= dt) > 0) continue;
    B.due[side] = side === 'us' ? 4 : 5;
    enlist(side, { ...recruit([0, 0, 0]), pos: at });
  }
  for (const l of [B.shots, B.bursts]) for (const s of l) s.t += dt;
  B.shots = B.shots.filter((s) => s.t < 0.14);
  B.bursts = B.bursts.filter((s) => s.t < 0.6);
  if (B.over) return;
  const beaten = (side) => !fleetsOf(side).length || B.planets.every((p) => p.own === other(side));
  B.over = beaten('us') ? 'lost' : beaten('them') ? 'won' : undefined;
};

const BATTLE = {
  id: 'system',
  name: 'Inside a system',
  idea: 'Fleets circle the star at any tilt. The star and planets bend every course, and the only cost is time. A cone is open at the back, a cylinder is weak at both ends, and a sphere is the same all round. Planet guns miss anything over the poles.',
  try: 'Press on an enemy and drag to pick the side you come in from, all the way round to the back. To fly somewhere empty, click there, then drag the yellow dot up or down.',
};
