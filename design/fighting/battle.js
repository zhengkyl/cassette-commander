// ---------- a battle inside one system, in every direction. No page needed, so it can be run by itself.
// The star is at the middle and its planets go round it on a level disc, but fleets go round it any way at all.
// Going round is free. Changing course costs fuel, which is counted in the speed it changes
const SMALL = { hp: 10, dmg: 1, range: 4 },
  FLAG = { hp: 70, dmg: 3, range: 4.2 },
  GUNS = [
    { name: 'low', hp: 40, dmg: 1.2, belt: 0.35 },
    { name: 'medium', hp: 80, dmg: 2.2, belt: 0.6 },
    { name: 'high', hp: 140, dmg: 3.6, belt: 0.9 },
  ],
  REACH_GUNS = 3.6, // how far a planet shoots
  GAP = 2.7, // how far off a fleet stays from what it attacks
  EDGE = 14, // where the roads come in
  TANK = 10, // fuel
  PULL = 14, // of the star
  CRUISE = 3, // the speed of a fleet where there is no gravity
  TICK = 0.1; // between points on a course

let B; // the battle being fought

const tilted = (a, by) => [Math.sin(by) * Math.cos(a), Math.sin(by) * Math.sin(a), Math.cos(by)],
  PLANETS = [
    { name: 'I', R: 4, a: 1.75, own: '', level: 0, pull: 2, axis: tilted(1, 0.5) },
    { name: 'II', R: 6.8, a: 3.5, own: 'us', level: 1, pull: 3.4, axis: tilted(2.6, 1.1) },
    { name: 'III', R: 8.4, a: 0.2, own: 'them', level: 1, pull: 3.4, axis: tilted(4.4, 1.2) },
    { name: 'IV', R: 11.5, a: 4.9, own: '', level: 2, pull: 5.5, axis: tilted(0.4, 0.8) },
  ],
  SIZES = [
    ['us', 'First', 10, 3.14, 11, 0],
    ['us', 'Second', 8, 2.75, 10, 0.5],
    ['us', 'Third', 8, 3.55, 10, -0.5],
    ['them', 'Hammer', 9, 0, 11, 0],
    ['them', 'Anvil', 7, 0.4, 10, -0.5],
    ['them', 'Tongs', 8, -0.4, 10, 0.5],
  ];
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

const engage = (how) => {
  B = { how, rules: how.rules, t: 0, planets: [], fleets: [], shots: [], bursts: [], due: { us: 4, them: 6 } };
  B.planets = PLANETS.map((p) => ({ ...p, turn: B.rules.gravity ? Math.sqrt(PULL / p.R ** 3) : 0, hp: p.own ? GUNS[p.level].hp : 0, hold: 0, cd: 0 }));
  for (const p of B.planets) p.pos = bodyAt(p, 0);
  for (const [side, name, n, a, R, lean] of SIZES) {
    const pos = add(mul(flat(a), R * Math.cos(lean)), [0, 0, R * Math.sin(lean)]),
      lead = { hp: FLAG.hp, max: FLAG.hp, cd: 0, off: [0, 0, 0], lead: true },
      ahead = square(unit(pos), cross([0, 0, 1], pos)),
      f = { side, name, lead, pos, v: [0, 0, 0], fuel: TANK, shape: 'sphere', axis: ahead, u: unit(pos), plan: null, with: null, round: null, stay: true, thrifty: false };
    if (B.rules.gravity) f.v = mul(ahead, Math.sqrt(PULL / R));
    f.ships = [lead, ...Array.from({ length: n - (side === 'them' ? (how.fewer ?? 0) : 0) }, () => recruit([0, 0, 0]))];
    if (B.rules.shapes && side === 'them') f.shape = { Hammer: 'cone', Anvil: 'cylinder', Tongs: 'sphere' }[name];
    B.fleets.push(f);
    settleShips(f, 99);
  }
  return B;
};
const recruit = (off) => ({ hp: SMALL.hp, max: SMALL.hp, cd: Math.random(), off });

// ---------- gravity
const bodyAt = (p, t) => mul(flat(p.a + p.turn * t), p.R),
  bodySpeed = (p) => mul(cross([0, 0, 1], p.pos), p.turn);
const pullAt = (pos, t) => {
  const r = len(pos);
  let a = mul(pos, -PULL / (r * r + 0.5) ** 1.5);
  for (const p of B.planets) {
    const d = sub(bodyAt(p, t), pos);
    a = add(a, d, p.pull / (dot(d, d) + 0.3) ** 1.5);
  }
  return a;
};
const drift = (pos, v, t, dt) => {
  const half = add(v, pullAt(pos, t), dt / 2),
    to = add(pos, half, dt);
  return [to, add(half, pullAt(to, t + dt), dt / 2)];
};
// where something will be, at every tick from now, if nobody touches it
const track = (o, n) => {
  if (o.R) return Array.from({ length: n + 1 }, (_, i) => bodyAt(o, B.t + i * TICK));
  if (o.with) {
    const { to, rel } = o.with;
    return track(to, n).map((p) => add(p, rel));
  }
  if (o.round) return Array.from({ length: n + 1 }, (_, i) => roundAt(o.round, B.t + i * TICK));
  if (!o.v) return Array(n + 1).fill(o.pos);
  if (!B.rules.gravity) return Array.from({ length: n + 1 }, () => o.pos);
  const l = [];
  coast(o.pos, o.v, n, l);
  return l;
};
const roundAt = ({ planet, n, u, R, w, t0 }, t) => {
  const a = w * (t - t0),
    c = bodyAt(planet, t);
  return add(add(c, u, Math.cos(a) * R), cross(n, u), Math.sin(a) * R);
};

// ---------- courses. One burn now, then falling freely until it gets there
const LONGEST = 13;
// where the planets will be at every tick from now
let sky = { t: -1 };
const chart = () => {
  if (sky.t === B.t && sky.of === B) return sky.at;
  sky = { t: B.t, of: B, at: Array.from({ length: LONGEST / TICK + 3 }, (_, i) => B.planets.flatMap((p) => [...bodyAt(p, B.t + i * TICK), p.pull])) };
  return sky.at;
};
// falls for n ticks, and says where that ends and how fast. This runs thousands of times for one course, so it is written out in full
const coast = (pos, v0, n, path) => {
  const at = chart();
  let [x, y, z] = pos,
    [u, v, w] = v0,
    ax, ay, az;
  const pull = (i) => {
    const r = -PULL / (x * x + y * y + z * z + 0.5) ** 1.5,
      sky = at[i];
    ax = x * r;
    ay = y * r;
    az = z * r;
    for (let k = 0; k < sky.length; k += 4) {
      const [dx, dy, dz] = [sky[k] - x, sky[k + 1] - y, sky[k + 2] - z],
        q = sky[k + 3] / (dx * dx + dy * dy + dz * dz + 0.3) ** 1.5;
      ax += dx * q;
      ay += dy * q;
      az += dz * q;
    }
  };
  pull(0);
  path?.push(pos);
  for (let i = 1; i <= n; i++) {
    u += (ax * TICK) / 2;
    v += (ay * TICK) / 2;
    w += (az * TICK) / 2;
    x += u * TICK;
    y += v * TICK;
    z += w * TICK;
    pull(i);
    u += (ax * TICK) / 2;
    v += (ay * TICK) / 2;
    w += (az * TICK) / 2;
    path?.push([x, y, z]);
  }
  return [[x, y, z], [u, v, w]];
};
// the speed to leave with to be at a place after n ticks, starting from a guess
const aim = (pos, guess, goal, n, tries = 6) => {
  let v = guess;
  for (let k = 0; k < tries; k++) {
    const end = coast(pos, v, n)[0],
      miss = sub(goal, end);
    if (len(miss) < 0.05) return v;
    const e = 0.01,
      J = [0, 1, 2].map((i) => {
        const w = [...v];
        w[i] += e;
        return mul(sub(coast(pos, w, n)[0], end), 1 / e);
      }),
      det = dot(J[0], cross(J[1], J[2]));
    if (Math.abs(det) < 1e-6) return null;
    const by = [dot(miss, cross(J[1], J[2])) / det, dot(J[0], cross(miss, J[2])) / det, dot(J[0], cross(J[1], miss)) / det],
      l = len(by);
    v = add(v, by, l > 2.5 ? 2.5 / l : 1);
    if (len(v) > 14) return null;
  }
  return apart(coast(pos, v, n)[0], goal) < 0.3 ? v : null;
};
// the best course to one side of something: the fuel it takes against the time. Swings past planets are tried too
const course = (f, to, dir, times = [2.5, 3.5, 4.5, 6, 8, 10, 13]) => {
  const N = Math.round(LONGEST / TICK),
    there = track(to, N + 1),
    left = f.fuel,
    near = to.R && to.own === f.side ? 2 : to.v || to.R ? GAP : 0;
  let best = null;
  for (const T of times) {
    const n = Math.round(T / TICK),
      goal = add(there[n], dir, near),
      straight = mul(sub(goal, f.pos), 1 / T),
      guesses = [straight, f.v];
    if (T >= 6) for (const p of B.planets) if (p !== to) guesses.push(mul(sub(bodyAt(p, B.t + T * 0.45), f.pos), 1 / (T * 0.45)));
    for (const g of guesses) {
      const v0 = aim(f.pos, g, goal, n);
      if (!v0) continue;
      const burn = apart(v0, f.v);
      if (burn > left) continue;
      const path = [],
        [, v] = coast(f.pos, v0, n, path),
        match = f.stay || !(to.v || (to.R && to.own !== f.side)) ? apart(v, mul(sub(there[n + 1], there[n]), 1 / TICK)) : 0,
        cost = burn + match,
        // through the star, or through the middle of what it is going to
        bad = path.some((p) => len(p) < 1.7) || path.some((p) => len(p) > 19),
        early = (to.v || to.R) && path.slice(0, -8).some((p, i) => apart(p, there[i]) < 1.8) ? 1.5 : 0;
      if (bad || cost > left) continue;
      const score = cost + early + T * (f.thrifty ? 0.12 : 0.75);
      if (!best || score < best.score) best = { score, v0, path, T, cost, to, dir, near, past: B.planets.find((p) => p !== to && path.some((q, i) => i > 5 && i < n - 8 && apart(q, bodyAt(p, B.t + i * TICK)) < 2)) };
    }
  }
  return best;
};

const spend = (f, n) => (f.fuel = B.rules.gravity ? Math.max(0, f.fuel - n) : TANK);
// a fleet that changes course takes along whoever is on it and has the fuel, and shakes off the rest
const burn = (f, v) => {
  const by = apart(v, f.v);
  spend(f, by);
  f.v = v;
  for (const g of B.fleets) {
    if (g.with?.to !== f) continue;
    if (g.fuel > by) spend(g, by);
    else loosen(g);
  }
};
const loosen = (f) => {
  f.with = f.round = null;
  f.idle = 0;
};
// keep beside something. If that is itself keeping beside this fleet, however far round, it lets go
const letGo = (f, to) => {
  for (let g = to; g.with; g = g.with.to) if (g.with.to === f) return loosen(g);
};
const keep = (f, to, want) => {
  letGo(f, to);
  Object.assign(f, { with: { to, rel: sub(f.pos, to.pos), want }, round: null, plan: null });
};
// go to one side of a fleet or a planet, or to a place, {pos}
const order = (f, to, dir, planned) => {
  const on = f.with?.to === to;
  if (!on && to.with?.to !== f && !B.rules.gravity) {
    loosen(f);
    letGo(f, to);
    f.plan = { to, dir };
    return true;
  }
  if (on || ((to.v || (to.R && to.own !== f.side)) && apart(to.pos, f.pos) < GAP + 1.2)) {
    // it is there already, so it slides round to the side it was sent to
    if (on) f.with.want = dir;
    else keep(f, to, dir);
    spend(f, 0.8);
    return true;
  }
  const c = planned ?? course(f, to, dir);
  if (!c) return false;
  loosen(f);
  burn(f, c.v0);
  f.plan = { ...c, at: B.t + c.T, since: B.t };
  return true;
};

// courses for several fleets at once, that get there at the same moment if they can
const courses = (list, to, dirs) => {
  const all = list.map((f, i) => (f.with?.to === to ? null : course(f, to, dirs[i]))),
    last = Math.max(0, ...all.map((c) => c?.T ?? 0));
  return all.map((c, i) => (c && c.T < last ? (course(list[i], to, dirs[i], [last]) ?? c) : c));
};
const sendAll = (list, to, dirs) => {
  const all = B.rules.gravity ? courses(list, to, dirs) : [];
  list.forEach((f, i) => order(f, to, dirs[i], all[i]));
};

const arrive = (f) => {
  const { to, dir } = f.plan;
  f.plan = null;
  if (!to.v && !to.R) return settle(f);
  if (to.R && to.own === f.side) {
    const rel = sub(f.pos, to.pos),
      u = unit(rel),
      R = 2,
      ahead = square(u, B.rules.gravity ? sub(f.v, bodySpeed(to)) : cross([0, 0, 1], u)),
      w = B.rules.gravity ? 1.1 : 0.5;
    f.round = { planet: to, n: cross(u, ahead), u, R, w, t0: B.t };
    spend(f, 0.5);
    return;
  }
  if (!f.stay && B.rules.gravity) return (f.idle = 0);
  if (B.rules.gravity) spend(f, apart(f.v, to.R ? bodySpeed(to) : to.v));
  keep(f, to, dir);
};
// on to a circle round the star
const settle = (f) => {
  if (!B.rules.gravity) return;
  const r = len(f.pos),
    // from too far out or too close in, it comes back a little as well
    back = r > 14.5 ? -0.8 : r < 2.6 ? 1.2 : 0;
  burn(f, add(mul(square(unit(f.pos), f.v), Math.sqrt(PULL / r)), unit(f.pos), back));
  f.idle = -4;
};

const move = (f, dt) => {
  const { gravity } = B.rules;
  if (f.with && !(f.with.to.R ? f.with.to.own !== f.side : B.fleets.includes(f.with.to))) loosen(f);
  if (f.with) {
    const { to, rel, want } = f.with,
      d = towards(unit(rel), want, 0.8 * dt);
    f.with.rel = mul(d, len(rel) + Math.max(-2 * dt, Math.min(2 * dt, GAP - len(rel))));
    f.pos = add(to.pos, f.with.rel);
    f.v = to.R ? bodySpeed(to) : to.v;
    // keeping still beside a planet is a burn that never ends
    if (to.R && gravity) {
      spend(f, 0.35 * dt);
      if (!f.fuel) loosen(f);
    }
    return;
  }
  if (f.round) {
    const was = f.pos;
    f.pos = roundAt(f.round, B.t);
    f.v = mul(sub(f.pos, was), 1 / Math.max(dt, 1e-3));
    if (f.round.planet.own === f.side) f.fuel = Math.min(TANK, f.fuel + 1.2 * dt);
    else loosen(f);
    return;
  }
  if (f.plan && (f.plan.to.R || !f.plan.to.v || B.fleets.includes(f.plan.to))) {
    const { to, dir, near, at } = f.plan;
    if (!gravity) {
      // round the outside to the side it wants, then in
      const near = to.R && to.own === f.side ? 2 : to.v || to.R ? GAP : 0,
        rel = sub(f.pos, to.pos),
        way = near && between(unit(rel), dir) > 0.3 ? mul(towards(unit(rel), dir, 0.7), Math.max(4.6, len(rel) * 0.8)) : mul(dir, near),
        d = sub(add(to.pos, way), f.pos),
        l = len(d);
      f.v = mul(d, Math.min(CRUISE, l * 4) / Math.max(l, 1e-6));
      f.pos = add(f.pos, f.v, dt);
      if (apart(f.pos, add(to.pos, dir, near)) < 0.25) {
        f.v = [0, 0, 0];
        arrive(f);
      }
      return;
    }
    if (B.t >= at) return arrive(f);
    // small burns on the way, to meet something that changed course
    if (B.t - f.plan.since > 0.5 && at - B.t > 0.4) {
      f.plan.since = B.t;
      const n = Math.round((at - B.t) / TICK),
        v = aim(f.pos, f.v, add(track(to, n)[n], dir, near), n, 4);
      if (v && apart(v, f.v) < f.fuel) {
        if (apart(v, f.v) > 0.03) burn(f, v);
        coast(f.pos, v, n, (f.plan.path = []));
      } else if (apart(track(to, n)[n], f.plan.path.at(-1)) > 6) f.plan = null;
    }
  } else f.plan = null;
  if (!gravity) return void (f.v = [0, 0, 0]);
  [f.pos, f.v] = drift(f.pos, f.v, B.t, dt);
  f.fuel = Math.min(TANK, f.fuel + 0.12 * dt);
  f.idle = (f.idle ?? 0) + dt;
  // left alone it goes back to circling the star, so that it neither falls in nor flies off
  if (!f.plan && f.idle > 2.5) settle(f);
  if ((len(f.pos) < 1.9 || len(f.pos) > 18) && f.idle > -3) {
    f.plan = null;
    settle(f);
  }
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
    hit: (a) => (Math.abs(a - Math.PI / 2) < 0.75 ? 1.24 : 0.5),
    take: (a) => (Math.abs(a - Math.PI / 2) < 0.75 ? 0.81 : 2.2),
    weak: [1, -1],
  },
};
// flies its ships into their places, and turns the shape to face the nearest enemy, but slowly
const settleShips = (f, dt) => {
  const foe = nearestFoe(f);
  if (B.rules.shapes && foe && apart(foe.pos, f.pos) < 11) {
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
const nearestFoe = (f) => B.fleets.filter((g) => g.side !== f.side).sort((a, b) => apart(a.pos, f.pos) - apart(b.pos, f.pos))[0];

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
  if (!B.rules.shapes) return 1;
  const d = unit(sub(g.pos, f.pos));
  return SHAPES[f.shape].hit(between(f.axis, d)) * SHAPES[g.shape].take(between(g.axis, mul(d, -1)));
};
const open = (p, pos) => B.rules.belts && Math.abs(Math.asin(dot(unit(sub(pos, p.pos)), p.axis))) > GUNS[p.level].belt; // over a pole, out of its guns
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
  if (o.R) return B.rules.belts && o.own ? [o.axis, mul(o.axis, -1)] : [];
  return B.rules.shapes ? SHAPES[o.shape].weak.map((k) => mul(o.axis, k)) : [];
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
    if ((weak || f.lead.hp < 20 || (B.rules.gravity && f.fuel < 2.5)) && own && !f.round) {
      if (order(f, own, unit(sub(f.pos, own.pos)))) continue;
    }
    if (f.round && (f.fuel < TANK * 0.8 || f.lead.hp < 20) && !near(other(side))) continue;
    if (f.with) {
      // slides round to a weak side, now and then
      if (Math.random() < 0.2) order(f, f.with.to, sideFor(f, f.with.to));
      continue;
    }
    const good = (o) => (o.v ? 12 - o.ships.length * 0.5 + B.fleets.filter((g) => g.side === side && (g.with?.to === o || g.plan?.to === o)).length * 9 : o.own ? 5 - o.hp * 0.04 : 8) - apart(o.pos, f.pos) * 0.5 + Math.random() * 3,
      to = [...B.fleets.filter((g) => g.side !== side), ...B.planets.filter((p) => p.own !== side)].sort((a, b) => good(b) - good(a))[0];
    if (to) order(f, to, Math.random() < 0.5 ? sideFor(f, to) : unit(sub(f.pos, to.pos)));
  }
};

let plotted = 0;
const fight = (dt) => {
  if (!dt) return;
  B.t += dt;
  for (const p of B.planets) p.pos = bodyAt(p, B.t);
  if ((plotted += dt) > 2.5) {
    plotted = 0;
    if (!B.over) plot('them');
  }
  // whoever is being followed moves first
  const depth = (f, n = 0) => (f.with?.to.v && n < 6 ? depth(f.with.to, n + 1) + 1 : 0);
  for (const f of [...B.fleets].sort((a, b) => depth(a) - depth(b))) move(f, dt);
  for (const f of B.fleets) settleShips(f, dt);
  for (const f of [...B.fleets]) shoot(f, dt);
  guns(dt);
  // small ships come in along the road from home, with fuel, unless an enemy lead is near it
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

const HOWS = [
  {
    id: 'both',
    name: 'Everything',
    rules: { gravity: true, shapes: true, belts: true },
    idea: 'Fleets fall round the star for free and only burn fuel to change course. Each flies in a shape with a weak side, and planets have guns round the middle but none over the poles.',
    try: 'Press on an enemy and drag to choose the side you come in from, all the way round to the back. The hatched patch is where it is weak. Circle a planet of yours to refuel.',
  },
  {
    id: 'gravity',
    name: 'Gravity only',
    rules: { gravity: true },
    idea: 'No shapes here, just moving. The yellow line is your course: one burn now, then falling freely past the star and the planets. You also pay to stop at the other end.',
    try: 'Point at things to see what a course costs. Save fuel takes longer ones, and swings past a planet when that helps. Fly past skips the stop, so it is cheaper but you only get a moment to shoot.',
  },
  {
    id: 'shapes',
    name: 'Shapes only',
    rules: { shapes: true, belts: true },
    fewer: 1, // ships in each enemy fleet, since they cannot be caught short of fuel here
    idea: 'No gravity here, so fleets can hold still. A cone is strong at its tip and open at the back. A cylinder is strong all round its sides and weak at both ends. A sphere has no weak side and no strong one.',
    try: 'A shape turns to face you, but slowly. Hold its attention with one fleet and send another round to the weak side.',
  },
];
