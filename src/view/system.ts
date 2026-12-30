// ---------- the map of the system you are in: links, crews, gates, and who is where. Planets themselves are drawn in scene.ts, and what
// happens up close in field.ts
import { add, apart, cross, mix, mul, square, TAU, type Vec } from '../maths.ts';
import { C, LAY } from '../settings.ts';
import { type Option, objects } from '../ui/choices.ts';
import { making, trip, verb } from '../ui/orders.ts';
import { scale } from './camera.ts';
import { circle, fading, pen, pinch, stamp, trace } from './draw.ts';
import { drawFleet, rowOf, shares } from './fleets.ts';
import { look, points } from './local.ts';
import { bodies, tag, take } from './marks.ts';
import { drawBands, drawBound, drawPlans, goalOf } from './plans.ts';
import { cutter, flips, linked, reached, shut } from '../war/crews.ts';
import { type Gate, GLOBE, other, STARS } from '../war/galaxy.ts';
import { span } from '../war/names.ts';
import { isField, type Link, owner, settleLink, type System, type Target, type World } from '../war/space.ts';
import { fought, strength } from '../war/systems.ts';
import { chosen } from '../war/war.ts';

const SOON = 200; // how many hours before it breaks a link starts to count down
// once you said what to do, only what that can be about stands out
type Able = Map<unknown, Pick<Option, 'name' | 'time'>> | null;
const timed = (name: string, o: Pick<Option, 'time'>) => (o.time ? `${name}, ${o.time}` : name);
const pale = (able: Able, o: unknown) => (able && !able.has(o) ? 0.3 : 1);

// the lines between planets that crews can go along: solid for one side, broken where a fleet has cut that, and dots between planets of
// different sides. They fade as the two get too far apart
const drawLink = (sys: System, l: Link, a: number, picks: boolean, goal: Target | null) => {
  settleLink(l, sys.t);
  const far = apart(l.a.pos, l.b.pos) / sys.reach,
    side = linked(sys, l),
    [p, q, mid] = [l.a, l.b, l].map((o) => look(o.pos));
  if (!p || !q || !mid) return;
  const cut = side && cutter(sys, l),
    long = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1,
    [ux, uy] = [(q[0] - p[0]) / long, (q[1] - p[1]) / long],
    [left] = side ? flips(sys, l, SOON) : [],
    col = goal === l ? C.orders : side ? C[side] : C.planets;
  pen(col, a * 0.85 * Math.min(1, 0.25 + (1 - far) * 5), 1.1, cut ? [3, 5] : side ? [] : [2, 5]);
  for (const [end, way] of [
    [p, 1],
    [q, -1],
  ] as const) {
    // from the ring round a planet
    const off = Math.min(side ? 10 : 5, long / 2) * way;
    trace([
      [end[0] + ux * off, end[1] + uy * off],
      cut ? [mid[0] + (end[0] - mid[0]) * 0.28, mid[1] + (end[1] - mid[1]) * 0.28] : mid,
    ]);
  }
  // a siege stops them right before the planet
  for (const [b, o, [x, y], way] of [
    [l.a, l.b, p, 1],
    [l.b, l.a, q, -1],
  ] as const) {
    if (!side || long < 60 || !shut(b, o, side)) continue;
    const [cx, cy] = [x + ux * way * 24, y + uy * way * 24];
    pen(C.bg, a, 4);
    trace([[x, y], [cx, cy]]);
    pen(C[other(side)], a, 1.4);
    for (const by of [-1.5, 1.5]) trace([[cx + ux * by - uy * 8, cy + uy * by + ux * 8], [cx + ux * by + uy * 8, cy + uy * by - ux * 8]]);
  }
  if (left && side) tag(mid[0], mid[1], 6, span(left), 2, { key: 'left' + l.name, col: C[side], a });
  // the middle is a place to go to
  if (!picks) return;
  pen(col, a, 1.2);
  pinch(mid[0], mid[1], Math.atan2(uy, ux));
};

// the crews on their way, and a puff where one was stopped or a fleet jumped
const drawCrews = (sys: System, a: number) => {
  for (const { side, pos, much } of sys.crews) {
    const q = look(pos);
    if (!q) continue;
    // the ones that nobody waits for are faint
    pen(C[side], a * (much > 0 ? 1 : 0.45), 1.4);
    stamp('crew', q[0], q[1], 3.5);
  }
  for (const { side, pos, t } of sys.puffs) {
    const part = (sys.t - t) / 3.5,
      q = look(pos);
    if (!q || part >= 1) continue;
    pen(C[side], a * (1 - part), 1.2);
    circle(q[0], q[1], 6 + part * 12);
  }
};

// a gate: a ring that fleets fly through, held up by four sails that face the star. It is a mark until you are close
const RING = 2.4,
  SAIL = 9;
const drawGate = (d: Gate, a: number, bright: number) => {
  const q = look(d.pos);
  if (!q) return;
  const [x, y] = q,
    up = square(d.way, [0, 0, 1]),
    side = cross(d.way, up),
    big = SAIL * scale();
  // how far above or below the star it is
  if (LAY.guides) {
    pen(C.gates, 0.3 * a * bright);
    trace([q, look([d.pos[0], d.pos[1], 0])]);
  }
  pen(C.gates, bright * a, 1.2);
  if (big < 7) stamp('gate', x, y, 5, { full: false });
  else {
    // four straight spars hold the sails, and between them the light pushes the cloth away from the star
    const on = (n: number, r: number): Vec => add(add(d.pos, up, Math.cos(n) * r), side, Math.sin(n) * r),
      corner = SAIL * Math.SQRT2,
      many = (n: number, point: (part: number) => Vec) => Array.from({ length: n + 1 }, (_, i) => look(point(i / n)));
    for (const by of [-0.4, 0.4]) trace(many(36, (s) => add(on(s * TAU, RING), d.way, by)));
    for (let i = 0; i < 12; i++) trace([-0.4, 0.4].map((by) => look(add(on((i / 12) * TAU, RING), d.way, by))));
    for (let i = 0; i < 4; i++) {
      const [n, m] = [i, i + 1].map((j) => (j / 4) * TAU + TAU / 8),
        cloth = (r: number, s: number) => add(mix(on(n, r * corner), on(m, r * corner), s), d.way, 14 * r * s * (1 - s));
      pen(C.gates, bright, 1.2);
      trace([look(on(n, RING)), look(on(n, corner))]);
      trace(many(12, (s) => cloth(1, s)));
      pen(C.gates, 0.5 * bright);
      for (const r of [0.4, 0.55, 0.7, 0.85]) trace(many(12, (s) => cloth(r, s)));
      for (const s of [0.25, 0.5, 0.75]) trace(many(2, (r) => cloth(0.4 + 0.6 * r, s)));
    }
  }
  bodies.push({ b: d.id, x, y, r: Math.max(6, big * 0.7) });
  take(x, y, Math.max(8, big));
};

// who holds a planet, who fights there, and which fleets are there, yours first
const drawWorld = (b: World, a: number, able: Able) => {
  const q = look(b.pos),
    z = b.field,
    side = owner(b);
  if (!q) return;
  const [x, y] = q,
    big = GLOBE * scale(),
    r = Math.max(16, big + 8),
    light = a * pale(able, b),
    o = able?.get(b);
  bodies.push({ b: b.id, x, y, r: 7 });
  take(x, y, 9);
  if (side) {
    pen(C[side], light, 1.4);
    circle(x, y, Math.max(9, big + 5));
  }
  if (b.kind === 'clash') {
    pen(C.names, a, 1.3);
    stamp('clash', x, y, 6);
  }
  if (fought(z)) shares(x, y, r, strength(z, 'us'), strength(z, 'them'), a);
  tag(x, y, r, o ? timed(b.name, o) : b.name, 5, { key: b.id, col: o && C.orders, a: light });
  rowOf(z.fleets, x, y + r + 12, (f) => (chosen().includes(f) ? a : light));
};

// where the marks of the fleets on their way go. Those of a side that would cover each other are pushed apart, so that a group looks the
// way it flies, only wider
const WIDE = 16;
const loosened = (sys: System) => {
  const l = sys.fleets.flatMap((f) => {
    const q = look(f.pos);
    return q ? [{ f, x: q[0], y: q[1] }] : [];
  });
  for (let n = 0; n < 12; n++)
    l.forEach((p, i) => {
      for (const q of l.slice(i + 1)) {
        const [x, y] = [q.x - p.x, q.y - p.y],
          d = Math.hypot(x, y),
          by = (WIDE - d) / 2;
        if (p.f.side !== q.f.side || by <= 0) continue;
        const [ux, uy] = d ? [x / d, y / d] : [1, 0];
        p.x -= ux * by;
        p.y -= uy * by;
        q.x += ux * by;
        q.y += uy * by;
      }
    });
  return l;
};

export const drawSystem = (sys: System, a: number) => {
  const list = chosen(),
    mine = list[0]?.in.of === sys,
    able: Able =
      mine && !making() && verb
        ? new Map(
            objects(verb, list)
              .filter((o) => o.can)
              .map((o) => [o.aim.to.kind === 'fleet' && isField(o.aim.to.in) ? o.aim.to.in.world : o.aim.to, o] as const),
          )
        : null,
    goal = mine ? goalOf() : null,
    busy = mine && making() && !!trip?.spot;
  drawCrews(sys, a);
  if (LAY.links) for (const l of reached(sys)) drawLink(sys, l, a * (busy && l !== goal ? 0.35 : pale(able, l)), mine && list.length > 0, goal as Target | null);
  drawBands(sys, a);
  if (LAY.courses)
    for (const f of sys.fleets) {
      if (!f.plan || (busy && list.includes(f))) continue;
      pen(C[f.side], 0.6 * a * (busy ? 0.4 : list.length && !list.includes(f) ? 0.6 : 1), 1.2);
      trace([f.pos, ...f.plan.path.slice(Math.ceil((sys.t - f.plan.since) / sys.tick) + 1)].map(look));
    }
  for (const { f, x, y } of loosened(sys)) {
    if (f.ring && !f.plan) {
      // the bit of its orbit that it goes along next
      const u = square(f.ring.n, f.pos),
        w = cross(f.ring.n, u),
        { R } = f.ring;
      pen(list.includes(f) ? C.orders : C[f.side], 1, 1.5);
      fading(
        Array.from({ length: 15 }, (_, i) => look(add(mul(u, Math.cos((i / 14) * 0.63) * R), w, Math.sin((i / 14) * 0.63) * R))),
        0.4 * a * pale(able, f),
      );
    }
    drawFleet(f, x, y, points(f.pos, f.axis), a * (list.includes(f) ? 1 : pale(able, f)));
  }
  for (const d of sys.gates) {
    drawGate(d, a, pale(able, d));
    const q = look(d.pos),
      o = able?.get(d);
    if (q && goal !== d) tag(q[0], q[1], Math.max(7, SAIL * scale()), o ? timed(d.name, o) : d.name, 4, { short: o ? undefined : STARS[d.to].code, col: o && C.orders, a: a * pale(able, d), key: d.id });
  }
  for (const b of [...sys.worlds, ...sys.clashes]) drawWorld(b, a, able);
  if (mine) drawPlans(sys, a);
  else drawBound(sys, a);
};
