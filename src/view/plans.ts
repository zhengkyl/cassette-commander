// ---------- what an order would do: chevrons while you choose, then the paths, and at the end of one a ghost of what they go to, where and
// when they get there. On the orbits it shows how long planets can help each other
import { add, clamp, mix, sub, TAU, unit, type Vec } from '../maths.ts';
import { still } from '../page.ts';
import { C } from '../settings.ts';
import { fill, TEXT } from '../text.ts';
import { hoursOf, meets, meetups } from '../ui/facts.ts';
import { making, mates, nameOf, trip, turned } from '../ui/orders.ts';
import { bentFrom, far, ideas, over, pathShown, thought } from '../ui/preview.ts';
import { type Aim, type Goal, type Idea, isOpen, starOf } from '../war/routes.ts';
import { scale } from './camera.ts';
import { type At, brackets, circle, disc, pen, pinch, stamp, trace } from './draw.ts';
import { look, points } from './local.ts';
import { bodies, tag, type Tag, take } from './marks.ts';
import { cx, cy, g, redraw } from './stage.ts';
import { onCourse } from '../war/courses.ts';
import { beyond, cutter, inReach, shut, spans } from '../war/crews.ts';
import { STARS } from '../war/galaxy.ts';
import { span } from '../war/names.ts';
import { bodyAt, isWorld, type Link, middle, owner, type System, type Target, type World } from '../war/space.ts';
import { chosen } from '../war/war.ts';

const BEND = 700; // how long a path takes to bend out of the chevrons, in ms
// those you can pick have a frame round their name
export let ghosts: { aim: Aim; x: number; y: number; tag: Tag }[] = [];
export const clearGhosts = () => {
  ghosts = [];
};

// what you picked, or point at
export const goalOf = (): Goal | null => (making() ? trip!.goal : (thought.aim?.to ?? trip?.goal ?? null));
const markOf = (id: string) => bodies.find((q) => q.b === id);

// chevrons run straight from a fleet to what you point at, for as long as you choose
export const chevrons = (p: At, q: At, a: number, from = 15, to = 14) => {
  if (!p || !q || a <= 0) return;
  const long = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1,
    [ux, uy] = [(q[0] - p[0]) / long, (q[1] - p[1]) / long],
    end = long - to;
  redraw();
  for (let d = from + (still.matches ? 0 : (performance.now() / 55) % 11); d < end; d += 11) {
    const at = (back: number, side: number) => [p[0] + ux * (d - back) - uy * side, p[1] + uy * (d - back) + ux * side];
    // they fade in and out at the ends
    pen(C.orders, a * Math.min(1, (d - from) / 14, (end - d) / 8), 1.4);
    trace([at(4, 5), at(0, 0), at(4, -5)]);
  }
};
// how far a path is on its way out of the chevrons, from 0 to 1
const bent = () => {
  const x = still.matches ? 1 : clamp((performance.now() - bentFrom) / BEND, 0, 1);
  if (x < 1) redraw();
  return x * x * (3 - 2 * x);
};

// where a target is n ticks from now
const later = (sys: System, to: Target, n: number): Vec => {
  const t = sys.t + n * sys.tick,
    e = to.kind === 'place' && to.wait ? to.wait.e : to;
  if (e.kind === 'fleet') return e.plan ? onCourse(e.plan, (t - e.plan.since) / sys.tick).p : e.pos;
  return e.kind === 'link' ? middle(e, t) : isWorld(e) ? bodyAt(e, t) : e.pos;
};
const sample = (path: Vec[], n = 60) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const at = (i / n) * (path.length - 1),
      j = Math.floor(at);
    return mix(path[j], path[Math.min(j + 1, path.length - 1)], at - j);
  });
// a path on its way there. It ends at the ghost all the while
const bending = (c: Vec[], end: Vec, e: number) => {
  if (e === 1) return c;
  const l = sample(c),
    off = sub(end, mix(end, l.at(-1)!, e));
  return l.map((p, i) => add(mix(mix(c[0], end, i / 60), p, e), off, i / 60));
};

// what they go to, where and when they get there, at the end of a path
const drawGhost = (sys: System, to: Target, n: number, col: string, a: number, text: string, hours = n * sys.tick, aim?: Aim, late?: boolean) => {
  // the way it goes until then leads to it
  const way = (i: number) => later(sys, to, n * (1 - i)),
    q = look(way(0));
  if (!q) return;
  const [x, y] = q,
    e = to.kind === 'place' ? to.wait?.e : to.kind === 'fleet' ? to : null;
  if (!isOpen(to)) {
    pen(col, 0.7 * a, 1.4, [2, 5]);
    trace(Array.from({ length: 21 }, (_, i) => look(way(i / 20))));
  }
  pen(col, 0.9 * a, 1.3, [3, 3]);
  if (e) stamp('fleet', x, y, 5.5, { a: points(way(0), sub(way(0), way(0.05))), full: false, clear: true });
  else if (to.kind === 'link') {
    const ends = [to.a, to.b].map((b) => look(mix(way(0), bodyAt(b, sys.t + n * sys.tick), 0.4)));
    pinch(x, y, points(way(0), sub(...([to.a, to.b].map((b) => bodyAt(b, sys.t + n * sys.tick)) as [Vec, Vec]))));
    for (const b of ends) trace([q, b]);
  } else if (isWorld(to)) circle(x, y, 9);
  else brackets(x, y, 7);
  if (isWorld(to)) {
    pen(C.planets, 0.45 * a);
    disc(x, y, 4);
  }
  take(x, y, 10);
  const on = !!aim && !!over?.sync && over.sync === aim.sync,
    t = tag(x, y, 13, `${text}, ${span(hours)}`, aim ? 9 : 8, {
      key: 'ghost' + (aim?.sync?.id ?? '') + text,
      col,
      a: late && !on ? 0.5 : a,
      hops: true,
      button: !!aim,
      on,
    });
  if (aim) ghosts.push({ aim, x, y, tag: t });
};

// ---------- the order you are making, or what one would do
export const drawPlans = (sys: System, a: number) => {
  const picks = !!trip && ideas === trip.ideas,
    aim = thought.aim,
    goal = goalOf(),
    sending = ideas.filter((i): i is Idea & { c: NonNullable<Idea['c']> } => !!i.c && !i.z),
    first = sending[0],
    e = making() || !picks ? bent() : 1,
    from = (id: number) => {
      const m = markOf('f' + id);
      return m ? [m.x, m.y] : null;
    },
    here = goal && goal.kind !== 'star' && starOf(goal, chosen()) === sys.star ? goal : null,
    n = picks && trip!.spot ? meets(trip!, sys) : Math.max(0, ...sending.map((i) => i.c.n)),
    when = (picks ? trip?.when : aim?.when) ?? 0,
    now = here && look(when ? later(sys, here as Target, (when - sys.t) / sys.tick) : here.kind === 'fleet' && here.in.world ? here.in.world.pos : here.pos);
  if (here && now) {
    const [x, y] = now,
      open = isOpen(here);
    pen(C.orders, a * (picks ? 0.5 : 1), 1.4);
    isWorld(here) ? circle(x, y, 12) : brackets(x, y, open ? 7 : here.kind === 'link' ? 16 : 11);
    if (open && Math.abs(here.pos[2]) * scale() > 2) {
      // how high a place is
      pen(C.orders, 0.6 * a, 1, [3, 4]);
      trace([now, look([here.pos[0], here.pos[1], 0])]);
    }
  }
  // they fade once it is picked
  const row = !making() ? 1 : still.matches ? 0 : 1 - clamp((performance.now() - turned.at) / BEND, 0, 1);
  if (now && (!picks || (making() && turned.first))) for (const f of chosen()) if (f.in.of === sys) chevrons(from(f.id), now, a * row);
  if (first && e) pathShown();
  for (const { to, c, mate } of sending) {
    const p = bending(c.path, later(sys, to, n * e), e);
    if (!e && !picks) continue;
    pen(mate ? C.us : C.orders, 0.9 * a, 1.4);
    trace(p.map(look));
  }
  // those that leave go to a gate, and on from there
  for (const { c } of far) {
    pen(C.orders, 0.9 * a, 1.4);
    if (c.to.kind === 'gate' && c.to.star === sys.star) trace(c.path.map(look));
  }
  if (first && here && (picks || (e && !aim?.sync))) drawGhost(sys, first.to, n * e, C.orders, a, nameOf(goal!), n * sys.tick);
  // everyone else has a ghost that says where they are going. With a fleet selected it is a button
  if (!making())
    for (const o of meetups(sys, chosen()))
      drawGhost(sys, o.goal.kind === 'fleet' ? o.goal : o.to, o.n, C[o.side], a * 0.9, o.name, o.n * sys.tick, o.aim, o.late);
};
// and where everyone is going while no fleet of yours is selected
export const drawBound = (sys: System, a: number) => {
  for (const o of meetups(sys, [])) drawGhost(sys, o.to, o.n, C[o.side], a * 0.9, nameOf(o.to));
};

// ---------- through other systems, from star to star
export const drawFar = (a: number) => {
  if (!far.length) return;
  const star = (i: number) => {
      const m = markOf('s' + i);
      return m ? [m.x, m.y] : null;
    },
    goal = goalOf();
  for (const { f, stars } of far) {
    const stops = [f.in.of.star, ...stars];
    for (let i = 1; i < stops.length; i++) {
      const [p, q] = [star(stops[i - 1]), star(stops[i])];
      if (making() && p && q) {
        pen(C.orders, a, 1.4);
        trace([p, q]);
      } else chevrons(p, q, a, 10, 10);
    }
  }
  const end = goal && star(starOf(goal, chosen()));
  if (!end || !goal) return;
  pen(C.orders, a, 1.4);
  brackets(end[0], end[1], 13);
  const hours = hoursOf({ n: 0, far }, far[0].f.in.of),
    // a star has its name by it already
    name = goal.kind === 'star' ? '' : `${STARS[starOf(goal, chosen())].code} ${nameOf(goal)}, `;
  tag(end[0], end[1], 15, name + span(hours), 8, { key: 'far', col: C.orders, hops: true });
};

// ---------- the stretch of its own orbit that a planet goes along from one time to another, in the hours to come. It is a flat band with a
// bar inside every so often, and slanted stripes while it is `cut`. Where it ends it has a solid cap, and where it only goes on for longer
// than is shown it fades out, the same on every orbit. The next cap says when in words if it is `told`, unless it is right at the planet
const AHEAD = 1260, // how many hours to come show who can help a planet
  PART = 8.75;
const ahead = (b: World) => Math.min(AHEAD, TAU / Math.abs(b.turn));
const drawStretch = (sys: System, b: World, [from, end]: [number, number], a: number, told: boolean, cut?: (t: number) => boolean) => {
  const most = ahead(b),
    side = owner(b),
    hue = side ? C[side] : C.planets,
    at = (t: number, by = 0) => {
      const p = bodyAt(b, sys.t + t);
      return look(add(p, unit(p), (by * 4) / scale()));
    },
    shade = (t: number) => a * (1 - (t / AHEAD) ** 2),
    // the bars are counted from an end, so that they stay where they are and the planet flies past them
    fixed = end < most ? end : from > 0 ? from : -sys.t;
  for (let k = Math.floor((from - fixed) / PART); fixed + k * PART < end; k++) {
    const [t, next] = [Math.max(from, fixed + k * PART), Math.min(end, fixed + (k + 1) * PART)],
      half = (t + next) / 2;
    pen(hue, shade(half), 1.2);
    for (const by of [-1, 1]) trace([t, half, next].map((t) => at(t, by)));
    if (!cut?.(t)) {
      if (k % 8 === 0 && t > from + PART && t < end - PART) trace([at(t, -0.45), at(t, 0.45)]);
    } else if (k % 2 && next + PART <= end) {
      const l = [at(t, -1), at(half, -1), at(next, -1), at(next + PART, 1), at(half + PART, 1), at(t + PART, 1)];
      g.beginPath();
      for (const p of l) if (p) g.lineTo(p[0], p[1]);
      g.fill();
    }
  }
  const sun = look([0, 0, 0]) ?? [cx, cy],
    here = at(0),
    next = from > 0 ? from : end;
  for (const t of [from, end]) {
    const q = t > 0 && t < most && at(t);
    if (!q) continue;
    pen(hue, a, 1);
    const caps = [at(t, -1.8), at(t, 1.8), at(t + PART * 0.4, 1.8), at(t + PART * 0.4, -1.8)];
    g.beginPath();
    for (const p of caps) if (p) g.lineTo(p[0], p[1]);
    g.fill();
    if (!told || t !== next || !here || Math.hypot(q[0] - here[0], q[1] - here[1]) < 40) continue;
    // on the outside of the orbit
    const o = unit([q[0] - sun[0], q[1] - sun[1], 0]);
    tag(q[0] + o[0] * 6, q[1] + o[1] * 6, 3, fill(t === from ? TEXT.orders.from : TEXT.orders.until, { time: span(t) }), 3, {
      key: 'cap' + b.id,
      a,
    });
  }
};
// Which planets can send crews to one, whoever holds them: on the orbit of each, the stretches where it is near enough. With an order there is
// a ghost of each where it will be when you get there. A stretch is broken while its crews would be stopped: on the link, at the planet they
// leave, or at one of their own that is cut off, also by where you come in
const drawAhead = (sys: System, to: World, hours: number, a: number) => {
  const dirs = hours ? [...ideas.flatMap((i) => (i.c ? [i.dir] : [])), ...(making() ? mates().filter((m) => m.on).map((m) => m.f.plan!.dir) : [])] : [];
  for (const b of sys.worlds) {
    if (b === to) continue;
    const side = owner(b),
      link = sys.pairs.find((l) => beyond(l, to) === b)!,
      // a fleet on a link leaves when the planets part
      cut = (t: number, from: number) => {
        const then = { t: sys.t + t, siege: side === 'them' && hours && t >= hours ? { b: to, dirs } : undefined };
        return (
          !!side &&
          ((!from && !!cutter(sys, link, side, then.t)) || shut(b, to, side, { t: then.t }) || (owner(to) === side && shut(to, b, side, then)))
        );
      };
    spans(sys, link, ahead(b)).forEach(([from, end], i) => {
      drawStretch(sys, b, [from, end], a, !i, (t) => cut(t, from));
      const q = hours && hours >= from && hours < end && look(bodyAt(b, sys.t + hours));
      if (!q) return;
      pen(C.bg);
      disc(q[0], q[1], 7);
      pen(side ? C[side] : C.planets, a, 1.3, [3, 3]);
      circle(q[0], q[1], 7);
      pen(C.planets, 0.45 * a);
      disc(q[0], q[1], 3.5);
    });
  }
};
export const drawBands = (sys: System, a: number) => {
  const goal = goalOf() ?? over?.to,
    about = goal?.kind === 'fleet' && goal.in.world ? goal.in.world : goal;
  if (!about || about.kind === 'star' || starOf(about, chosen()) !== sys.star) return;
  if (about.kind === 'link') {
    if (inReach(sys, about as Link)) for (const b of [about.a, about.b]) drawStretch(sys, b, spans(sys, about, ahead(b))[0], a, true);
  } else if (about.kind === 'planet') drawAhead(sys, about, Math.max(0, ...ideas.map((i) => (i.c && !i.z ? i.c.n : 0))) * sys.tick, a);
};
