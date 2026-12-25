// ---------- a battle inside one system, where fleets fly anywhere. No page needed, so it can be run by itself.
// The system is a flat disc round its star: x is towards the enemy, y across, z up from the disc
const SMALL = { hp: 10, dmg: 1, speed: 3.8, range: 2.8 },
  FLAG = { hp: 70, dmg: 3, speed: 3, range: 3.2 },
  GUNS = [
    { name: 'low', hp: 40, dmg: 1.2 },
    { name: 'medium', hp: 80, dmg: 2.2 },
    { name: 'high', hp: 140, dmg: 3.6 },
  ],
  REACH_GUNS = 3.4, // how far a planet shoots
  EDGE = 14, // where the roads come in, and as far out as fleets go
  APART = 0.6; // between ships in a formation

let B; // the battle being fought

const PLANETS = [
    { name: 'I', R: 4, a: 1.75, own: '', level: 0 },
    { name: 'II', R: 6.8, a: 3.5, own: 'us', level: 1 },
    { name: 'III', R: 8.2, a: 0.2, own: 'them', level: 1 },
    { name: 'IV', R: 11.5, a: 4.9, own: '', level: 2 },
  ],
  SIZES = [
    ['us', 'First', 10, [-11.5, 0, 0]],
    ['us', 'Second', 8, [-10.5, 5, 0]],
    ['us', 'Third', 8, [-10.5, -5, 0]],
    ['them', 'Hammer', 9, [11.5, 0, 0]],
    ['them', 'Anvil', 7, [10.5, 5, 0]],
    ['them', 'Tongs', 7, [10.5, -5, 0]],
  ];
const gate = (side) => [side === 'us' ? -EDGE : EDGE, 0, 0],
  flat = (a) => [Math.cos(a), Math.sin(a), 0],
  angle = (v) => Math.atan2(v[1], v[0]),
  apart = (a, b) => len(sub(a, b)),
  fleetsOf = (side) => B.fleets.filter((f) => f.side === side),
  crew = (n, p) => Array.from({ length: n }, () => ({ hp: SMALL.hp, max: SMALL.hp, cd: Math.random(), pos: add(p, [Math.random() - 0.5, Math.random() - 0.5, 0]) }));

const engage = (how, sizes = SIZES) => {
  B = { how, t: 0, planets: [], fleets: [], shots: [], bursts: [], due: { us: 4, them: 4 }, cross: { us: 0, them: 0 } };
  B.planets = PLANETS.map((p) => ({ ...p, p: mul(flat(p.a), p.R), hp: p.own ? GUNS[p.level].hp : 0, hold: 0, cd: 0 }));
  for (const [side, name, n, at] of sizes) {
    const lead = { hp: FLAG.hp, max: FLAG.hp, cd: 0, pos: at, lead: true };
    B.fleets.push({ side, name, lead, ships: [lead, ...crew(n, at)], pos: at, goal: at, chase: null, face: side === 'us' ? 0 : Math.PI, home: at });
  }
  for (const f of B.fleets) {
    how.start?.(f);
    how.begin?.(f);
  }
  return B;
};

// ---------- where ships fly, as places ahead of their fleet (x), beside it (y) and above it (z)
const ball = (n, r = 0.55 * Math.cbrt(n)) =>
  Array.from({ length: n }, (_, k) => {
    const h = 1 - (2 * (k + 0.5)) / n,
      w = Math.sqrt(1 - h * h),
      a = k * 2.4 + B.t * 0.2;
    return [Math.cos(a) * w * r, Math.sin(a) * w * r, h * r];
  });
const SHAPES = {
  // it has no weak side, so a crossfire does nothing more to it
  ball: { name: 'Ball', round: true, at: ball },
  // two rows, one over the other
  wall: { name: 'Wall', at: (n) => Array.from({ length: n }, (_, k) => [0.6, ((k >> 1) - (Math.ceil(n / 2) - 1) / 2) * APART, (k % 2) * APART - APART / 2]) },
  // it is fast, hits hardest straight ahead, and shoots for the lead
  wedge: { name: 'Wedge', dash: 1.6, punch: 1.4, at: (n) => Array.from({ length: n }, (_, k) => [2 - Math.ceil(k / 2) * 0.5, Math.ceil(k / 2) * (k % 2 ? 1 : -1) * 0.32, (k % 3) * 0.3 - 0.3]) },
  claw: {
    name: 'Claw',
    at: (n) =>
      Array.from({ length: n }, (_, k) => {
        const a = ((k + 0.5) / n - 0.5) * 3.1,
          r = Math.max(2, n * 0.2);
        return [r * (1 - Math.cos(a)) * 1.5 + 0.4, Math.sin(a) * r * 1.15, (k % 2) * 0.5 - 0.25];
      }),
  },
};
const placed = (f, l) => {
  const c = Math.cos(f.face),
    s = Math.sin(f.face);
  return l.map(([x, y, z]) => [f.pos[0] + x * c - y * s, f.pos[1] + x * s + y * c, f.pos[2] + z]);
};
// the lead at the back, and the rest in a shape in front of it
const shaped = (f, shape, back = 1.1) => [placed(f, [[-back, 0, 0]])[0], ...placed(f, SHAPES[shape].at(f.ships.length - 1))];

// ---------- the ways a side can be arranged. Each says where the ships of a fleet fly and what you can order
const HOWS = [
  {
    id: 'loose',
    name: 'Loose',
    idea: 'Each lead has a ball of small ships round it, and goes wherever you click. This is the plainest one, to compare the others with.',
    try: 'Gang up on one fleet at a time, and hit it from two sides at once.',
    slots: (f) => shaped(f, 'ball', 0),
  },
  {
    id: 'shapes',
    name: 'Shapes',
    idea: 'Each fleet flies in a shape, and always turns to face the nearest enemy. A wall brings every gun to bear, a wedge breaks through, a claw closes round what it meets, and a ball has no weak side.',
    try: 'Pick a lead, then a shape. Meet Hammer with a claw while another fleet holds it in place.',
    start: (f) => (f.shape = f.side === 'us' ? 'ball' : pick(['wall', 'claw', 'wedge', 'ball'])),
    slots: (f) => shaped(f, f.shape),
    acts: Object.entries(SHAPES).map(([k, s]) => ({ name: s.name, on: (f) => f.shape === k, set: (f) => (f.shape = k) })),
    ai: (f) => Math.random() < 0.08 && (f.shape = pick(Object.keys(SHAPES))),
  },
  {
    id: 'spread',
    name: 'Tight or wide',
    idea: 'One choice for each lead: how far out its small ships fly. Tight is a fist that keeps the lead safe. Wide surrounds what it meets and covers more of the system, but leaves the lead bare.',
    try: 'Each beats another. Wide gets round the middle, tight punches through wide, and the middle outshoots tight.',
    start: (f) => (f.wide = 1),
    slots: (f) => {
      const n = f.ships.length - 1,
        r = [0.32, 0.6, 1.15][f.wide] * Math.cbrt(n),
        foe = f.wide === 2 && B.fleets.find((g) => g.side !== f.side && apart(g.pos, f.pos) < 6);
      // wide ships go right round what they meet
      if (foe) return [placed(f, [[-1.5, 0, 0]])[0], ...Array.from({ length: n }, (_, k) => add(foe.pos, [...flat(f.face + Math.PI + ((k + 0.5) / n - 0.5) * 6).slice(0, 2), (k % 3) * 0.3 - 0.3], 2.2))];
      return [f.wide === 2 ? placed(f, [[-2.2, 0, 0]])[0] : f.pos, ...placed(f, ball(n, r)).map((p) => [p[0], p[1], f.pos[2] + (p[2] - f.pos[2]) * (f.wide === 2 ? 0.45 : 1)])];
    },
    acts: ['Tight', 'Middle', 'Wide'].map((name, i) => ({ name, on: (f) => f.wide === i, set: (f) => (f.wide = i) })),
    ai: (f, { near, against }) => against && (f.wide = near > against * 1.3 ? 2 : near < against ? 0 : 1),
  },
  {
    id: 'net',
    name: 'Net',
    idea: 'Your leads are the corners of a net, and all the small ships string out along the lines between them. Anything caught inside is shot from every side. Stretch a line too far and it breaks.',
    try: 'Select all three and click Hammer. They come at it from three sides and draw the net round it.',
    slots: (f) => f.berths ?? shaped(f, 'ball', 0),
    before: () => {
      for (const side of ['us', 'them']) {
        const l = fleetsOf(side),
          lines = l.flatMap((f, i) => l.slice(i + 1).map((g) => ({ f, g, d: apart(f.pos, g.pos) }))).filter((o) => o.d < 12),
          crews = l.flatMap((f) => f.ships.slice(1).map((s) => ({ f, s }))),
          all = lines.reduce((n, o) => n + o.d, 0);
        for (const o of lines) o.side = side;
        B.lines = [...(B.lines ?? []).filter((o) => o.side !== side), ...lines];
        for (const f of l) f.berths = [f.pos];
        const spots = [];
        for (const o of lines) {
          const n = Math.max(1, Math.round((crews.length * o.d) / all));
          for (let k = 0; k < n; k++) spots.push([o, add(o.f.pos, sub(o.g.pos, o.f.pos), (k + 0.5) / n)]);
        }
        // a small ship on a line belongs to the nearer end, so each lead has its share
        for (const f of l) f.ships = [f.lead];
        crews.forEach(({ f, s }, k) => {
          const [o, p] = spots[k] ?? [null, null],
            g = o ? (apart(p, o.f.pos) < apart(p, o.g.pos) ? o.f : o.g) : l.includes(f) ? f : l[0];
          g.ships.push(s);
          g.berths.push(p ?? add(g.pos, flat(k * 2.4), 0.8));
        });
      }
    },
  },
  {
    id: 'orbits',
    name: 'Orbits',
    idea: 'Nothing stands still. A fleet is always going round something, strung out along its ring, and faster the closer in it is. You choose what to circle and how far out.',
    try: 'Click anywhere to circle the star at that distance, or click a planet to circle it. Drop inside a fleet to catch it up, and meet it head on by turning round.',
    start: (f) => Object.assign(f, { round: null, R: len(f.pos), dir: f.side === 'us' ? 1 : -1 }),
    move: (f, dt) => {
      const c = f.round ? f.round.p : [0, 0, 0],
        d = sub(f.pos, c),
        r = len(d),
        a = angle(d),
        v = f.round ? 2.6 : Math.min(3.6, 7.5 / Math.sqrt(Math.max(3, f.R)));
      if (Math.abs(r - f.R) > 2.5 && f.round) return fly(f, add(c, unit(d), f.R), FLAG.speed, dt);
      const to = r + Math.max(-1.6 * dt, Math.min(1.6 * dt, f.R - r));
      f.pos = add(c, flat(a + (f.dir * v * dt) / Math.max(1, r)), to);
      f.face = a + (f.dir * Math.PI) / 2;
      f.track = [...(f.track ?? []), f.pos].slice(-400);
    },
    order: (f, p, planet) => Object.assign(f, planet ? { round: planet, R: 2 } : { round: null, R: Math.max(2.5, Math.min(EDGE - 1, len(p))) }),
    slots: (f) => {
      const c = f.round ? f.round.p : [0, 0, 0],
        d = sub(f.pos, c),
        r = Math.max(1, len(d)),
        a = angle(d);
      return f.ships.map((_, k) => add(add(c, flat(a - (f.dir * Math.ceil(k / 2) * 0.5) / r), r), [0, 0, k ? (k % 2 ? 0.3 : -0.3) : 0]));
    },
    acts: [{ name: 'Turn round', set: (f) => (f.dir = -f.dir) }],
    ai: (f, { foe, against, near }) => {
      foe = fleetsOf(other(f.side)).sort((a, b) => a.ships.length - b.ships.length)[0];
      if (!foe || Math.random() > 0.4) return;
      if (f.lead.hp < 25 || near < against * 0.6) return Object.assign(f, { round: B.planets.find((p) => p.own === f.side) ?? null, R: 2 });
      Object.assign(f, foe.round ? { round: foe.round, R: 2.6 } : { round: null, R: Math.max(3, foe.R + (Math.random() - 0.5) * 2) });
      if (Math.random() < 0.15) f.dir = -f.dir;
    },
  },
  {
    id: 'wings',
    name: 'Three wings',
    idea: 'Both sides line up across the system: a left wing, a centre and a right wing, each a wall. A wing only goes forward or back in its own lane. Break through and it is free to turn on the others.',
    try: 'Hold with two wings and push with the third. New ships go to whichever wing you pick.',
    start: (f) => Object.assign(f, { lane: Math.sign(f.home[1]) * 5.5, name: f.side === 'us' ? ['Right', 'Centre', 'Left'][Math.sign(f.home[1]) + 1] : f.name }),
    slots: (f) => shaped(f, 'wall'),
    begin: (f) => {
      if (f.side === 'them') f.ships.push(...crew(2, f.pos));
      f.pos = [f.side === 'us' ? -7.5 : 7.5, f.lane, 0];
      f.goal = f.pos;
      for (const s of f.ships) s.pos = add(f.pos, sub(s.pos, f.home));
    },
    free: (f) => !B.fleets.some((g) => g.side !== f.side && g.lane === f.lane),
    order: (f, p) => (f.goal = HOWS.find((h) => h.id === 'wings').free(f) ? p : [p[0], f.lane, 0]),
    acts: [
      { name: 'Push', set: (f) => (f.goal = [10, f.lane, 0]) },
      { name: 'Hold', set: (f) => (f.goal = f.pos) },
      { name: 'Fall back', set: (f) => (f.goal = [-11, f.lane, 0]) },
    ],
    joins: (l, chosen) => (l[0].side === 'us' ? l.find((f) => chosen?.has(f)) : l.reduce((a, b) => (b.ships.length > a.ships.length ? b : a))),
    ai: (f, { near, against, foe }) => {
      if (HOWS.find((h) => h.id === 'wings').free(f)) return foe && (f.goal = foe.pos);
      const g = B.fleets.find((g) => g.side !== f.side && g.lane === f.lane),
        k = f.ships.length / g.ships.length;
      if (Math.random() < 0.25) f.goal = [k > 1 || (B.t > 25 && k > 0.8) ? g.pos[0] : f.side === 'us' ? Math.max(-11, f.pos[0] - (near < against ? 3 : 0)) : Math.min(11, f.pos[0] + (near < against ? 3 : 0)), f.lane, 0];
    },
  },
  {
    id: 'height',
    name: 'High and low',
    idea: 'A fleet can fly over the disc, on it, or under it. Planets only shoot what is near them, so high and low go round their guns. A fleet hit from above and below is caught in a crossfire.',
    try: 'Send one fleet high and one low at the same enemy, and they close on it from both sides.',
    start: (f) => (f.high = 0),
    slots: (f) => shaped(f, 'ball', 0),
    // they come in to shooting distance once they are over what they were sent to
    level: (f) => (f.chase ? Math.max(-1, Math.min(1, f.high)) * Math.min(4, 1.9 + apart([f.pos[0], f.pos[1], 0], [f.goal[0], f.goal[1], 0]) * 0.8) + (f.chase.pos ?? f.chase.p)[2] : f.high * 4),
    acts: [
      ['High', 1],
      ['On the disc', 0],
      ['Low', -1],
    ].map(([name, z]) => ({ name, on: (f) => f.high === z, set: (f) => (f.high = z) })),
    ai: (f) => Math.random() < 0.06 && (f.high = pick([-1, 0, 1])),
  },
];

// ---------- orders
const order = (list, p, on) => {
  list.forEach((f, i) => {
    f.chase = null;
    if (B.how.order) return B.how.order(f, p, on?.own !== undefined ? on : null);
    if (on) f.chase = on;
    // several sent to one thing come at it from different sides
    f.turnBy = on && list.length > 1 ? (i - (list.length - 1) / 2) * (list.length === 2 ? 2.6 : 1.8) : 0;
    const d = Math.max(1, len(p) / (EDGE - 0.5)),
      c = (i - (list.length - 1) / 2) * 3,
      a = angle(sub(p, f.pos)) + Math.PI / 2;
    f.goal = on || list.length === 1 ? mul(p, 1 / d) : add(mul(p, 1 / d), flat(a), c);
  });
};
const fly = (f, to, speed, dt) => {
  const d = sub(to, f.pos),
    l = len(d);
  f.pos = l <= speed * dt ? to : add(f.pos, d, (speed * dt) / l);
};
const turned = (from, to, by) => {
  const d = ((to - from + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return from + Math.max(-by, Math.min(by, d));
};
const nearestFoe = (f) => B.fleets.filter((g) => g.side !== f.side).sort((a, b) => apart(a.pos, f.pos) - apart(b.pos, f.pos))[0];

const move = (f, dt) => {
  if (B.how.move) return B.how.move(f, dt);
  if (f.chase && (f.chase.ships ? !B.fleets.includes(f.chase) : f.chase.own === f.side)) {
    f.chase = null;
    f.goal = f.pos;
  }
  const foe = nearestFoe(f),
    d = foe ? apart(foe.pos, f.pos) : 99;
  if (f.chase) {
    const to = f.chase.ships ? f.chase.pos : f.chase.p;
    // where it came from decides which side it attacks
    if (f.near !== f.chase) Object.assign(f, { near: f.chase, attackFrom: angle(sub(f.pos, to)) + f.turnBy, gap: 2.4 });
    // and it closes in until its ships are shooting
    f.gap = f.hot > B.t - 1.5 || d > 5 ? f.gap : Math.max(0.3, f.gap - 0.8 * dt);
    f.goal = add([to[0], to[1], 0], flat(f.attackFrom), B.how.level && f.high ? 0.4 : f.gap);
  }
  const z = B.how.level ? B.how.level(f) : 0;
  fly(f, [f.goal[0], f.goal[1], z], FLAG.speed * (SHAPES[f.shape]?.dash ?? (d < 4.5 ? 0.5 : 1)), dt);
  const look = d < 8 ? sub(foe.pos, f.pos) : apart(f.goal, f.pos) > 0.5 ? sub(f.goal, f.pos) : null;
  if (look) f.face = turned(f.face, angle(look), 1.6 * dt);
};

// ---------- shooting. A ship hit from two opposite sides within a second takes far more
const strike = (s, f, n, from) => {
  const v = unit(sub(from, s.pos)),
    cross = s.from && B.t - s.when < 1 && dot(v, s.from) < -0.25 && !SHAPES[f.shape]?.round;
  Object.assign(s, { from: cross ? s.from : v, when: B.t });
  if (cross) {
    n *= 1.9;
    B.cross[f.side]++;
  }
  s.hp -= n;
  if (s.hp > 0 || !f.ships.includes(s)) return cross;
  f.ships.splice(f.ships.indexOf(s), 1);
  B.bursts.push({ p: s.pos, t: 0, side: f.side, big: s.lead });
  if (s.lead) {
    // its small ships go to the nearest lead left
    B.fleets.splice(B.fleets.indexOf(f), 1);
    for (const x of f.ships) enlist(f.side, x);
    f.ships = [];
  }
  return cross;
};
const enlist = (side, s, chosen) => {
  const l = fleetsOf(side);
  if (!l.length) return;
  (B.how.joins?.(l, chosen) ?? l.reduce((a, b) => (apart(b.pos, s.pos) + b.ships.length * 0.6 < apart(a.pos, s.pos) + a.ships.length * 0.6 ? b : a))).ships.push(s);
};

const guns = (dt) => {
  for (const p of B.planets) {
    const near = B.fleets.filter((f) => apart(f.lead.pos, p.p) < 4.5),
      sides = new Set(near.map((f) => f.side)),
      taker = sides.size === 1 ? [...sides][0] : '';
    if (taker && taker !== p.own && p.hp <= 0) {
      p.hold += dt / 3;
      p.taker = taker;
      if (p.hold >= 1) Object.assign(p, { own: taker, hold: 0, hp: 4 });
      continue;
    }
    p.hold = Math.max(0, p.hold - dt);
    if (!p.own) continue;
    const { hp, dmg } = GUNS[p.level],
      on = B.fleets.filter((f) => f.side !== p.own).flatMap((f) => f.ships.filter((s) => apart(s.pos, p.p) < REACH_GUNS).map((s) => [s, f]));
    if (!on.length) p.hp = Math.min(hp, p.hp + (hp / 30) * dt);
    else if (p.hp > 0 && (p.cd -= dt) <= 0) {
      const [s, f] = pick(on);
      p.cd = 0.35;
      B.shots.push({ a: p.p, b: s.pos, side: p.own, t: 0, cross: strike(s, f, dmg, p.p) });
    }
  }
};

const shoot = (f, foes, dt) => {
  for (const s of f.ships) {
    if ((s.cd -= dt) > 0) continue;
    s.foe = null;
    const { range, dmg } = s.lead ? FLAG : SMALL,
      all = foes.map((o) => [o, apart(o[0].pos, s.pos)]),
      seen = all.filter(([, d]) => d < range);
    if (seen.length) f.hot = B.t;
    // small ships lean out of their place towards an enemy just out of reach
    else if (!s.lead) s.foe = all.filter(([, d]) => d < 5).sort((a, b) => a[1] - b[1])[0]?.[0][0];
    if (seen.length) {
      let [[t, g]] = seen.sort((a, b) => a[1] - b[1])[Math.floor(Math.random() * Math.min(3, seen.length))];
      const lead = SHAPES[f.shape]?.dash && Math.random() < 0.6 && seen.find(([[t]]) => t.lead)?.[0];
      if (lead) [t, g] = lead;
      if (t.hp <= 0) continue;
      const ahead = dot(unit(sub(t.pos, s.pos)), flat(f.face)) > 0.8;
      s.cd = 0.8 + Math.random() * 0.4;
      B.shots.push({ a: s.pos, b: t.pos, side: f.side, t: 0, cross: strike(t, g, dmg * ((ahead && SHAPES[f.shape]?.punch) || 1), s.pos) });
      continue;
    }
    const p = B.planets.find((p) => p.own && p.own !== f.side && p.hp > 0 && apart(p.p, s.pos) < range + 0.4);
    if (!p) continue;
    s.cd = 0.8 + Math.random() * 0.4;
    p.hp -= dmg;
    B.shots.push({ a: s.pos, b: p.p, side: f.side, t: 0 });
  }
};

// ---------- what the enemy does: closes with whatever is weakest near it, together with a friend if it can
const plot = (side) => {
  const mine = fleetsOf(side);
  let joint = null;
  for (const f of mine) {
    const foe = nearestFoe(f),
      sum = (s) => B.fleets.filter((g) => g.side === s && apart(g.pos, f.pos) < 6.5).reduce((n, g) => n + g.ships.length + 4, 0),
      near = sum(side),
      against = sum(other(side));
    const seen = { foe, near, against };
    B.how.ai?.(f, seen);
    if (B.how.order || !foe) continue;
    if (against && (near < against * 0.6 || f.lead.hp < 18)) {
      const safe = B.planets.filter((p) => p.own === side && p.hp > 20).sort((a, b) => apart(a.p, f.pos) - apart(b.p, f.pos))[0];
      order([f], safe ? safe.p : gate(side));
      continue;
    }
    if (f.chase && Math.random() > 0.15) continue;
    if (B.t < 6 && side === 'them') continue;
    const worth = (o) => (o.ships ? 14 - o.ships.length * 0.5 : o.own ? 7 - o.hp * 0.04 : 9) - apart(o.pos ?? o.p, f.pos) * 0.7 + Math.random() * 3,
      to = joint && Math.random() < 0.8 ? joint : [...B.fleets.filter((g) => g.side !== side), ...B.planets.filter((p) => p.own !== side)].sort((a, b) => worth(b) - worth(a))[0];
    if (to.ships) joint = to;
    order([f], to.pos ?? to.p, to);
  }
};

let plotted = 0;
const fight = (dt, chosen) => {
  B.t += dt;
  if ((plotted += dt) > 1) {
    plotted = 0;
    if (!B.over) plot('them');
  }
  for (const f of B.fleets) move(f, dt);
  B.how.before?.();
  for (const f of B.fleets) {
    const to = B.how.slots(f);
    f.ships.forEach((s, k) => {
      let at = to[k] ?? f.pos;
      if (s.foe?.hp > 0) at = add(at, unit(sub(s.foe.pos, at)), 1.5);
      const d = sub(at, s.pos),
        l = len(d),
        go = Math.min(l, (s.lead ? FLAG.speed * 1.3 : SMALL.speed * (B.how.move ? 1.3 : 1)) * dt, l * 5 * dt + 0.2 * dt);
      if (l > 1e-6) s.pos = add(s.pos, d, go / l);
    });
  }
  const ships = Object.fromEntries(['us', 'them'].map((side) => [side, fleetsOf(side).flatMap((f) => f.ships.map((s) => [s, f]))]));
  for (const f of [...B.fleets]) shoot(f, ships[other(f.side)], dt);
  guns(dt);
  // small ships come in along the road from home, unless an enemy lead sits on it
  for (const side of ['us', 'them']) {
    const at = gate(side),
      full = (side === 'us' ? 24 : 20) + 3 * B.planets.filter((p) => p.own === side).length;
    B.shut = { ...B.shut, [side]: B.fleets.some((f) => f.side !== side && apart(f.pos, at) < 3.5) };
    if (B.shut[side] || ships[side].length >= full || (B.due[side] -= dt) > 0) continue;
    B.due[side] = side === 'us' ? 3 : 4.5;
    enlist(side, crew(1, at)[0], side === 'us' ? chosen : null);
  }
  for (const l of [B.shots, B.bursts]) for (const s of l) s.t += dt;
  B.shots = B.shots.filter((s) => s.t < 0.14);
  B.bursts = B.bursts.filter((s) => s.t < 0.6);
  if (B.over) return;
  const beaten = (side) => !fleetsOf(side).length || B.planets.every((p) => p.own === other(side));
  B.over = beaten('us') ? 'lost' : beaten('them') ? 'won' : undefined;
};
