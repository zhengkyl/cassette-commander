// ---------- how fleets get to a target together, across a battlefield, a system or several
import { add, angle, apart, cross, mul, square, sub, towards, unit, type Vec } from '../maths.ts';
import { courses, ticksLeft } from './courses.ts';
import { firstWeak } from './fleets.ts';
import { STARS, wayTo } from './galaxy.ts';
import { bodyAt, type Course, type Field, type Fleet, isField, isWorld, type Place, type Target, whole, type World } from './space.ts';
import { ambush, arriveAt, bound, entry, outside, passage, type Way, waysTo } from './systems.ts';
import { systemAt } from './war.ts';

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

export const sysOf = (list: Fleet[]) => list[0].in.of;
export const isOpen = (to: Goal): to is Place => to.kind === 'place' && !to.wait;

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
export const planFor = (list: Fleet[], to: Target, at?: number): Draft | null => {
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
export const ideasOf = (to: Target, ways: Way[], n: number): Idea[] =>
  arriveAt(ways, n).map((c, i) => ({ f: ways[i].f, to, dir: c?.dir ?? ways[i].dir, c }));

// from one side of a system to another, for a fleet that comes in as fast as they fly through a gate
export const crossing = (d: number) => (2 * (Math.sqrt(400 + 0.47 * d) - 20)) / 0.47;
const journeyTo = (f: Fleet, goal: Goal, star: number): Journey | null => {
  const from = f.in.of,
    stars = wayTo(from.star, star),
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
// the star a goal is at. A place in the open is where the fleets are
export const starOf = (goal: Goal, list: Fleet[]): number =>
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
            : list[0]?.in.of.star;
// the fleets that are in the system of their goal, and the ways of the others to it
export const nearby = (list: Fleet[], to: Goal) => list.filter((f) => f.in.of.star === starOf(to, list));
export const journeys = (list: Fleet[], to: Goal) => {
  const star = starOf(to, list);
  return list.filter((f) => f.in.of.star !== star).flatMap((f) => journeyTo(f, to, star) ?? []);
};

// what fleets would do to get to a target, by the same courses as a moment ago for as long as they work
export const offer = (list: Fleet[], aim: Aim, was: Idea[]): { ideas: Idea[]; far: Journey[] } => {
  const old = (f: Fleet) => was.find((i) => i.f === f && i.c)?.c,
    { z } = aim;
  if (z) {
    // in a battlefield. Those that are not there go to it first
    const to = aim.to as Target,
      dirs = spread(list.map((f) => (f.in === z ? f : { ...f, pos: sub(whole(f), z.pos) })), to, false),
      near = list.filter((f) => f.in === z),
      at = (f: Fleet) => dirs[list.indexOf(f)],
      cs = courses(near, to, near.map(at), near.map(old));
    const ideas = list
      .filter((f) => f.in.of === z.of)
      .map((f): Idea => {
        if (f.in === z) return { f, z, to, dir: at(f), c: cs[near.indexOf(f)] };
        const way = to.kind === 'place' ? null : unit(add(at(f), entry(outside(f), z.world)));
        return { f, to: z.world, dir: at(f), next: { to, dir: at(f) }, c: passage(f, z.world, way, { was: old(f) }) };
      });
    return { ideas, far: [] };
  }
  const near = aim.to.kind === 'star' ? [] : nearby(list, aim.to),
    p = near.length ? planFor(near, aim.to as Target, aim.at) : null;
  return { ideas: p ? ideasOf(p.spot, p.ways, p.low) : [], far: journeys(list, aim.to) };
};
