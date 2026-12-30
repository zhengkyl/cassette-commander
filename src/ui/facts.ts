// ---------- what there is to say about fleets, targets and trips
import { apart, type Vec } from '../maths.ts';
import { fill, TEXT } from '../text.ts';
import { crew, listed, making, mates, nameOf, type Trip } from './orders.ts';
import { reach } from './preview.ts';
import { ticksLeft } from '../war/courses.ts';
import { breaking, flips, inReach, linked, mending, senders, siegeSides } from '../war/crews.ts';
import { GATE, STARS } from '../war/galaxy.ts';
import { span } from '../war/names.ts';
import { type Aim, crossing, type Goal, isOpen, nearby } from '../war/routes.ts';
import { adrift, type Fleet, fleetsIn, isField, isWorld, owner, type System, type Target, type World } from '../war/space.ts';
import { besides, bound, entry, outside } from '../war/systems.ts';

const T = TEXT.orders;
export const time = (ticks: number, sys: System) => span(ticks * sys.tick);

interface Flight {
  to: Target;
  goal: Target;
  at?: number;
  n: number;
  side: Fleet['side'];
  fleets: Fleet[];
}
// everyone else who is on the way somewhere. Those that get there together are one
export const flights = (sys: System): Flight[] => {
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
export const meetup = (sys: System, { goal, side, fleets: l, n, at }: Flight, low = 0) => {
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
export const chances = (to: Goal, n: number): string[] => {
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
export const remarks = (t: Trip, sys: System) => {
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
