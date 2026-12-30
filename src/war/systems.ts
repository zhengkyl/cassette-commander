// ---------- a system: its planets, each with a battlefield round it, and how fleets go between them
import { add, apart, cross, len, mul, square, sub, unit, type Vec } from '../maths.ts';
import { fill, TEXT } from '../text.ts';
import { fight, fly } from './battle.ts';
import { course, courses, onCourse, setOff } from './courses.ts';
import { besiege, flyCrews, inReach, sendCrews } from './crews.ts';
import { command } from './enemy.ts';
import { circleRound, GUNS, hold, order } from './fleets.ts';
import { type Gate, gatesOf, orbit, type Planet, PLANETS, PULL, rate, REACH, RIM, type Side, STARS } from './galaxy.ts';
import { bodies, type Core, type Course, EDGE, type Field, type Fleet, fleetsIn, foesIn, isField, isSystem, isWorld, lost, owner, type Place, roll, settle, settleLink, type Space, type System, type Target, weight, whole, type World } from './space.ts';
import { G } from './war.ts';

const space = (dice: number): Omit<Space, 'of' | 'world'> => ({
  t: 0,
  dice,
  pos: [0, 0, 0],
  v: [0, 0, 0],
  pull: 14,
  inner: 3,
  outer: 19,
  lane: [5, 12],
  thrust: 1.2,
  tick: 0.1,
  room: 1.3,
  fleets: [],
  shots: [],
  bursts: [],
});
const battlefield = (of: System, world: World, core: Core | null): Field => ({
  ...space(Math.floor(roll(of) * 2 ** 32)),
  of,
  world,
  t: of.t,
  core,
  moons: [],
  plotted: { us: 0, them: 0 },
  due: 0,
  round: 0,
});
const worldOf = (sys: System, p: Planet, own: Side | ''): World => {
  const { id, short: name, R, a, turn, on, defence: level, axis, moons } = p,
    world = { kind: 'planet', id, name, R, a, turn, on, pull: 0, pos: [0, 0, 0], v: [0, 0, 0] } as unknown as World,
    core: Core = { kind: 'core', name, pos: [0, 0, 0], v: [0, 0, 0], own, level, axis, hp: own ? GUNS[level].hp : 0, hold: 0, taker: '', cd: 0 };
  world.field = battlefield(sys, world, core);
  world.field.moons = moons.map((m) => ({ ...m, kind: 'moon', turn: rate(14, m.R), pull: 1.5, pos: [0, 0, 0] }));
  return world;
};
export const openSystem = (star: number, t: number): System => {
  const planets = PLANETS.filter((p) => p.star === star),
    sys = {
      ...space(Math.floor(Math.random() * 2 ** 32)),
      t,
      world: null,
      star,
      pull: PULL[star],
      inner: 280,
      outer: RIM + 1800,
      lane: [440, RIM],
      thrust: 0.47,
      tick: 2.7,
      room: 18,
      clashes: [],
      gates: gatesOf(star).map((d) => ({ ...d })),
      crews: [],
      puffs: [],
      reach: REACH[star],
      every: 3 * planets.length, // a system makes as many in all, whatever its size
      due: Math.random() * 40,
      turned: 0,
    } as unknown as System;
  sys.of = sys;
  sys.worlds = planets.map((p) => worldOf(sys, p, STARS[star].side ?? ''));
  sys.pairs = sys.worlds.flatMap((a, i) =>
    sys.worlds.slice(i + 1).map((b) => ({ kind: 'link' as const, name: `${a.name}–${b.name}`, a, b, pos: [0, 0, 0] as Vec, v: [0, 0, 0] as Vec })),
  );
  settle(sys);
  return sys;
};

// how strong a side is there, with a planet's own guns
export const strength = (z: Field, side: Side) => weight(fleetsIn(z, side)) + (z.core?.own === side && z.core.hp > 0 ? 6 : 0);
export const fought = (z: Field) =>
  (z.fleets.length > 1 && z.fleets.some((f) => f.side !== z.fleets[0].side)) || (!!z.core?.own && z.core.hp > 0 && foesIn(z, z.core.own).length > 0);
// whether a system has no more of a fleet: it was lost, or it left
const away = (sys: System, f: Fleet) => lost(f) || f.in.of !== sys;

// ---------- from one space to another. Where a fleet is and how fast it goes stay the same
const shift = (f: Fleet, to: Space) => {
  const z = isSystem(to) ? f.in : to,
    k = isSystem(to) ? 1 : -1;
  f.in.fleets.splice(f.in.fleets.indexOf(f), 1);
  f.pos = add(f.pos, z.pos, k);
  f.v = add(f.v, z.v, k);
  f.in = to;
  to.fleets.push(f);
  circleRound(f);
};
const enter = (f: Fleet, { field }: World) => {
  const { next } = f;
  f.next = f.clash = null;
  f.stay = f.placed = false;
  shift(f, field);
  // whatever speed it came with, it pulls up for the fight
  if (len(f.v) > 3) f.v = mul(unit(f.v), 3);
  circleRound(f);
  if (field.pull) f.ring!.R = 7;
  if (next && (next.to.kind === 'core' || (next.to.kind === 'fleet' && field.fleets.includes(next.to)))) order(f, next.to, next.dir);
};

// ---------- fights in the open. A clash is there from when one fleet sets out to meet another, and gone once one side is. Until they meet
// it goes along with the fleet that is being met, and then it drifts
// a place on an enemy's way to wait for it, where it will be at a time
export const ambush = (e: Fleet, at: number): Place => {
  const plan = e.plan!,
    on = (at - plan.since) / e.in.tick;
  return { kind: 'place', pos: onCourse(plan, on).p, v: [0, 0, 0], wait: { e, plan, on, at } };
};
const waits = (to: Target | null | undefined) => (to?.kind === 'place' && to.wait) || null;
// the enemy that a fleet is after, whether it goes to meet it or waits for it
export const prey = (to: Target | null | undefined) => waits(to)?.e ?? (to?.kind === 'fleet' && to.side === 'them' ? to : null);
export const bound = (f: Fleet): Target | null => (f.plan ?? f.with)?.to ?? null;
// whoever waits for an enemy, or is about to, keeps to its way, and fights once it comes
const lurk = (sys: System) => {
  for (const f of [...sys.fleets]) {
    const to = f.in === sys ? bound(f) : null,
      wait = waits(to);
    if (!to || !wait) continue;
    const { e, plan, on, at } = wait;
    if (away(sys, e)) circleRound(f);
    // it was stopped or sent elsewhere, so they go after it
    else if (e.in !== sys || e.plan !== plan || (f.plan && sys.t > at + sys.tick * 2)) dispatch(f, isField(e.in) ? e.in.world : e) || circleRound(f);
    else {
      (to as Place).pos = onCourse(plan, on).p;
      if (f.with && sys.t >= at) landfall(f, e, f.with.d);
    }
  }
};
// where to go to be with a fleet: where it is, or where it is going
export const besides = (f: Fleet): { to: Target; at?: number } => {
  if (isField(f.in)) return { to: f.in.world };
  const to = bound(f),
    wait = waits(to);
  return !to || (to.kind === 'place' && to.stop) ? { to: f } : wait ? { to: wait.e, at: wait.at } : { to };
};
// fleets that were told to stay together are picked and sent as one
export const band = (f: Fleet) => (f.team = f.team?.filter((g) => !lost(g)) ?? null) ?? [f];
export const combine = (list: Fleet[]) => {
  const all = [...new Set(list.flatMap(band))];
  for (const f of all) f.team = all;
};
export const chasers = (f: Fleet) =>
  f.in.of.fleets.filter((g) => g.side !== f.side && (g.plan?.to === f || waits(bound(g))?.e === f));
export const clashName = (f: Fleet): string => {
  // two that go to meet each other are one clash
  const g = f.plan?.to,
    sys = f.in.of;
  if (f.side === 'us' && g?.kind === 'fleet' && chasers(f).includes(g)) return clashName(g);
  const used = [...sys.fleets.map((f) => f.clash), ...sys.clashes.map((b) => b.name)];
  return (f.clash ??= Array.from({ length: 26 }, (_, i) => fill(TEXT.places.clash, { letter: String.fromCharCode(65 + i) })).find((n) => !used.includes(n))!);
};
// all of them: what to go to, and who is in it
export const clashesOf = (sys: System): { to: World | Fleet; name: string; who: Fleet[] }[] => [
  ...sys.clashes.map((b) => ({ to: b, name: b.name, who: b.field.fleets })),
  ...sys.fleets
    .filter((f) => chasers(f).length && !(f.side === 'us' && f.plan?.to.kind === 'fleet' && chasers(f).includes(f.plan.to)))
    .map((f) => ({ to: f, name: clashName(f), who: [f, ...chasers(f)] })),
];
// it caught another, so they fight where they are
const meetUp = (f: Fleet, to: Fleet, dir: Vec) => {
  const sys = f.in.of,
    name = clashName(to),
    world = { kind: 'clash', id: `c${sys.star}-${name}`, name, pos: to.pos, v: to.v, pull: 0, R: 0, a: 0, turn: 0, on: orbit(0, 0) } as unknown as World;
  world.field = Object.assign(battlefield(sys, world, null), { pull: 0, inner: 0, lane: [3, 9], pos: to.pos, v: to.v });
  sys.clashes.push(world);
  // whoever flies close by is caught in it too
  const near = sys.fleets.filter((g) => g !== f && g !== to && apart(g.pos, to.pos) < EDGE * 2);
  // it takes the name along from a fleet that it was after itself
  for (const g of sys.fleets) if (g.clash === name) g.clash = null;
  enter(to, world);
  f.next = { to, dir };
  for (const g of [f, ...near]) enter(g, world);
};

// ---------- going between systems
// where each fleet is in its group at a gate, ahead and to the side
const GROUP = [[10, 0], [0, 10], [0, -10], [-10, 0], [20, 10], [20, -10], [-20, 10], [-20, -10]];
// stays right at a place, facing the way it came
const stand = (f: Fleet, to: Place) => {
  hold(f, to, [0, 0, 0]);
  f.with!.d = [0, 0, 0];
};
// the place to stop inside a gate, next to those who are there already
const berth = (sys: System, { pos, way }: Gate): Place => {
  const side = square(way, cross(way, [0, 0, 1])),
    spots = GROUP.map(([ahead, aside]) => add(add(pos, way, -700 - ahead), side, aside)),
    used = sys.fleets.map(bound).filter((to) => to?.kind === 'place' && to.stop);
  return { kind: 'place', pos: spots.find((p) => !used.some((to) => apart(to!.pos, p) < 5)) ?? spots[0], v: [0, 0, 0], stop: true };
};
const jump = (f: Fleet, gate: Gate) => {
  const from = f.in.of,
    to = G.systems[gate.to],
    door = to.gates.find((d) => d.to === from.star)!,
    trip = f.trip;
  from.puffs.push({ side: f.side, pos: gate.pos, t: from.t });
  to.puffs.push({ side: f.side, pos: door.pos, t: to.t });
  from.fleets.splice(from.fleets.indexOf(f), 1);
  settle(to);
  // it comes out of the other one as fast as it went in, a little beside the ones before it
  const spot = berth(to, door);
  Object.assign(f, { in: to, post: null, next: null, pos: add(door.pos, sub(spot.pos, add(door.pos, door.way, -700)), 0.5), v: mul(door.out, -1), axis: mul(door.way, -1) });
  to.fleets.push(f);
  circleRound(f);
  f.trip = null;
  if (trip && travel(f, trip.stars.slice(1), trip.to)) return;
  const c = course(f, spot, [0, 0, 0], { least: Math.round((2 * apart(f.pos, spot.pos)) / len(f.v) / to.tick) });
  c ? setOff(f, c) : stand(f, spot);
};
// on to the next of some systems, and to something in the last
export const travel = (f: Fleet, stars: number[], to: Target | null) => {
  const sys = f.in.of;
  if (!stars.length) return !!to && dispatch(f, to);
  const gate = sys.gates.find((d) => d.to === stars[0]);
  if (!gate || !dispatch(f, gate, [0, 0, 0])) return false;
  f.trip = { stars, to };
  return true;
};

// ---------- a course across the system has ended
export const landfall = (f: Fleet, to: Target, dir: Vec) => {
  const sys = f.in.of;
  if (isWorld(to)) return enter(f, to);
  if (to.kind === 'gate') return jump(f, to);
  if (to.kind === 'place' && to.stop) return stand(f, to);
  if (to.kind === 'link' || waits(to)) return void hold(f, to, dir);
  if (to.kind !== 'fleet') return circleRound(f);
  // the other can have flown on a little by the end of this moment
  if (to.side !== f.side && to.in === sys && apart(to.pos, f.pos) < EDGE * 2) return meetUp(f, to, dir);
  circleRound(f);
  // one that stands still there, or is about to, is joined by doing the same next to it
  const spot = bound(to);
  if (spot?.kind === 'place' && spot.stop) {
    const next: Place = { ...spot, pos: add(spot.pos, sub(f.pos, to.pos)) },
      c = to.plan && course(f, next, [0, 0, 0]);
    return c ? setOff(f, c) : stand(f, next);
  }
  // those that meet out in the open go round the star together from then on
  const mate = sys.fleets.find((g) => g !== f && g.side === f.side && g.ring && apart(g.pos, f.pos) < EDGE * 3);
  if (mate) f.ring = { ...mate.ring! };
};
// what it was going to has gone somewhere else
export const follow = (f: Fleet) => {
  const { to, dir } = f.plan!;
  circleRound(f);
  if (to.kind === 'fleet' && !away(f.in.of, to) && isField(to.in)) dispatch(f, to.in.world, null, undefined, { to, dir });
};
// the side of a battlefield that a fleet comes in from: the way it came, but from above or below
export const entry = (f: Fleet, body: { pos: Vec }) => unit(add(unit(sub(f.pos, body.pos)), [0, 0, f.lift]));
// a fleet as it would be if it left its battlefield now, to try courses with
export const outside = (f: Fleet): Fleet => (isSystem(f.in) ? f : { ...f, in: f.in.of, pos: whole(f), v: add(f.v, f.in.v), with: null, plan: null });
// a course across the system. If what it is after would be somewhere else by then, it goes there instead
export const passage = (f: Fleet, to: Target, dir?: Vec | null, more?: { was?: Course | null; least?: number }): Course | null => {
  const g = outside(f),
    c = course(g, to, dir ?? entry(g, to), more),
    end = to.kind === 'fleet' ? to.plan?.to : null;
  return c ?? (end && isWorld(end) ? passage(f, end, null, more) : null);
};
// send one across the system, and say what it should do when it gets there
export const dispatch = (f: Fleet, to: Target, dir?: Vec | null, planned: Course | null = passage(f, to, dir), next: Fleet['next'] = null): boolean => {
  if (!planned) return false;
  if (!isSystem(f.in)) shift(f, f.in.of);
  f.post = to.kind === 'link' ? to : null; // it goes back to its link after a fight
  f.next = planned.to === to ? next : { to, dir: planned.dir };
  f.trip = null;
  return order(f, planned.to, planned.dir, planned);
};

// ---------- several fleets at once
export interface Way {
  f: Fleet;
  to: Target;
  dir: Vec;
  n: number;
}
// how soon each of them can get somewhere, on its side of it
export const waysTo = (list: Fleet[], to: Target, dirs: Vec[]): Way[] =>
  list.map((f, i) => ({ f, to, dir: dirs[i], n: course(outside(f), to, dirs[i])?.n ?? Infinity }));
// a course for each of them that gets there at tick n, or as soon after as they all can
export const arriveAt = (ways: Way[], n: number) => {
  const go = (n: number) => ways.map(({ f, to, dir }) => course(outside(f), to, dir, { least: n })),
    last = (cs: (Course | null)[]) => Math.max(...cs.map((c) => c?.n ?? 0)),
    cs = go(n);
  return last(cs) > n && ways.length > 1 ? go(last(cs)) : cs;
};
// sends several to one thing, to get there together
export const sendAll = (list: Fleet[], to: Target, dirs: Vec[]) => {
  const cs = courses(list.map(outside), to, dirs);
  list.forEach((f, i) => cs[i] && dispatch(f, to, dirs[i], cs[i]));
};

// ---------- a moment of a whole system
// fleets that sit between two planets stay there while those are near each other, whoever has them. They fight whoever comes, and so does
// one that stands still
const guard = (sys: System) => {
  for (const f of [...sys.fleets]) {
    const to = f.in === sys && f.with?.to;
    if (!to || !(to.kind === 'link' || (to.kind === 'place' && to.stop))) continue;
    if (to.kind === 'link') {
      settleLink(to, sys.t);
      if (!inReach(sys, to)) {
        circleRound(f);
        continue;
      }
    }
    const foe = sys.fleets.find((g) => g.side !== f.side && apart(g.pos, f.pos) < EDGE);
    if (foe) meetUp(f, foe, unit(sub(f.pos, foe.pos)));
  }
};
const BEAT = 0.25; // how often a system looks at what needs no more than that, in hours
export const pass = (sys: System, dt: number) => {
  for (const b of sys.clashes) {
    // a fight in the open slows down until it circles the star like everything else
    const R = len(b.pos),
      round = mul(square(unit(b.pos), b.v), rate(sys.pull, R) * R);
    b.v = add(b.v, sub(round, b.v), Math.min(1, dt * 0.4));
    b.pos = add(b.pos, b.v, dt);
  }
  sys.t += dt;
  settle(sys);
  fly(sys, dt);
  if ((sys.turned += dt) > 5) {
    sys.turned = 0;
    for (const side of ['us', 'them'] as const) besiege(sys, side);
  }
  lurk(sys);
  if (sys.t % BEAT === 0) {
    guard(sys);
    sendCrews(sys, BEAT);
  }
  for (const f of sys.fleets) if (f.clash && !chasers(f).length) f.clash = null;
  for (const { field: z } of bodies(sys)) {
    if (!z.fleets.length && !z.shots.length && !z.bursts.length && !z.core?.hold) {
      z.t = sys.t;
      continue;
    }
    z.t = sys.t;
    fight(z, dt);
  }
  flyCrews(sys, dt);
  if (sys.puffs.length) sys.puffs = sys.puffs.filter((x) => sys.t - x.t < 3.5);
  // a fight in the open is over once one side is gone
  for (const b of sys.clashes.filter((b) => !fought(b.field))) {
    const left = [...b.field.fleets];
    for (const f of left) {
      shift(f, sys);
      if (f.post) dispatch(f, f.post);
    }
    b.over = true;
    sys.clashes.splice(sys.clashes.indexOf(b), 1);
    // whoever was still on the way there goes after an enemy that is left, or else to a friend
    for (const f of sys.fleets.filter((f) => f.plan?.to === b)) {
      const to = left.find((g) => g.side !== f.side) ?? left[0];
      (to && dispatch(f, to)) || circleRound(f);
    }
  }
  if ((sys.due += dt) > 42) {
    sys.due = 0;
    command(sys, 'them');
  }
};
// a system where nothing goes on
export const quiet = (sys: System) =>
  !sys.fleets.length && !sys.crews.length && !sys.clashes.length && !sys.worlds.some((b) => owner(b) || b.field.fleets.length);
