// ---------- orders. An order is a sentence: who does what, to what, and with whom. Each word is picked from a few that make sense, and a
// click on the map fills in the same words. It takes two steps, the target and who goes along, and goes once you say so
import { add, angle, apart, clamp, cross, len, mul, square, sub, towards, unit, type Vec } from '../maths.ts';
import { fill, TEXT } from '../text.ts';
import { close, home, levelSpot, scale } from '../view/camera.ts';
import { redraw } from '../view/stage.ts';
import { courses, onCourse, ticksLeft } from '../war/courses.ts';
import { breaking, flips, inReach, linked, mending, reached, senders, siegeSides } from '../war/crews.ts';
import { firstWeak, order } from '../war/fleets.ts';
import { GATE, into, RIM, STARS, wayTo } from '../war/galaxy.ts';
import { span } from '../war/names.ts';
import {
  adrift,
  bodyAt,
  type Course,
  type Field,
  type Fleet,
  fleetsIn,
  fleetsOf,
  foesIn,
  isField,
  isWorld,
  type Link,
  owner,
  type Place,
  type System,
  type Target,
  whole,
  type World,
} from '../war/space.ts';
import {
  ambush,
  arriveAt,
  band,
  besides,
  bound,
  chasers,
  clashesOf,
  clashName,
  combine,
  dispatch,
  entry,
  outside,
  passage,
  prey,
  travel,
  type Way,
  waysTo,
} from '../war/systems.ts';
import { chosen, G, living, systemAt } from '../war/war.ts';

const T = TEXT.orders;

// a whole system can be the target too
export interface StarGoal {
  kind: 'star';
  star: number;
  name: string;
  pos: Vec;
}
export type Goal = Target | StarGoal;
export const starGoal = (star: number): StarGoal => ({ kind: 'star', star, name: STARS[star].name, pos: [0, 0, 0] });

// a target, and what else is known about it: the time `at` which to meet it if that is not as soon as possible, who you get there at the
// same time as (`sync`), and `when` that is if you picked its ghost
export interface Aim {
  to: Goal;
  at?: number;
  sync?: Fleet | null;
  when?: number;
  team?: Fleet | null;
  z?: Field | null; // the battlefield that it is in, if you are in there
}
// the course a fleet would take
export interface Idea {
  f: Fleet;
  to: Target;
  dir: Vec;
  c: Course | null;
  next?: Fleet['next'];
  mate?: boolean; // one that is on its way there already, and slows down for you
  z?: Field;
}
// and the way of one through other systems
export interface Journey {
  f: Fleet;
  stars: number[];
  to: World | null;
  c: Course;
  hours: number;
}
export interface Trip extends Aim {
  goal: Goal;
  spot: Target | null; // where the courses go: the goal, or a place to wait for it
  ways: Way[];
  low: number; // the fewest ticks in which they all can be there
  n: number; // and those it takes
  ideas: Idea[];
  far: Journey[];
  missed?: Fleet; // the one it is too late to catch
  t: number;
  changed: boolean; // whether it is still to be sent. If not, it is what they are doing already
}

type Verb = keyof typeof T.verbs;
type Step = 'target' | 'fleets';
let step: Step = 'target';
export let trip: Trip | null = null,
  verb: Verb | null = null, // what you want them to do, before it is clear to what
  pointed: Aim | null = null, // the target in the list that the pointer is on
  over: Aim | null = null, // and the one on the map
  ideas: Idea[] = []; // what the fleets selected would do
export const setOver = (aim: Aim | null) => {
  over = aim;
};
let crew: Fleet[] = [], // the fleets it is for
  failed = '', // why the last target you picked can't be one
  refused = '', // and which that was
  looked = false,
  seen = -1; // the time of the last picture

export const making = () => !!trip?.changed;
// time stops while you choose where fleets go, but not in the middle of a battle
export const choosing = () => G.sel.length > 0 && !G.over && (close() < 0.5 || making());

const sysOf = (list: Fleet[]) => list[0].in.of;
export const isOpen = (to: Goal): to is Place => to.kind === 'place' && !to.wait;
export const listed = (l: { name: string }[]) =>
  l.length > 1 ? `${l.slice(0, -1).map((x) => x.name).join(', ')} ${T.and} ${l.at(-1)!.name}` : (l[0]?.name ?? '');
// a fleet that another is on its way to meet goes by the name of their clash
export const nameOf = (to: Goal): string => {
  const f = (to.kind === 'place' && to.wait?.e) || (to.kind === 'fleet' ? to : null);
  if (f) return chasers(f).some((g) => !making() || !crew.includes(g)) ? clashName(f) : f.name;
  return to.kind === 'place' ? T.open : (to as { name: string }).name;
};
const time = (ticks: number, sys: System) => span(ticks * sys.tick);

// ---------- courses for several fleets
// the sides of something for each of them to go to
const spread = (list: Fleet[], to: Target, across: boolean): Vec[] => {
  if (to.kind === 'gate') return list.map(() => [0, 0, 0]);
  if (to.kind === 'place' || to.kind === 'link') {
    const u = unit(to.pos),
      far = across ? 7 : 2.8;
    if (to.kind === 'place') return list.map((_, i) => mul(square(u, [0, 0, 1]), Math.ceil(i / 2) * (i % 2 ? far : -far)));
  }
  if (to.kind === 'core' && to.own === 'us') return list.map((f) => unit(sub(f.pos, to.pos)));
  const here = unit(sub(list[0].pos, to.pos));
  if (list.length === 1) return [here];
  const first = ((to.kind === 'fleet' || to.kind === 'core') && firstWeak(to)) || here,
    side = square(first, [0, 0, 1]);
  return list.map((_, i) => [first, mul(first, -1), side, mul(side, -1), cross(first, side)][i % 5]);
};
// the same sides, but none so close together that you can't tell them apart
const fan = (dirs: Vec[]) => {
  const l: Vec[] = [];
  for (let dir of dirs) {
    for (let i = 0; i < 6; i++) {
      const near = l.find((d) => angle(d, dir) < 0.55);
      if (near) dir = towards(near, square(near, dir), 0.6);
    }
    l.push(dir);
  }
  return l;
};
interface Draft {
  goal: Target;
  spot: Target;
  ways: Way[];
  low: number;
  at?: number;
  missed?: Fleet;
}
// the ways for some fleets to get somewhere across their system, all at once
const planFor = (list: Fleet[], to: Target, at?: number): Draft | null => {
  // it has got to a planet since, and then that is where to go
  if (to.kind === 'fleet' && isField(to.in)) to = to.in.world;
  const sys = sysOf(list),
    go = list.filter((f) => !(isWorld(to) && f.in === to.field)),
    plan = to.kind === 'fleet' ? to.plan : null,
    left = plan ? Math.floor(ticksLeft(to as Fleet)) - 6 : 190;
  if (!go.length) return null;
  const ghosts = go.map(outside),
    dirs = isWorld(to) ? fan(ghosts.map((f) => entry(f, to))) : spread(ghosts, to, true),
    slowest = (ways: Way[]) => Math.max(...ways.map((w) => w.n));
  // unless it has stopped since
  if (at && plan) {
    // they wait there if they can be there before it, and otherwise pass by just as it does
    const n = Math.round((at - sys.t) / sys.tick),
      // the same place as others who wait for it there
      waiting = (o: Target | null) => o?.kind === 'place' && o.wait?.e === to && Math.abs(o.wait.at - at) < sys.tick,
      spot = sys.fleets.map(bound).find(waiting) ?? ambush(to as Fleet, at),
      early = waysTo(go, spot, dirs);
    if (slowest(early) < n - 2) return { goal: to, spot, ways: early, low: slowest(early), at };
    const ways = waysTo(go, to, dirs);
    return slowest(ways) <= n ? { goal: to, spot: to, ways, low: n, at } : planFor(list, to);
  }
  const ways = waysTo(go, to, dirs),
    low = slowest(ways);
  // a fleet that they can't catch on its way is met where it is going. If that is a clash they join it late
  const end = plan?.to.kind === 'place' && plan.to.wait ? plan.to.wait.e : plan?.to;
  if (low > left && end && end.kind !== 'fleet') {
    const p = planFor(list, end);
    return p && { ...p, missed: to as Fleet };
  }
  return low < Infinity ? { goal: to, spot: to, ways, low } : null;
};
const ideasOf = (to: Target, ways: Way[], n: number): Idea[] =>
  arriveAt(ways, n).map((c, i) => ({ f: ways[i].f, to, dir: c?.dir ?? ways[i].dir, c }));

// from one side of a system to another, for a fleet that comes in as fast as they fly through a gate
const crossing = (d: number) => (2 * (Math.sqrt(400 + 0.47 * d) - 20)) / 0.47;
const journeyTo = (f: Fleet, goal: Goal): Journey | null => {
  const from = f.in.of,
    star = starOf(goal);
  if (star === from.star) return null;
  const stars = wayTo(from.star, star),
    gate = from.gates.find((d) => d.to === stars[0])!,
    c = passage(f, gate, [0, 0, 0]),
    door = (i: number, to: number) => systemAt(i).gates.find((d) => d.to === to)!.pos,
    to = isWorld(goal) && goal.kind === 'planet' ? goal : null;
  if (!c) return null;
  let hours = c.T;
  stars.slice(0, -1).forEach((i, k) => (hours += crossing(apart(door(i, k ? stars[k - 1] : from.star), door(i, stars[k + 1])))));
  if (to) hours += crossing(apart(door(star, stars.at(-2) ?? from.star), bodyAt(to, to.field.of.t + hours)));
  return { f, stars, to, c, hours };
};
export const starOf = (goal: Goal): number =>
  goal.kind === 'star'
    ? goal.star
    : goal.kind === 'fleet'
      ? goal.in.of.star
      : isWorld(goal)
        ? goal.field.of.star
        : goal.kind === 'gate'
          ? goal.star
          : goal.kind === 'link'
            ? goal.a.field.of.star
            : crew[0]?.in.of.star;

// how many ticks each place is from the fleets selected. They are worked out one at a time, since each takes a moment
const reach = new Map<Target, { n?: number; when: number; t: number; who: string }>();
const measure = (list: Fleet[]) => {
  const who = list.map((f) => f.id).join(),
    goals = list.length && close() < 0.5 && !making() ? everywhere(list) : [],
    t = list.length ? sysOf(list).t : 0;
  for (const [to, o] of reach) if (o.who !== who || (!making() && !goals.includes(to))) reach.delete(to);
  const next = goals.filter((to) => reach.get(to)?.when !== t).sort((d, e) => (reach.get(d)?.t ?? 0) - (reach.get(e)?.t ?? 0))[0];
  if (!next || performance.now() - (reach.get(next)?.t ?? 0) < 250) return;
  reach.set(next, { n: planFor(nearby(list, next), next)?.low, when: t, t: performance.now(), who });
  redraw();
};
const nearby = (list: Fleet[], to: Goal) => list.filter((f) => f.in.of.star === starOf(to));

// ---------- the trip
// your fleets that are on their way there already. They are only told to wait if you get there together with them
export const mates = () => {
  if (!trip?.spot || !crew.length) return [];
  const { sync, spot } = trip;
  return sysOf(crew)
    .fleets.filter((f) => f.side === 'us' && !crew.includes(f) && f.plan?.to === spot)
    .map((f) => ({ f, left: ticksLeft(f), on: sync?.side === 'us' && !!sync.plan && Math.abs(ticksLeft(f) - ticksLeft(sync)) < 3 }));
};
const plan = (list: Fleet[], goal: Goal, { sync = null, at, team = null, when }: Partial<Aim> = {}) => {
  const near = goal.kind === 'star' ? [] : nearby(list, goal),
    p = near.length ? planFor(near, goal as Target, at) : null,
    far = list.filter((f) => !near.includes(f)).flatMap((f) => journeyTo(f, goal) ?? []);
  trip = null;
  if (near.length ? !p : !far.length) return;
  const sys = sysOf(near.length ? near : list),
    aim = p?.goal ?? goal;
  trip = { goal: aim, to: aim, spot: p?.spot ?? null, ways: p?.ways ?? [], low: p?.low ?? 0, at: p?.at, missed: p?.missed, n: 0, ideas: [], far, sync, team, when: aim === goal ? when : undefined, t: sys.t, changed: true };
  if (!p) return;
  // They get there as soon as they can, or together with someone. Then your own fleets wait for whoever is slowest, and an enemy is
  // there when it is there
  if (trip.sync && (crew.includes(trip.sync) || trip.sync.plan?.to !== trip.spot)) trip.sync = null;
  const along = mates().filter((m) => m.on),
    all = ideasOf(p.spot, p.ways, Math.round(Math.max(p.low, trip.sync ? ticksLeft(trip.sync) : 0))),
    n = Math.max(...all.map((i) => i.c?.n ?? 0)),
    early = along
      .filter((m) => m.left < n - 1)
      .map(({ f }) => ({ ...ideasOf(p.spot, waysTo([f], p.spot, [f.plan!.dir]), n)[0], next: f.next, mate: true }));
  Object.assign(trip, { n, ideas: [...all, ...early] });
};
// changes something about the trip, and keeps the rest
const alter = (goal: Goal) => trip && plan(crew, goal, trip);

// goes to another step. The path starts as the one you saw while you pointed, and the chevrons fade
export let turned = { at: 0, first: false }; // when that was, and whether it was to the first path
const turnTo = (to: Step) => {
  turned = { at: performance.now(), first: step === 'target' };
  [step, pointed, verb, looked, failed] = [to, null, null, false, ''];
  if (to === 'target') trip = null;
  redraw();
};
// which order this is, whatever way it is pointed at
const about = (list: Fleet[], { to, z, at, sync }: Aim) =>
  [nameOf(to), starOf(to), to.kind === 'place' && to.pos.map((x) => Math.round(x * scale())), !!z, at && Math.round(at / 5), sync?.id, ...list.map((f) => f.id)].join();
// the target is picked
export const aimAt = (aim: Aim) => {
  const list = crew,
    { to } = aim;
  plan(list, to, aim);
  if (trip) return turnTo('fleets');
  turnTo('target');
  const at = (o: Goal | null | undefined) => {
    const z = o && (isWorld(o) ? o.field : o.kind === 'fleet' ? o.in : null);
    return !!o && list.every((f) => f === o || f.with?.to === o || (isField(f.in) && f.in === z) || (o.kind === 'star' && f.in.of.star === o.star));
  };
  refused = about(list, aim);
  const going = to.kind === 'fleet' ? to.plan?.to : null;
  failed =
    at(to) ? T.already : going && (at(going) || list.includes(going as Fleet)) ? fill(T.coming, { fleet: nameOf(to) }) : fill(T.noWay, { place: nameOf(to) });
};
// what they are doing already, if that is one thing
const lookUp = (list: Fleet[]): Trip | null => {
  const sys = sysOf(list),
    to = list[0].in === sys ? list[0].plan?.to : null,
    t = sys.t;
  if (!to || !list.every((f) => f.plan?.to === to) || list[0].trip) return null;
  const all = list.map((f): Idea => {
      const p = f.plan!,
        now = (t - p.since) / sys.tick,
        end = p.path.length - 1,
        path = Array.from({ length: Math.max(2, Math.ceil(end - now) + 1) }, (_, i) => onCourse(p, Math.min(end, now + i)).p),
        n = path.length - 1;
      return { f, to, dir: p.dir, c: { ...p, path, n, T: n * sys.tick } };
    }),
    n = Math.max(...all.map((i) => i.c!.n)),
    sync = sys.fleets.find((f) => f.side === 'us' && !list.includes(f) && f.plan?.to === to && Math.abs(ticksLeft(f) - n) < 2),
    next = list[0].next?.to,
    goal = next?.kind === 'fleet' ? next : (prey(to) ?? to);
  return { goal, to: goal, spot: to, at: to.kind === 'place' ? to.wait?.at : undefined, ways: [], low: 0, n, ideas: all, far: [], sync, t, changed: false };
};
// keeps the trip up with the fleets selected, and with time, which takes a moment to stop
const keepUp = (list: Fleet[]) => {
  if (crew.length !== list.length || crew.some((f, i) => f !== list[i])) {
    const go = trip?.changed && list.some((f) => crew.includes(f)) ? trip : null;
    crew = list;
    [trip, looked] = [null, false];
    if (go) {
      turned = { at: performance.now(), first: false };
      plan(list, go.goal, go);
    }
    if (!trip) turnTo('target');
  }
  if (trip?.changed) {
    if (trip.t !== sysOf(crew).t) plan(list, trip.goal, trip);
    if (!trip) turnTo('target');
  } else if (G.t !== seen) [trip, looked] = [null, false];
  if (!trip && !looked && list.length && close() < 0.5) [trip, looked] = [lookUp(list), true];
  seen = G.t;
};
export const send = () => {
  if (!trip?.changed || step !== 'fleets') return false;
  for (const { f, to, dir, c, next } of trip.ideas) {
    if (!c) continue;
    f.stay = false;
    dispatch(f, to, dir, c, next);
  }
  for (const { f, stars, to } of trip.far) {
    f.stay = false;
    travel(f, stars, to);
  }
  if (trip.team) combine([...crew, trip.team]);
  turnTo('target');
  G.sel = [];
  return true;
};
// one step back in the order
export const undo = () => {
  if (making()) turnTo('target');
  else if (verb) verb = pointed = null;
  else return false;
  redraw();
  return true;
};

// ---------- what an order would do is shown for what you point at, the same courses as a moment ago for as long as they work
export let thought: { key: string; at: number; t: number; aim: Aim | null } = { key: '', at: 0, t: 0, aim: null };
export let far: Journey[] = [];
export let bentFrom = 0; // when the path to it begins to bend out of the chevrons
const PAUSE = 150, // how long you point at something before that, in ms
  AGAIN = 500; // how soon after one path the next is there at once, so that you can compare
let shownAt = -Infinity;
const offer = (list: Fleet[], aim: Aim, was: Idea[]) => {
  const old = (f: Fleet) => was.find((i) => i.f === f && i.c)?.c,
    { z } = aim;
  far = [];
  if (z) {
    // in a battlefield. Those that are not there go to it first
    const to = aim.to as Target,
      dirs = spread(list.map((f) => (f.in === z ? f : { ...f, pos: sub(whole(f), z.pos) })), to, false),
      near = list.filter((f) => f.in === z),
      at = (f: Fleet) => dirs[list.indexOf(f)],
      cs = courses(near, to, near.map(at), near.map(old));
    return list
      .filter((f) => f.in.of === z.of)
      .map((f): Idea => {
        if (f.in === z) return { f, z, to, dir: at(f), c: cs[near.indexOf(f)] };
        const way = to.kind === 'place' ? null : unit(add(at(f), entry(outside(f), z.world)));
        return { f, to: z.world, dir: at(f), next: { to, dir: at(f) }, c: passage(f, z.world, way, { was: old(f) }) };
      });
  }
  const near = aim.to.kind === 'star' ? [] : nearby(list, aim.to),
    p = near.length ? planFor(near, aim.to as Target, aim.at) : null;
  far = list.filter((f) => !near.includes(f)).flatMap((f) => journeyTo(f, aim.to) ?? []);
  return p ? ideasOf(p.spot, p.ways, p.low) : [];
};
// whether they are on their way there already
const same = (f: Fleet, { to, z }: Aim) =>
  (to.kind === 'star' && f.in.of.star === to.star && !f.trip) ||
  f.plan?.to === to || (f.plan && f.next?.to === to) || (!z && isWorld(to) && f.in === to.field) || f === to;
// called for every picture
export const think = () => {
  const list = chosen();
  keepUp(list);
  measure(list);
  const under = making() ? null : (pointed ?? over),
    aim = under && list.length && !(under.to.kind === 'fleet' && under.to.side === 'us' && !pointed && !under.sync) && (under.sync || !list.every((f) => same(f, under))) ? under : null,
    // empty space is all round, so only the chevrons go there until you pick it
    empty = !!aim && !aim.z && isOpen(aim.to);
  if (!aim || empty) {
    ideas = trip?.ideas ?? [];
    far = trip?.far ?? [];
    thought = { key: '', at: 0, t: 0, aim };
    return;
  }
  const key = about(list, aim),
    kept = key === thought.key,
    now = performance.now();
  if (kept ? now - thought.t < 90 || G.t === thought.at : !aim.z && now - thought.t < 60) return;
  ideas = offer(list, aim, kept ? ideas : []);
  // the path comes out of the chevrons, unless you saw another just now
  if (!kept) bentFrom = now + (now - shownAt < AGAIN ? -1e4 : PAUSE);
  thought = { key, at: G.t, t: now, aim };
  redraw();
};
export const pathShown = () => (shownAt = performance.now());
// up close an order goes at once, and what was shown is what happens
export const act = (aim: Aim) => {
  const list = chosen(),
    plans = thought.key === about(list, aim) && ideas.length ? ideas : offer(list, aim, []);
  for (const { f, z, to, dir, c, next } of plans) {
    if (z) {
      order(f, to, dir, c);
      // told to go somewhere empty, it waits there
      f.stay = to.kind === 'place';
      f.placed = to.kind === 'core';
    } else if (c) {
      f.stay = false;
      dispatch(f, to, dir, c, next);
    }
  }
  ideas = [];
  thought.key = '';
  redraw();
};
// a place on the level of the battlefield you are in, or of the system
export const openSpace = (x: number, y: number, z: Field | null): Aim | null => {
  const { s } = home();
  if (!s || crew[0]?.in.of.star !== s.star) return null;
  const spot = levelSpot(s, z ? STARS[s.star].at : s.at, x, y),
    p = spot && into(s, spot);
  if (!p) return null;
  if (z) {
    const high = z.pos[2],
      from = levelSpot(s, add(s.at, s.n, (high / RIM) * 1.42), x, y),
      q = from && sub(into(s, from), z.pos);
    return q && len(q) < 12 && len(q) > 4 ? { to: { kind: 'place', pos: q, v: [0, 0, 0] }, z } : null;
  }
  return len(p) < RIM && len(p) > 440 ? { to: { kind: 'place', pos: p, v: [0, 0, 0] } } : null;
};
// a place in the open has a height, which you can change while the order is made
export const raise = (from: Vec, by: number) => {
  const z = clamp(from[2] + by, -RIM / 2, RIM / 2);
  alter({ kind: 'place', pos: [from[0], from[1], z], v: [0, 0, 0] });
  redraw();
};

// ---------- others on their way
interface Flight {
  to: Target;
  goal: Target;
  at?: number;
  n: number;
  side: Fleet['side'];
  fleets: Fleet[];
}
// everyone else who is on the way somewhere. Those that get there together are one
const flights = (sys: System): Flight[] => {
  const l: Flight[] = [];
  for (const f of sys.fleets) {
    const to = f.plan?.to;
    if (!to || (to.kind === 'place' && to.stop) || crew.includes(f)) continue;
    const n = to.kind === 'place' && to.wait ? Math.max(0, (to.wait.at - sys.t) / sys.tick) : ticksLeft(f),
      same = l.find((o) => o.to === to && o.side === f.side && Math.abs(o.n - n) < 3),
      { to: goal, at } = besides(f);
    same ? same.fleets.push(f) : l.push({ to, goal, at, n, side: f.side, fleets: [f] });
  }
  return l;
};
// what it is called to meet them there, for a fleet that needs `low` ticks
const meetup = (sys: System, { goal, side, fleets: l, n, at }: Flight, low = 0) => {
  const by = low - n,
    late = span(Math.abs(by) * sys.tick),
    even = Math.abs(by) < 2,
    clash = goal.kind === 'fleet' || adrift(goal);
  return {
    aim: { to: goal, at, sync: l[0], when: sys.t + n * sys.tick } as Aim,
    n: side === 'us' ? Math.max(n, low) : n,
    late: side !== 'us' && by > 0 && !even,
    name: clash ? nameOf(goal) : fill(isOpen(goal) ? T.in : T.at, { fleets: listed(l), place: nameOf(goal) }),
    note: even
      ? T.together
      : side !== 'us'
        ? fill(by > 0 ? T.youLate : T.youEarly, { time: late })
        : fill(by > 0 ? T.theyWait : T.youSlow, { time: late, fleets: listed(l) }),
  };
};
// the ones that fleets of yours can go and meet, as targets
export const meetups = (sys: System, list: Fleet[]) =>
  flights(sys)
    .filter(({ goal }) => !list.includes(goal as Fleet))
    .map((o) => ({ ...o, ...meetup(sys, o, reach.get(o.goal)?.n) }))
    // two that go to meet each other are one clash, where the first of them gets to
    .filter((o, _, l) => !l.some((p) => p.name === o.name && (p.n < o.n || (p.n === o.n && l.indexOf(p) < l.indexOf(o)))));

// ---------- what a word can be
const VERBS: Verb[] = ['take', 'intercept', 'cut', 'defend', 'attack', 'join', 'leave'];
// all the places there are to go in their system, which it works out the time to
const everywhere = (list: Fleet[]): Target[] => {
  const sys = sysOf(list);
  return [
    ...new Set<Target>([
      ...sys.worlds,
      ...sys.gates,
      ...reached(sys),
      ...sys.clashes,
      ...sys.fleets.filter((f) => f.side !== 'us'),
      ...fleetsOf(sys)
        .filter((f) => f.side === 'us' && !list.includes(f))
        .map((f) => besides(f).to),
      ...clashesOf(sys)
        .map((c) => c.to)
        .filter((to) => !list.includes(to as Fleet)),
    ]),
  ];
};
const D = TEXT.fleets.doing;
// what a fleet is doing
export const doing = (f: Fleet): string => {
  const sys = f.in.of,
    to = bound(f);
  if (isField(f.in)) {
    const { world, core } = f.in,
      busy = f.in.fleets.some((g) => g.side !== f.side) || (core?.own && core.own !== f.side && core.hp > 0),
      place = world.kind === 'clash' ? world.name : `${STARS[sys.star].code} ${world.name}`;
    return fill(busy ? D.fighting : world.kind === 'clash' ? D.in : D.at, { place });
  }
  if (f.trip) return fill(D.going, { place: STARS[f.trip.stars.at(-1)!].name, time: span(routeLeft(f)) });
  if (f.plan && to && !(to.kind === 'place' && to.stop)) return fill(D.going, { place: nameOf(to), time: span(ticksLeft(f) * sys.tick) });
  if (to?.kind === 'link') return fill(D.link, { place: to.name });
  const gate = to?.kind === 'place' && to.stop && sys.gates.find((d) => apart(d.pos, f.pos) < 1000);
  return gate ? fill(D.gate, { place: gate.name }) : D.open;
};
// how long a fleet still takes through other systems
const routeLeft = (f: Fleet) => {
  const { stars } = f.trip!;
  let hours = f.plan ? ticksLeft(f) * f.in.tick : 0;
  for (let i = 0; i < stars.length - 1; i++) hours += crossing(GATE * 1.6);
  return hours;
};
export interface Option {
  name: string;
  note?: string;
  time?: string;
  can: boolean;
  on?: boolean;
  aim?: Aim;
  set: () => void;
}
interface Thing extends Omit<Option, 'set'> {
  aim: Aim;
  n?: number;
  here: boolean;
}
const linkName = (l: Link) => l.name;
// what a verb can be about. The ones that can't be picked say why
export const objects = (verb: Verb, list: Fleet[]): Thing[] => {
  const sys = sysOf(list),
    from = (o: Target) => reach.get(o.kind === 'fleet' && isField(o.in) ? o.in.world : o)?.n,
    then = (o: Target) => sys.t + (from(o) ?? 0) * sys.tick,
    row = (to: Target, note: string, more: Partial<Thing> & { ok?: boolean } = {}): Thing => {
      const z = isWorld(to) ? to.field : to.kind === 'fleet' ? to.in : null,
        here = !!z && z !== (sys as unknown) && list.every((f) => f.in === z),
        n = from(to);
      return { name: nameOf(to), note, here, n, can: !here && !!n, time: here ? T.here : n ? time(n, sys) : '', aim: { to }, ...more };
    },
    threat = (to: Target) => {
      const [e] = sys.fleets.filter((e) => e.side !== 'us' && e.plan?.to === to).sort((d, e) => ticksLeft(d) - ticksLeft(e));
      return e ? fill(T.threat, { fleet: e.name, time: time(ticksLeft(e), sys) }) : T.noThreat;
    },
    met = meetups(sys, list).filter((o) => o.goal.kind !== 'fleet' && !adrift(o.goal)),
    meeting = (o: (typeof met)[number]) => row(o.goal, o.note, { name: o.name, aim: o.aim });
  if (verb === 'take')
    return sys.worlds
      .filter((b) => owner(b) !== 'us')
      .map((b) => {
        const foes = foesIn(b.field, 'us');
        return row(b, [foes.length ? fill(T.against, { fleets: listed(foes) }) : T.nobodyThere, ...chances(b, from(b) ?? 0)].join('. '));
      });
  if (verb === 'cut')
    return reached(sys)
      .filter((l) => inReach(sys, l, then(l)) && linked(sys, l) !== 'us')
      .sort((l, m) => Number(!!linked(sys, m)) - Number(!!linked(sys, l)))
      .map((l) => row(l, chances(l, from(l) ?? 0).join('. '), { name: linkName(l) }));
  if (verb === 'intercept') return met.filter((o) => o.side !== 'us').map(meeting);
  if (verb === 'defend')
    return [...sys.worlds.filter((b) => owner(b) === 'us'), ...sys.pairs.filter((l) => linked(sys, l, then(l)) === 'us')].map((o) => row(o, threat(o)));
  if (verb === 'leave') return sys.gates.map((d) => row(d, ''));
  if (verb === 'attack') return sys.fleets.filter((f) => f.side !== 'us').map((e) => row(e, doing(e), { name: e.name }));
  const sides = (who: Fleet[]) => fill(T.sides, { yours: listed(who.filter((f) => f.side === 'us')), enemy: listed(who.filter((f) => f.side !== 'us')) });
  return [
    ...clashesOf(sys)
      .filter(({ to, who }) => !list.includes(to as Fleet) && !who.every((f) => f.side !== 'us' || list.includes(f)))
      .map(({ to, name, who }) => row(to, sides(who), { name, aim: meetups(sys, list).find((o) => o.goal === to)?.aim ?? { to } })),
    ...met.filter((o) => o.side === 'us').map(meeting),
    ...sys.fleets
      .filter((f) => f.side === 'us' && (!f.plan || (f.plan.to.kind === 'place' && f.plan.to.stop)) && !list.includes(f))
      .map((f) => row(besides(f).to, doing(f), { name: f.name, aim: { ...besides(f), team: f } })),
  ];
};
// the words for a trip, or for what would be one
const said = ({ to, team, sync, when }: Aim, sys: System): [Verb, string] => {
  const with_ = sync && flights(sys).find((o) => o.fleets.includes(sync));
  if (team) return ['join', team.name];
  if (to.kind === 'star' || to.kind === 'gate') return ['leave', to.name];
  if (to.kind === 'fleet') return when || to.side === 'us' ? ['join', nameOf(to)] : ['attack', to.name];
  if (to.kind === 'clash') return ['join', to.name];
  if (with_) return [with_.side === 'us' ? 'join' : 'intercept', meetup(sys, with_).name];
  if (to.kind === 'link') return [linked(sys, to) === 'us' ? 'defend' : 'cut', to.name];
  if (to.kind !== 'planet') return ['go', T.open];
  const away = to.field.of !== sys ? STARS[to.field.of.star].code + ' ' : '';
  return [owner(to) === 'us' ? 'defend' : 'take', away + to.name];
};
// how long before or after others something gets to a place after n ticks, the closest first
const timing = (sys: System, to: Target, n: number) => {
  if (to.kind === 'place') return to.wait ? [fill(T.early, { time: span(to.wait.at - sys.t - n * sys.tick) })] : [];
  if (!isWorld(to) && to.kind !== 'link') return [];
  return sys.fleets
    .filter((e) => e.side !== 'us' && e.plan?.to === to)
    .map((e) => ({ fleet: e.name, by: n - ticksLeft(e) }))
    .sort((a, b) => Math.abs(a.by) - Math.abs(b.by))
    .map(({ fleet, by }) => fill(Math.abs(by) < 2 ? T.same : by < 0 ? T.before : T.after, { fleet, time: time(Math.abs(by), sys) }));
};
// which crews can get to where a trip ends, by the time it gets there
const chances = (to: Goal, n: number): string[] => {
  if (to.kind === 'link') {
    const sys = to.a.field.of,
      t = sys.t + n * sys.tick,
      [end] = flips(sys, to, 7000),
      who = linked(sys, to),
      names = { a: to.a.name, b: to.b.name };
    return [
      !inReach(sys, to, t) ? T.tooFar : !who ? fill(T.noUse, names) : who === 'us' ? T.keeps : fill(T.cuts, names),
      ...(end ? [fill(T.parts, { time: span(end) })] : []),
    ];
  }
  if (to.kind !== 'planet') return [];
  const sys = to.field.of,
    t = sys.t + n * sys.tick,
    from = (side: Fleet['side'], siege?: { b: World; dirs: Vec[] }) => senders(to, side, { t, siege }),
    mine = from('us'),
    yours = mine.length ? fill(T.yourCrews, { planets: listed(mine) }) : sys.worlds.some((b) => owner(b) === 'us') ? T.farCrews : T.noCrews,
    list = [...new Set([...nearby(crew, to), ...(making() ? mates().filter((m) => m.on).map((m) => m.f) : []), ...fleetsIn(to.field, 'us')])];
  if (owner(to) !== 'them' || !list.length) return [yours];
  // once they are there they go round to the best sides of it
  const siege = { b: to, dirs: siegeSides(list, to, 'us', list.map((f) => entry(outside(f), to)), t) },
    all = from('them'),
    left = from('them', siege),
    home = fleetsIn(to.field, 'them');
  return [
    left.length ? fill(T.crews, { planets: listed(left) }) : all.length ? fill(T.stopped, { planets: listed(all) }) : T.only,
    ...(home.length && all.length ? [fill(T.through, { fleets: listed(home) })] : []),
    ...(mending(to, 'them', { t, siege }) >= breaking(list) ? [T.faster] : []),
    yours,
  ];
};
// how many ticks from now a trip comes to its fight
export const meets = ({ spot, n }: Trip, sys: System) =>
  spot?.kind === 'place' && spot.wait ? Math.max(0, Math.round((spot.wait.at - sys.t) / sys.tick)) : n;
export const hoursOf = (t: Pick<Trip, 'n' | 'far'>, sys: System) => Math.max(t.n * sys.tick, ...t.far.map((j) => j.hours));
// what else there is to know about a trip
const remarks = (t: Trip, sys: System) => {
  const lost = crew.filter((f) => !t.ideas.some((i) => i.f === f && i.c) && !t.far.some((j) => j.f === f));
  return [
    lost.length && fill(T.noWayFor, { fleets: listed(lost) }),
    t.missed && fill(T.missed, { fleet: t.missed.name }),
    fill(T.arrival, { time: span(hoursOf(t, sys)) }),
    ...chances(t.goal, t.n),
    ...(t.spot ? timing(sys, t.spot, t.n) : []),
    ...t.ideas.filter((i) => i.mate && i.c).map(({ f }) => fill(T.waits, { fleet: f.name, time: time(t.n - ticksLeft(f), sys) })),
  ]
    .filter(Boolean)
    .join('. ');
};
// your other fleets, to go along or not. Those that stay together go together, and one that you are to meet is there already
const company = (list: Fleet[], t: Trip): Option[] => {
  const met = t.sync ? (flights(sysOf(list)).find((o) => o.fleets.includes(t.sync!))?.fleets ?? []) : [],
    own = living('us').filter((f) => !band(list[0]).includes(f) && !met.includes(f) && f !== t.team && f !== t.goal);
  return [...new Set(own.map((f) => band(f)[0]))].map((f) => {
    const all = band(f),
      ids = all.map((f) => f.id),
      on = ids.every((i) => G.sel.includes(i)),
      there = all.every((f) => (isWorld(t.goal) && f.in === t.goal.field) || (t.goal.kind === 'star' && f.in.of.star === t.goal.star));
    return {
      name: listed(all),
      note: there ? T.already : (all[0].in.of !== sysOf(list) ? STARS[all[0].in.of.star].code + ', ' : '') + doing(f),
      on,
      can: !there,
      set: () => {
        failed = '';
        G.sel = on ? G.sel.filter((i) => !ids.includes(i)) : [...G.sel, ...ids];
        redraw();
      },
    };
  });
};
// what there is to pick from at the step you are on
const answers = (list: Fleet[]): Option[] => {
  if (trip?.changed) return company(list, trip);
  if (verb)
    return objects(verb, list).map((o) => ({
      ...o,
      set: () => {
        pointed = null;
        aimAt(o.aim);
      },
    }));
  // it takes a moment to work out how far everything is, and before that there is nothing to say about what it can't do
  const ready = everywhere(list).every((to) => reach.has(to));
  return VERBS.map((v) => {
    const l = objects(v, list).filter((o) => o.can);
    return {
      name: T.verbs[v],
      note: l.length ? l.map((o) => o.name).join(', ') : ready ? T.none[v as keyof typeof T.none] : '',
      can: l.length > 0,
      set: () => {
        [verb, failed] = [v, ''];
        redraw();
      },
    };
  });
};
export const point = (aim: Aim | null) => {
  if (pointed !== aim) redraw();
  pointed = aim;
};

export interface Word {
  text: string;
  ask?: boolean; // the one you are on
  set?: () => void; // goes back to where you picked it
}
export interface Sentence {
  step: string;
  words: Word[];
  notes: string;
  rows: Option[];
  can: boolean;
}
// the order as it stands, for the window: its words, what else there is to know, and what the word you are on could be
export const sentence = (): Sentence | null => {
  const list = chosen();
  if (!list.length || crew[0] !== list[0] || G.over || (close() > 0.5 && !making())) return null;
  const on = making() ? trip : null,
    sys = sysOf(list),
    own = band(list[0]),
    others = list.filter((f) => !own.includes(f)),
    // what a click would do is all there is to see while you point at it on the map, but empty space is no such thing
    at = !on && !pointed && over && !over.z && (over.sync || !isOpen(over.to)) && !(over.to.kind === 'fleet' && over.to.side === 'us') && !list.every((f) => same(f, over!)) ? over : null,
    [does, what] = on ? said({ ...on, to: on.goal }, sys) : at ? said(at, sys) : [verb, null],
    rows = at ? [] : answers(list),
    hours = at && !at.sync ? (far.length ? Math.max(...far.map((j) => j.hours)) : (reach.get(at.to as Target)?.n ?? 0) * sys.tick) : 0,
    no = failed && (!at || refused === about(list, at)) ? failed : '',
    words: Word[] = [
      { text: `${listed(on ? own.filter((f) => list.includes(f)) : list)},` },
      does ? { text: T.verbs[does], set: () => turnTo('target') } : { text: T.doWhat, ask: true },
    ];
  if (what)
    words.push({
      text: what,
      set:
        does === 'go'
          ? undefined
          : () => {
              turnTo('target');
              verb = does;
            },
    });
  else if (does) words.push({ text: T.what, ask: true });
  if (on) words.push({ text: others.length ? fill(T.with, { fleets: listed(others) }) : does === 'join' ? T.nobody : T.alone, ask: rows.length > 0 });
  const hint = at?.sync ? meetups(sys, list).find((o) => o.aim.sync === at.sync)?.note : at && chances(at.to, reach.get(at.to as Target)?.n ?? 0).join('. ');
  return {
    step: T.steps[on ? step : 'target'],
    words,
    notes: on
      ? [failed, remarks(on, sys)].filter(Boolean).join('. ')
      : no ||
        (at
          ? [hours && fill(T.arrival, { time: span(hours) }), hint].filter(Boolean).join('. ')
          : trip && !verb
            ? fill(T.now, { order: said({ ...trip, to: trip.goal }, sys).map((x, i) => (i ? x : T.verbs[x as Verb])).join(' '), time: time(meets(trip, sys), sys) })
            : ''),
    rows,
    can: !!on,
  };
};
