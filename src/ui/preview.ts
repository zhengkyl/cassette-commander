// ---------- how far everything is, and what an order would do. It is shown for what you point at
import { add, len, sub } from '../maths.ts';
import { about, crew, keepUp, making, pointed, trip } from './orders.ts';
import { close, home, levelSpot } from '../view/camera.ts';
import { redraw } from '../view/stage.ts';
import { reached } from '../war/crews.ts';
import { order } from '../war/fleets.ts';
import { into, RIM, STARS } from '../war/galaxy.ts';
import { type Aim, type Idea, isOpen, type Journey, nearby, offer, planFor, sysOf } from '../war/routes.ts';
import { type Field, type Fleet, fleetsOf, isWorld, type Target } from '../war/space.ts';
import { besides, clashesOf, dispatch } from '../war/systems.ts';
import { chosen, G } from '../war/war.ts';

export let over: Aim | null = null; // the target on the map that the pointer is on
export const setOver = (aim: Aim | null) => {
  over = aim;
};

// all the places there are to go in their system, which it works out the time to
export const everywhere = (list: Fleet[]): Target[] => {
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
// how many ticks each place is from the fleets selected. They are worked out one at a time, since each takes a moment
export const reach = new Map<Target, { n?: number; when: number; t: number; who: string }>();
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

export let ideas: Idea[] = [], // what the fleets selected would do
  far: Journey[] = []; // and those in other systems
export let thought: { key: string; at: number; t: number; aim: Aim | null } = { key: '', at: 0, t: 0, aim: null };
export let bentFrom = 0; // when the path to it begins to bend out of the chevrons
const PAUSE = 150, // how long you point at something before that, in ms
  AGAIN = 500; // how soon after one path the next is there at once, so that you can compare
let shownAt = -Infinity;
// whether they are on their way there already
export const same = (f: Fleet, { to, z }: Aim) =>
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
  ({ ideas, far } = offer(list, aim, kept ? ideas : []));
  // the path comes out of the chevrons, unless you saw another just now
  if (!kept) bentFrom = now + (now - shownAt < AGAIN ? -1e4 : PAUSE);
  thought = { key, at: G.t, t: now, aim };
  redraw();
};
export const pathShown = () => (shownAt = performance.now());
// up close an order goes at once, and what was shown is what happens
export const act = (aim: Aim) => {
  const list = chosen(),
    plans = thought.key === about(list, aim) && ideas.length ? ideas : offer(list, aim, []).ideas;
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
