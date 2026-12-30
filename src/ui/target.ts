// ---------- what an order would go to at a place on the screen, with fleets selected
import { clamp } from '../maths.ts';
import { making, trip } from './orders.ts';
import { openSpace } from './preview.ts';
import { cam, close, EDGE, home, scale, see } from '../view/camera.ts';
import { bodies, under } from '../view/marks.ts';
import { ghosts } from '../view/plans.ts';
import { inReach, linked } from '../war/crews.ts';
import { GLOBE, STARS } from '../war/galaxy.ts';
import { type Aim, isOpen, starGoal } from '../war/routes.ts';
import { isField, type System } from '../war/space.ts';
import { abroad, chosen, systemAt, worldBy } from '../war/war.ts';

interface Found {
  aim: Aim;
  d: number;
}

export const targetAt = (x: number, y: number): Aim | null => {
  const list = chosen();
  if (!list.length || making() || cam.d > EDGE) return null;
  const { s, p } = home(),
    far = (q: readonly number[] | null) => (q ? Math.hypot(q[0] - x, q[1] - y) : Infinity),
    found: Found[] = [],
    put = (aim: Aim, d: number, room: number) => d < room && found.push({ aim, d }),
    best = () => found.sort((a, b) => a.d - b.d)[0]?.aim;
  // from out there it is a star
  if (!s) {
    if (under(x, y, 8)?.f?.side === 'us') return null;
    for (const o of STARS) put({ to: starGoal(o.star) }, far(see(o.at)), 26);
    return best() ?? null;
  }
  const sys = systemAt(s.star),
    here = list[0].in.of === sys;
  if (close() > 0.5) {
    const z = here && p ? p.field : null;
    for (const { b, f, x: a, y: c } of bodies) {
      const d = far([a, c]);
      if (f && f.side !== 'us') put({ to: f, z: z === f.in ? z : null }, d - 8, 26);
      else if (b[0] === 'j') put({ to: sys.gates.find((o) => o.id === b)! }, d, 24);
    }
    for (const b of sys.worlds) {
      const d = far(see(abroad(sys, b.pos))) - GLOBE * scale() + 10;
      put(z && b.field === z ? { to: z.core!, z } : { to: b }, d, 26);
    }
    return best() ?? (z ? openSpace(x, y, z) : null);
  }
  for (const { b, f, x: a, y: c } of bodies) {
    const d = far([a, c]) - 6,
      world = worldBy(b);
    if (world) put({ to: world }, d, 38);
    else if (b[0] === 'j') put({ to: sys.gates.find((o) => o.id === b)! }, d, 30);
    // an enemy at a planet is no target of its own, only the planet is
    else if (f && f.side !== 'us') put({ to: isField(f.in) ? f.in.world : f }, d, 14);
  }
  if (!here) return best() ?? null;
  for (const l of sys.pairs) if (inReach(sys, l)) put({ to: l }, toLink(sys, l, x, y), 14);
  // where another of yours is going to, out in the open
  for (const f of sys.fleets) {
    const to = f.side === 'us' && !list.includes(f) && f.plan?.to;
    if (to && isOpen(to) && !to.stop) put({ to }, far(see(abroad(sys, to.pos))), 12);
  }
  // a ghost is a target of its own: a place and a time
  for (const { aim, x: a, y: c, tag } of ghosts) {
    const [l, t, r, b] = tag.box ?? [0, 0, 0, 0];
    put(aim, x > l && x < r && y > t && y < b ? -30 : far([a, c]) - 4, 14);
  }
  return best() ?? openSpace(x, y, null);
};
// how far off a link is. One that nobody uses yet is only picked in the middle
const toLink = (sys: System, l: System['pairs'][number], x: number, y: number) => {
  const [p, q, mid] = [l.a, l.b, l].map((o) => see(abroad(sys, o.pos)));
  if (!p || !q || !mid) return Infinity;
  const long = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1,
    [ux, uy] = [(q[0] - p[0]) / long, (q[1] - p[1]) / long],
    half = linked(sys, l) ? Math.max(0, long / 2 - 14) : 0,
    along = clamp((x - mid[0]) * ux + (y - mid[1]) * uy, -half, half);
  return Math.min(Math.hypot(mid[0] + ux * along - x, mid[1] + uy * along - y), Math.hypot(mid[0] - x, mid[1] - y) - 6);
};
// whether the place in the open that an order goes to is there. It can be held, to change its height
export const overPlace = (x: number, y: number) => {
  const goal = making() && close() < 0.5 && trip!.goal;
  if (!goal || goal.kind === 'star' || !isOpen(goal)) return null;
  const q = see(abroad(chosen()[0].in.of, goal.pos));
  return q && Math.hypot(q[0] - x, q[1] - y) < 16 ? goal.pos : null;
};
