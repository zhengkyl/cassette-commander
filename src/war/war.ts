// ---------- the war: everything that changes, as plain data
import { add, level, mul, square, unit, type Vec } from '../maths.ts';
import { TEXT } from '../text.ts';
import { circleRound, raise, settleShips } from './fleets.ts';
import { BODY, outOf, PLANETS, type Side, STARS, where } from './galaxy.ts';
import { bodies, type Fleet, isField, lost, owner, type System, whole, type World } from './space.ts';
import { openSystem } from './systems.ts';

export const GOAL = Math.ceil((PLANETS.length * 2) / 3);
export interface War {
  v: number;
  t: number; // hours
  due: number; // and what has passed of the next tick
  paused: boolean;
  look: string | null; // the body or sector selected
  sel: number[]; // the fleets selected
  systems: System[];
  fleets: Fleet[]; // yours first, and the ones that are gone too
  names: Record<Side, number>; // how many ships got a name
  over?: 'won' | 'lost';
}
export let G: War;
export const setWar = (war: War) => {
  G = war;
  // wars from before had no dice of their own
  G.due ??= 0;
  for (const sys of G.systems) for (const z of [sys, ...bodies(sys).map((b) => b.field)]) z.dice ??= Math.floor(Math.random() * 2 ** 32);
};

// ---------- how it begins. The star each fleet is at, how far up or down it comes in to a fight, and its shape
const FORCES: [Side, star: number, lift: number, Fleet['shape']][] = [
  ['us', 1, 0.2, 'sphere'],
  ['us', 1, 1, 'sphere'],
  ['us', 0, -0.9, 'sphere'],
  ['us', 2, 0.5, 'sphere'],
  ['them', 12, -0.2, 'cone'],
  ['them', 12, -1, 'cylinder'],
  ['them', 11, 0.9, 'sphere'],
  ['them', 13, -0.5, 'cone'],
];
const EACH = 9; // ships in a fleet
export const newWar = () => {
  const t = 24 * 11 + 9;
  G = { v: 5, t, due: 0, paused: false, look: null, sel: [], systems: STARS.map((s) => openSystem(s.star, t)), fleets: [], names: { us: 0, them: 0 } };
  FORCES.forEach(([side, star, lift, shape], id) => {
    const i = id % 4,
      { worlds } = G.systems[star],
      z = worlds[Math.max(0, worlds.length - 2 - i)].field,
      a = id * 2.1,
      f = raise(id, side, TEXT.fleets[side][i], TEXT.ships[side].slice(i * EACH, (i + 1) * EACH), z);
    Object.assign(f, { lift, shape, pos: mul(unit(add(level(a), [0, 0, 1], lift)), 7) });
    f.v = mul(square(unit(f.pos), [Math.sin(a), Math.cos(a), 0.4]), 1.4);
    z.fleets.push(f);
    circleRound(f);
    settleShips(f, 99);
    G.fleets.push(f);
  });
};

// ---------- who and what there is
export const living = (side?: Side) => G.fleets.filter((f) => !lost(f) && (!side || f.side === side));
export const chosen = () => G.sel.map((i) => G.fleets[i]).filter((f) => !lost(f));
export const systemAt = (star: number) => G.systems[star];
export const worldBy = (id: string): World | undefined => {
  const star = Number(/^[pc](\d+)-/.exec(id)?.[1] ?? -1);
  return G.systems[star] && bodies(G.systems[star]).find((b) => b.id === id);
};
export const fleetBy = (id: string): Fleet | undefined => (id[0] === 'f' ? G.fleets[Number(id.slice(1))] : undefined);
export const ownerOf = (id: string) => {
  const b = worldBy(id);
  return b ? owner(b) : '';
};
// a place in a system, as one in the galaxy
export const abroad = (sys: System, p: Vec) => outOf(STARS[sys.star], p);
// where anything with an id is: a sector, star, planet, gate, fleet or clash
export const place = (id: string): Vec | null => {
  const f = fleetBy(id);
  if (f) return lost(f) ? null : abroad(f.in.of, whole(f));
  if (id[0] !== 'c') return BODY[id] || id[0] === 'g' ? where(id, G.t) : null;
  const b = worldBy(id);
  return b ? abroad(b.field.of, b.pos) : null;
};
// the battles that some of yours are in, the planets' own guns included
export const battles = () => [...new Set(living('us').flatMap((f) => (isField(f.in) && inFight(f) ? [f.in.world] : [])))];
const inFight = (f: Fleet) => {
  const z = f.in;
  return isField(z) && (z.fleets.some((g) => g.side !== f.side) || (z.core?.own === 'them' && z.core.hp > 0));
};
export const held = (side: Side) => G.systems.reduce((n, sys) => n + sys.worlds.filter((b) => owner(b) === side).length, 0);

// ---------- saving. Things point at each other, so each is written down once and pointed at by its number
export const pack = (war: War): unknown[] => {
  const at = new Map<object, number>(),
    list: unknown[] = [],
    put = (x: unknown): unknown => {
      if (typeof x !== 'object' || !x) return x;
      let i = at.get(x);
      if (i === undefined) {
        at.set(x, (i = list.length));
        list.push(null);
        list[i] = Array.isArray(x) ? x.map(put) : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, put(v)]));
      }
      return { at: i };
    };
  put(war);
  return list;
};
export const unpack = (list: unknown[]): War => {
  const made = list.map((x) => (Array.isArray(x) ? [] : {}) as Record<string, unknown>),
    get = (x: unknown) => (typeof x === 'object' && x ? made[(x as { at: number }).at] : x);
  list.forEach((x, i) => {
    for (const [k, v] of Object.entries(x as object)) made[i][k] = get(v);
  });
  return made[0] as unknown as War;
};
