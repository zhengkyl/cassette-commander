// ---------- orders. An order is a sentence: who does what, to what, and with whom. Each word is picked from a few that make sense, and a
// click on the map fills in the same words. It takes two steps, the target and who goes along, and goes once you say so
import { clamp, type Vec } from '../maths.ts';
import { fill, TEXT } from '../text.ts';
import { close, scale } from '../view/camera.ts';
import { redraw } from '../view/stage.ts';
import { onCourse, ticksLeft } from '../war/courses.ts';
import { RIM } from '../war/galaxy.ts';
import { type Aim, type Goal, type Idea, ideasOf, type Journey, journeys, nearby, planFor, starOf, sysOf } from '../war/routes.ts';
import { type Fleet, isField, isWorld, type Target } from '../war/space.ts';
import { chasers, clashName, combine, dispatch, prey, travel, type Way, waysTo } from '../war/systems.ts';
import { G } from '../war/war.ts';

const T = TEXT.orders;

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

export type Verb = keyof typeof T.verbs;
type Step = 'target' | 'fleets';
export let trip: Trip | null = null,
  verb: Verb | null = null, // what you want them to do, before it is clear to what
  pointed: Aim | null = null, // the target in the list that the pointer is on
  crew: Fleet[] = [], // the fleets it is for
  failed = '', // why the last target you picked can't be one
  refused = ''; // and which that was
let step: Step = 'target',
  looked = false,
  seen = -1; // the time of the last picture

export const making = () => !!trip?.changed;
// time slows down to real time while you choose where fleets go, but not in the middle of a battle
export const choosing = () => G.sel.length > 0 && !G.over && (close() < 0.5 || making());

export const listed = (l: { name: string }[]) =>
  l.length > 1 ? `${l.slice(0, -1).map((x) => x.name).join(', ')} ${T.and} ${l.at(-1)!.name}` : (l[0]?.name ?? '');
// a fleet that another is on its way to meet goes by the name of their clash
export const nameOf = (to: Goal): string => {
  const f = (to.kind === 'place' && to.wait?.e) || (to.kind === 'fleet' ? to : null);
  if (f) return chasers(f).some((g) => !making() || !crew.includes(g)) ? clashName(f) : f.name;
  return to.kind === 'place' ? T.open : (to as { name: string }).name;
};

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
    far = journeys(list, goal);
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
export const turnTo = (to: Step) => {
  turned = { at: performance.now(), first: step === 'target' };
  [step, pointed, verb, looked, failed] = [to, null, null, false, ''];
  if (to === 'target') trip = null;
  redraw();
};
// which order this is, whatever way it is pointed at
export const about = (list: Fleet[], { to, z, at, sync }: Aim) =>
  [nameOf(to), starOf(to, list), to.kind === 'place' && to.pos.map((x) => Math.round(x * scale())), !!z, at && Math.round(at / 5), sync?.id, ...list.map((f) => f.id)].join();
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
// keeps the trip up with the fleets selected, and with time, which still goes on slowly
export const keepUp = (list: Fleet[]) => {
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

// the word you pick or point at in the window
export const pickVerb = (v: Verb) => {
  [verb, failed] = [v, ''];
  redraw();
};
export const point = (aim: Aim | null) => {
  if (pointed !== aim) redraw();
  pointed = aim;
};
// someone else goes along, or stays
export const takeAlong = (ids: number[], on: boolean) => {
  failed = '';
  G.sel = on ? [...G.sel, ...ids] : G.sel.filter((i) => !ids.includes(i));
  redraw();
};
// a place in the open has a height, which you can change while the order is made
export const raise = (from: Vec, by: number) => {
  const z = clamp(from[2] + by, -RIM / 2, RIM / 2);
  alter({ kind: 'place', pos: [from[0], from[1], z], v: [0, 0, 0] });
  redraw();
};
