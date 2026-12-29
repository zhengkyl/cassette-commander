// ---------- the enemy. In a system it goes where it can break more than the crews mend, and cuts off what it can't. It looks a trip ahead,
// since the planets will have moved by then. Fleets with nothing left to do go on to the nearest system where there is something
import { apart, unit, type Vec } from '../maths.ts';
import { breaking, cutter, FULL, type Then, inReach, linked, mending, siegeSides } from './crews.ts';
import { jumpsFrom, other, type Side, STARS, wayTo } from './galaxy.ts';
import { adrift, EDGE, type Fleet, fleetsIn, fleetsOf, foesIn, isField, isWorld, type Link, lost, owner, settleLink, type System, weight, whole, type World } from './space.ts';
import { entry, outside, sendAll, travel } from './systems.ts';
import { G } from './war.ts';

type Job = World | Link | Fleet;

export const command = (sys: System, side: Side) => {
  const foe = other(side),
    mine = fleetsOf(sys).filter((f) => f.side === side && !f.trip);
  if (!mine.length) return;
  const t = sys.t + 220, // about a trip from now
    then: Then = { t },
    going = (to: Job) => mine.filter((f) => f.plan?.to === to || f.with?.to === to || (isWorld(to) && f.in === to.field)),
    there = (to: Job) =>
      weight(
        isWorld(to) ? foesIn(to.field, side) : to.kind === 'fleet' ? [to] : sys.fleets.filter((f) => f.side === foe && apart(f.pos, to.pos) < EDGE * 2),
      ),
    // the side of it that a fleet is on, or will be
    where = (f: Fleet, to: World): Vec | null => (f.plan ? f.plan.dir : f.in === to.field ? unit(f.pos) : null),
    own = (to: Job, go: Fleet[]) => go.map((f) => entry(outside(f), to)),
    // what it takes to win there: more than the fleets, and to break a planet before its guns do too much
    enough = (to: Job, list: Fleet[]) => {
      const need = there(to) * 1.2;
      if (!isWorld(to) || !to.field.core || owner(to) !== foe) return weight(list) >= need + 6;
      if (weight(list) < need + 6) return false;
      const go = list.filter((f) => !where(f, to)),
        dirs = [...list.map((f) => where(f, to)).filter((d) => !!d), ...(go.length ? siegeSides(go, to, side, own(to, go), t) : [])],
        net = breaking(list) - mending(to, foe, { t, siege: { b: to, dirs } }) - there(to);
      return net > 0 && to.field.core.hp / net < 45;
    },
    // cutting it would leave a planet with less help
    useful = (l: Link) => linked(sys, l, t) === foe && [l.a, l.b].some((b) => mending(b, foe, { t, cut: l }) < mending(b, foe, then)),
    coming = (b: World) => sys.fleets.some((g) => g.side === foe && g.plan?.to === b),
    // a fleet that is nearly gone goes to one of its planets, and waits for crews there
    worn = (f: Fleet) => f.ships.length < (isField(f.in) && owner(f.in.world) === side ? FULL - 1 : 5),
    stays = (f: Fleet) => {
      if (f.plan) return true;
      if (!isField(f.in)) return f.with?.to.kind === 'link' && useful(f.with.to);
      const b = f.in.world,
        foes = there(b);
      if (foes) return foes < weight(going(b)) * 2.2;
      if (adrift(b)) return false;
      return owner(b) === side ? coming(b) || worn(f) : enough(b, going(b));
    },
    free = mine.filter((f) => !stays(f)),
    jobs: { to: Job; go: Fleet[]; good: number }[] = [];
  if (!free.length) return;
  const home = sys.worlds.filter((b) => owner(b) === side && !there(b)),
    [tired] = free.filter(worn);
  if (tired && home.length) {
    const to = home.reduce((a, b) => (apart(whole(tired), b.pos) < apart(whole(tired), a.pos) ? b : a));
    return sendAll([tired], to, own(to, [tired]));
  }
  const job = (to: Job, good: number) => {
    const has = going(to),
      far = (f: Fleet) => apart(whole(f), to.pos),
      near = free.filter((f) => !isWorld(to) || f.in !== to.field).sort((f, h) => far(f) - far(h)),
      go: Fleet[] = [];
    if (has.length && enough(to, has)) return;
    while (near.length && !(go.length && enough(to, [...has, ...go]))) go.push(near.shift()!);
    if (!go.length || !enough(to, [...has, ...go])) return;
    const helped = isWorld(to) && to.kind === 'planet' ? mending(to, side, then) * 0.3 : 0;
    jobs.push({ to, go, good: good - there(to) * 0.15 - go.length * 1.5 - (far(go[0]) / 2000) * 3 + helped + Math.random() * 3 });
  };
  for (const b of sys.worlds) {
    if (owner(b) !== side) job(b, owner(b) ? 18 : 13);
    else if (there(b) || coming(b)) job(b, 17);
  }
  for (const l of sys.pairs) {
    if (!inReach(sys, l)) continue;
    settleLink(l, sys.t);
    if (useful(l)) job(l, 11);
    const g = linked(sys, l) === side && cutter(sys, l);
    if (g) job(g, 14);
  }
  for (const b of sys.clashes) if (fleetsIn(b.field, side).length) job(b, 11);
  const best = jobs.sort((a, b) => b.good - a.good)[0];
  if (best) return sendAll(best.go, best.to, own(best.to, best.go));
  moveOn(sys, side, free);
};

// what there is for a side in a system: planets to take, and planets of its own to help
const wanted = (sys: System, side: Side) => {
  const foes = weight(fleetsOf(sys).filter((f) => f.side !== side)),
    held = sys.worlds.filter((b) => owner(b) === side).length;
  return { foes, trouble: foes > 0 && held > 0, left: sys.worlds.length - held };
};
const moveOn = (sys: System, side: Side, free: Fleet[]) => {
  const jumps = jumpsFrom(sys.star),
    all = G.fleets.filter((f) => f.side === side && !lost(f)),
    // who is there already, or on the way
    going = (star: number) => weight(all.filter((f) => (f.trip ? f.trip.stars.at(-1) : f.in.of.star) === star)),
    list = STARS.filter(({ star }) => star !== sys.star)
      .map(({ star }) => ({ star, ...wanted(G.systems[star], side), near: jumps[star] }))
      .filter(({ star, left, foes, trouble }) => (left || trouble) && weight(free) + going(star) > foes * 0.9)
      .map((o) => ({ ...o, good: (o.trouble ? 3 : 0) - o.near * 1.5 - (going(o.star) && !o.foes ? 2 : 0) + Math.random() }))
      .sort((a, b) => b.good - a.good)[0];
  if (!list) return;
  // no more than it takes, so that it spreads over the sector
  const go: Fleet[] = [];
  for (const f of free) if (!go.length || weight(go) + going(list.star) < list.foes * 1.3) go.push(f);
  for (const f of go) travel(f, wayTo(sys.star, list.star), null);
};
