import { add, clamp, cross, dot, len, mix, mul, ramp, spin, sub, TAU, unit, type Vec, X, Y, Z } from '../maths.ts';
import { TEXT } from '../text.ts';
import { type Front, freshFront } from './front.ts';
import { BODY, isStar, L, nearest, PLANETS, type Side, STARS, where } from './galaxy.ts';

// a place: beside a body, or a spot in space when b is null
export interface Loc {
  b: string | null;
  p: Vec;
  // on a ring around a planet: the way it is tilted, its first point, how fast it turns and since when
  n?: Vec;
  c?: Vec;
  w?: number;
  t?: number;
  k?: number | string; // ships with the same k share a ring
}

export interface Move {
  from: Loc;
  t0: number;
  t1: number;
  n: Vec;
  o: number; // ships sent together share a number
  fast?: boolean; // it has already burned
}

export interface Ship {
  id: number;
  fleet: number;
  squad: number;
  side: Side;
  hull: number;
  mv: Move | null;
  loc: Loc; // where it is, or where it is going
  tg: number; // the ship it is firing at, or -1
  aim?: number[]; // the ships it was told to fire on
  flee?: boolean; // it withdraws when badly hit
}

export type Moving = Ship & { mv: Move };
export const moving = (s: Ship): s is Moving => !!s.mv;

// where ships are sent. A body with no offset means the usual formation there
export type Destination = { b: string; p?: Vec } | { b: null; p: Vec };
// what a fleet is doing, and why it calls in
export type Kind = 'take' | 'cut' | 'strike' | 'join' | 'defend' | 'mend' | 'stay';
// how its commander is
export type Nature = 'bold' | 'careful' | 'loyal';
export type Reason = 'done' | 'trouble';
export interface Plan {
  kind: Kind;
  star: number | null; // the star it is for
  go: number; // when it sets off, so that fleets going together arrive together
  since: number; // the next order when it was picked. Later ones are yours
  why: Reason;
  warned: string | null; // the battle it already called about
  asks?: boolean; // an enemy fleet that wants a new plan
  morale: number; // up to 100
}

export interface War {
  v: number;
  t: number; // hours
  sp: number; // the speed chosen, and the one to go back to after a pause
  keep: number;
  turtle: boolean;
  skip: Record<string, number>; // battles and calls where turtle mode was overridden
  look: string | null; // the body selected
  sel: number[]; // the ships selected
  fights: Record<string, { t0: number }>;
  hold: Record<string, { side: Side; h: number }>;
  cut: Record<number, { side: Side; t0: number }>; // stars cut off from their side's home, and since when
  calls: number[]; // the fleets waiting to be told what to do next, in turn
  plans: Plan[]; // one for each fleet
  ai: number; // when the enemy next thinks again
  oid: number;
  own: Record<string, Side | ''>;
  ships: Ship[];
  front: Front; // the war outside this sector
  over?: 'won' | 'lost';
}

// ---------- the fleets: 3 a side, each 3 squadrons of 4 ships. What they are called is in text.json
const HOMES = ['p0-1', 'p1-0', 'p2-1', 'p11-1', 'p12-1', 'p13-0'];
export const FLEETS = [...TEXT.fleets.yours, ...TEXT.fleets.enemy].map(({ name, nature, squadrons }, id) => ({
  id,
  name,
  nature: nature as Nature,
  squadrons,
  side: (id < TEXT.fleets.yours.length ? 'us' : 'them') as Side,
  at: HOMES[id],
}));
export const SQUADS = FLEETS.flatMap((f) => Object.keys(f.squadrons));
export const SHIPS = FLEETS.flatMap((f) => Object.values(f.squadrons).flat());
const SPOT: Vec[] = [
    [0.42, 0, 0],
    [0, 0.42, 0.12],
    [0, -0.42, -0.12],
    [-0.42, 0, 0.16],
  ],
  SQ: Vec[] = [
    [1, 0, 0],
    [-0.8, 1.15, 0.5],
    [-0.8, -1.15, -0.4],
  ];

// around a planet every ship is in orbit. A fleet's ring can be tilted any way at all; ships keep formation along it
const HOLD = (
    [
      [0.75, 0.35, 0.55],
      [-0.55, 0.75, 0.3],
      [0.1, -0.85, 0.6],
      [-0.8, -0.35, 0.45],
      [0.45, 0.8, -0.1],
      [-0.15, -0.6, -0.5],
    ] as Vec[]
  ).map(unit),
  TILT = (
    [
      [-0.3, 0.2, 1],
      [0.8, 0.3, 0.6],
      [1, 0.2, -0.1],
      [0.2, 0.9, 0.5],
      [-0.6, 0.1, 0.9],
      [0.9, -0.5, 0.2],
    ] as Vec[]
  ).map(unit);
export const orbit = (b: string, fleet: number, at?: Vec | null) => {
  const c = at || mul(HOLD[fleet], 5 * L + BODY[b].r * 1.4),
    r = len(c),
    o = unit(c),
    n = unit(sub(TILT[fleet], mul(o, dot(TILT[fleet], o))));
  return { c, n, w: (TAU / 120) * clamp((0.036 / r) ** 1.5, 0.2, 2) };
};

// berths for a group arriving at time t at {b: body or null, p: offset or point}
const berths = (list: Ship[], to: Destination, t: number, k: number | string): Loc[] => {
  const planet = to.b && !isStar(BODY[to.b]),
    many = new Set(list.map((s) => s.fleet)).size > 1,
    shape = list.map((s): Vec => {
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
          shape.reduce((a, q) => add(a, q)),
          1 / shape.length,
        )
      : ([0, 0, 0] as Vec);
  return list.map((s, i) => {
    const o = to.b && planet ? orbit(to.b, to.p ? list[0].fleet : s.fleet, to.p) : null,
      c = o ? o.c : to.p || mul(HOLD[s.fleet], 10 * L + BODY[to.b!].r),
      y = o ? unit(o.c) : Y,
      z = o ? o.n : Z,
      x = o ? cross(z, y) : X,
      q = mul(sub(shape[i], mid), L),
      p = o ? spin(add(add(c, y, q[1]), z, q[2]), z, -q[0] / len(c)) : add(add(add(c, x, q[0]), y, q[1]), z, q[2]);
    return o ? { b: to.b, p, n: o.n, c: o.c, w: o.w, t, k: to.p ? k : 'f' + s.fleet } : { b: to.b, p };
  });
};

export const GOAL = Math.ceil((PLANETS.length * 2) / 3);
export let G: War; // everything that changes, as plain data
export const setWar = (war: War) => {
  G = war;
};

export const VERSION = 11; // of a saved war. An older one is dropped
export const fresh = (): War => ({
  v: VERSION,
  t: 24 * 11 + 9,
  sp: 3,
  keep: 3,
  turtle: true,
  skip: {},
  look: null,
  sel: [],
  fights: {},
  hold: {},
  cut: {},
  calls: [],
  plans: FLEETS.map(() => ({ kind: 'stay', star: null, go: 0, since: 0, why: 'done', warned: null, morale: 50 })),
  ai: 24 * 13,
  oid: 1,
  front: freshFront(),
  own: Object.fromEntries(PLANETS.map((p) => [p.id, STARS[p.star].side || ''])),
  ships: SHIPS.map((_, id) => {
    const fleet = Math.floor(id / 12),
      squad = Math.floor(id / 4),
      f = FLEETS[fleet],
      s: Ship = { id, fleet, squad, side: f.side, hull: 100, mv: null, tg: -1, loc: { b: null, p: [0, 0, 0] } };
    s.loc = berths([s], { b: f.at }, 273, 0)[0];
    return s;
  }),
});

export const place = (loc: { b?: string | null; p: Vec; n?: Vec; w?: number; t?: number }, t: number): Vec =>
  loc.b ? add(where(loc.b, t), loc.n ? spin(loc.p, loc.n, loc.w! * (t - loc.t!)) : loc.p) : loc.p;
export const alive = (s: Ship) => s.hull > 0;
export const pathAt = (s: Moving, e: number, t: number) => mix(place(s.mv.from, t), place(s.loc, t), e);
export const prog = (s: Moving, t: number) => ramp(0, 1, (t - s.mv.t0) / (s.mv.t1 - s.mv.t0));
export const posOf = (s: Ship, t: number) => (moving(s) ? pathAt(s, prog(s, t), t) : place(s.loc, t));
export const centre = (list: Ship[], t: number) =>
  mul(
    list.reduce((q, s) => add(q, posOf(s, t)), [0, 0, 0] as Vec),
    1 / list.length,
  );
export const hours = (d: number) => Math.max(1, 40 * d ** 0.77);

// the way up along a course
export const normalFor = (a: Vec, b: Vec, t: number) => {
  const [s, d] = nearest(STARS, a, t),
    [q, e] = nearest(STARS, b, t);
  return s === q && d < 2.5 && e < 2.5 ? s.n : Z;
};

// a point beside a planet moves along with it
export const nearby = (p: Vec, t: number): Loc => {
  const [b, d] = nearest(PLANETS, p, t);
  return d < 0.1 ? { b: b.id, p: sub(p, where(b.id, t)) } : { b: null, p };
};

const PARTING = 25;
// give ships an order. Returns how many hours it takes
export const send = (list: Ship[], to: Destination) => {
  if (!list.length) return;
  const t = G.t,
    c = centre(list, t),
    aim = place({ b: to.b, p: to.p || [0, 0, 0] }, t),
    d = len(sub(aim, c)),
    T = hours(d),
    n = normalFor(c, aim, t),
    id = G.oid++;
  const spots = berths(list, to, t + T, id);
  list.forEach((s, i) => {
    // leaving a battle costs a parting shot, which can be the end of a badly hit ship
    if (!s.mv && s.loc.b && G.fights[s.loc.b]) s.hull = Math.max(0, s.hull - PARTING);
    s.mv = { from: s.mv ? nearby(posOf(s, t), t) : s.loc, t0: t, t1: t + T, n, o: id };
    s.loc = spots[i];
    s.tg = -1;
    s.aim = undefined;
  });
  G.calls = G.calls.filter((f) => !list.some((s) => s.fleet === f)); // an order is an answer
  return T;
};

// one fleet on each side is already under way when a war begins
export const newWar = () => {
  G = fresh();
  const t = G.t;
  for (const [f, b, ago] of [
    [2, 'p4-1', 60],
    [4, 'p7-0', 40],
  ] as const) {
    G.t = t - ago;
    send(
      G.ships.filter((s) => s.fleet === f),
      { b },
    );
  }
  G.t = t;
  G.calls = [0, 1]; // the ones still at home ask what to do
};
