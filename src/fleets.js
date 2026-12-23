// ---------- the fleets: 3 a side, each 3 squadrons of 4 ships
const FLEETS = [
  ['First Fleet', 'us', 'p0-1'],
  ['Second Fleet', 'us', 'p1-0'],
  ['Third Fleet', 'us', 'p2-1'],
  ['Hammer', 'them', 'p11-1'],
  ['Anvil', 'them', 'p12-1'],
  ['Tongs', 'them', 'p13-0'],
].map(([name, side, at], id) => ({ id, name, side, at }));
const SQUADS = [
  'Ash',
  'Birch',
  'Cedar',
  'Dawn',
  'Ember',
  'Frost',
  'Gale',
  'Harbour',
  'Isle',
  'Slag',
  'Flint',
  'Coke',
  'Rivet',
  'Forge',
  'Bellows',
  'Tine',
  'Wedge',
  'Burr',
];
const NAMES =
  'Resolute Dauntless Halcyon Swift Argus Tamar Bellona Curlew Merlin Osprey Petrel Sandpiper Alcyone Thunderer Hermes Orion Minotaur Achilles Ajax Defiance Prudent Vanguard Zealous Goliath Audacious Majestic Theseus Leander Culloden Swiftsure Spartan Euryalus Naiad Phoebe Sirius Pickle Adder Badger Cutter Drover Edge Furnace Grapnel Hatchet Ingot Jackal Kiln Lathe Mallet Nail Ore Pike Quench Rasp Spike Tack Umber Vise Welder Axle Bolt Clamp Drill Etcher File Gouge Hasp Iron Jig Knurl Latch Mortar'.split(
    ' ',
  );
const SPOT = [
    [0.42, 0, 0],
    [0, 0.42, 0.12],
    [0, -0.42, -0.12],
    [-0.42, 0, 0.16],
  ],
  SQ = [
    [1, 0, 0],
    [-0.8, 1.15, 0.5],
    [-0.8, -1.15, -0.4],
  ];
// around a planet every ship is in orbit. A fleet's ring can be tilted any way at all; ships keep formation along it
const HOLD = [
    [0.75, 0.35, 0.55],
    [-0.55, 0.75, 0.3],
    [0.1, -0.85, 0.6],
    [-0.8, -0.35, 0.45],
    [0.45, 0.8, -0.1],
    [-0.15, -0.6, -0.5],
  ].map(unit),
  TILT = [
    [-0.3, 0.2, 1],
    [0.8, 0.3, 0.6],
    [1, 0.2, -0.1],
    [0.2, 0.9, 0.5],
    [-0.6, 0.1, 0.9],
    [0.9, -0.5, 0.2],
  ].map(unit);
const orbit = (b, fleet, at) => {
  const c = at || mul(HOLD[fleet], 5 * L + BODY[b].r * 1.4),
    r = len(c),
    o = unit(c),
    n = unit(sub(TILT[fleet], mul(o, dot(TILT[fleet], o))));
  return { c, n, w: (TAU / 120) * clamp((0.036 / r) ** 1.5, 0.2, 2) };
};
// berths for a group arriving at time t at {b: body or null, p: offset or point}
const berths = (list, to, t, k) => {
  const planet = to.b && !BODY[to.b].at,
    many = new Set(list.map((s) => s.fleet)).size > 1,
    shape = list.map((s) => {
      const q = planet
          ? [
              [1.7, 0, 0],
              [0, 0, 0],
              [-1.7, 0, 0],
            ][s.squad % 3]
          : SQ[s.squad % 3],
        w = SPOT[s.id % 4];
      return [q[0] + w[0], q[1] + w[1], q[2] + w[2] + (many && to.p ? (s.fleet % 3) * 3.4 : 0)];
    }),
    mid = to.p
      ? mul(
          shape.reduce((a, q) => add(a, q), [0, 0, 0]),
          1 / shape.length,
        )
      : [0, 0, 0];
  return list.map((s, i) => {
    const o = planet ? orbit(to.b, to.p ? list[0].fleet : s.fleet, to.p) : null,
      c = o ? o.c : to.p || mul(HOLD[s.fleet], 10 * L + BODY[to.b].r),
      y = o ? unit(o.c) : [0, 1, 0],
      z = o ? o.n : [0, 0, 1],
      x = o ? cross(z, y) : [1, 0, 0],
      q = mul(sub(shape[i], mid), L),
      p = o ? spin(add(add(c, y, q[1]), z, q[2]), z, -q[0] / len(c)) : add(add(add(c, x, q[0]), y, q[1]), z, q[2]);
    return o ? { b: to.b, p, n: o.n, c: o.c, w: o.w, t, k: to.p ? k : 'f' + s.fleet } : { b: to.b || null, p };
  });
};
const GOAL = Math.ceil((PLANETS.length * 2) / 3);
let G; // everything that changes, as plain data
const fresh = () => ({
  v: 3,
  t: 24 * 11 + 9,
  sp: 3,
  keep: 3,
  turtle: true,
  skip: {},
  look: null,
  sel: [],
  fights: {},
  hold: {},
  ai: 24 * 13,
  oid: 1,
  own: Object.fromEntries(PLANETS.map((p) => [p.id, STARS[p.star].side || ''])),
  ships: NAMES.slice(0, 72).map((name, id) => {
    const fleet = Math.floor(id / 12),
      squad = Math.floor(id / 4),
      f = FLEETS[fleet],
      s = { id, name, fleet, squad, side: f.side, hull: 100, mv: null, tg: -1 };
    s.loc = berths([s], { b: f.at }, 273)[0];
    return s;
  }),
});
const place = (loc, t) => (loc.b ? add(where(loc.b, t), loc.n ? spin(loc.p, loc.n, loc.w * (t - loc.t)) : loc.p) : loc.p),
  alive = (s) => s.hull > 0;
const pathAt = (s, e, t) => mix(place(s.mv.from, t), place(s.loc, t), e);
const prog = (s, t) => ramp(0, 1, (t - s.mv.t0) / (s.mv.t1 - s.mv.t0));
const posOf = (s, t) => (s.mv ? pathAt(s, prog(s, t), t) : place(s.loc, t));
const centre = (list, t) =>
  mul(
    list.reduce((q, s) => add(q, posOf(s, t)), [0, 0, 0]),
    1 / list.length,
  );
const hours = (d) => Math.max(1, 40 * d ** 0.77);
const span = (h) => {
  h = Math.max(0, h);
  const d = Math.floor(h / 24),
    r = Math.floor(h % 24),
    m = Math.floor((h * 6) % 6) * 10;
  return d ? d + ' d ' + r + ' h' : r ? r + ' h' + (h < 6 && m ? ' ' + m + ' m' : '') : Math.max(10, m) + ' m';
};
const stamp = (t) =>
  'Day ' + (1 + Math.floor(t / 24)) + ', ' + String(Math.floor(t % 24)).padStart(2, '0') + ':' + Math.floor((t * 6) % 6) + '0';
const nearest = (list, p, t) => {
  let b = null,
    d = 1e9;
  for (const x of list) {
    const q = len(sub(where(x.id, t), p));
    if (q < d) {
      d = q;
      b = x;
    }
  }
  return [b, d];
};
const placeName = (loc) => {
  if (loc.b) return BODY[loc.b].name;
  const [s, d] = nearest(STARS, loc.p, 0);
  return d < 2.5 ? 'space near ' + s.name : 'deep space';
};
// send ships to {b: body or null, p: offset or point}. A body with no offset means its usual formation there
const normalFor = (a, b, t) => {
  const [s, d] = nearest(STARS, a, t),
    [q, e] = nearest(STARS, b, t);
  return s === q && d < 2.5 && e < 2.5 ? s.n : [0, 0, 1];
};
const send = (list, to) => {
  if (!list.length) return;
  const t = G.t,
    c = centre(list, t),
    aim = to.p ? place(to, t) : where(to.b, t),
    d = len(sub(aim, c)),
    T = hours(d),
    n = normalFor(c, aim, t),
    id = G.oid++;
  const spots = berths(list, to, t + T, id);
  list.forEach((s, i) => {
    const from = s.mv
      ? (() => {
          const p = posOf(s, t),
            [b, q] = nearest(PLANETS, p, t);
          return q < 0.1 ? { b: b.id, p: sub(p, where(b.id, t)) } : { b: null, p };
        })()
      : s.loc;
    s.mv = { from, t0: t, t1: t + T, n, o: id };
    s.loc = spots[i];
    s.tg = -1;
  });
  return T;
};
