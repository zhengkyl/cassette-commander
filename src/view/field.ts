// ---------- one battlefield, up close: every ship, the shapes they fly in, and the planet with the belt that its guns cover
import { add, cross, dot, len, mul, square, sub, TAU, unit, type Vec } from '../maths.ts';
import { C, LAY } from '../settings.ts';
import { fill, TEXT } from '../text.ts';
import { hover } from '../ui/drag.ts';
import { listed } from '../ui/orders.ts';
import { ideas, thought } from '../ui/preview.ts';
import { scale, V } from './camera.ts';
import { type At, brackets, circle, disc, fading, globe, pen, stamp, trace } from './draw.ts';
import { nameTag } from './fleets.ts';
import { gridOver } from './grid.ts';
import { at, look, points, within } from './local.ts';
import { bodies, tag, take } from './marks.ts';
import { g } from './stage.ts';
import { track } from '../war/courses.ts';
import { nextTo, senders, shut } from '../war/crews.ts';
import { GUNS, SHAPES, weakSides } from '../war/fleets.ts';
import { type Axes } from '../maths.ts';
import { GLOBE, orbit, other, PLANETS, type Side, type Star, UNIT } from '../war/galaxy.ts';
import { EDGE, type Core, type Field, type Fleet, type Ship } from '../war/space.ts';
import { chosen } from '../war/war.ts';

// a circle round any axis
const wheel = (c: Vec, axis: Vec, r: number, n = 40, from: Vec = [1, 0.3, 0.2]) => {
  const u = square(axis, from),
    v = cross(axis, u);
  return Array.from({ length: n + 1 }, (_, i) => add(add(c, u, Math.cos((i / n) * TAU) * r), v, Math.sin((i / n) * TAU) * r));
};
// how far off something is, against the middle of the battlefield
const deep = (p: Vec) => dot(sub(at(p), at([0, 0, 0])), V);

const drawShip = (s: Ship, side: Side, way: Vec, a: number) => {
  const q = look(s.pos);
  if (!q) return;
  const [x, y] = q,
    r = (s.lead ? 5.6 : 2.9) * Math.min(1.6, q[2] * UNIT * 0.05 + 0.1);
  pen(C[side], a, 1.3);
  stamp(s.lead ? 'fleet' : 'ship', x, y, r, { a: points(s.pos, way), full: side === 'us' });
  if (s.lead && s.hp < s.max) {
    pen(C.names, a, 1.3);
    circle(x, y, r * 1.5 + 4, s.hp / s.max);
  }
  if (hover && Math.hypot(hover[0] - x, hover[1] - y) < r + 4) tag(x, y, r + 3, s.name, 9, { col: C[side] });
};

const drawShots = (z: Field, a: number) => {
  for (const s of z.shots) {
    pen(s.cross ? C.names : C[s.side], 0.85 * a, s.cross ? 1.4 : 1);
    trace([look(s.a), look(s.b)]);
  }
  for (const b of z.bursts) {
    const q = look(b.p),
      n = b.big ? 12 : 5,
      r = (b.big ? 40 : 11) * (0.3 + b.t * 2);
    if (!q) continue;
    pen(C[b.side], a * Math.max(0, 1 - b.t / 0.6), 1.4);
    for (let i = 0; i < n; i++) {
      const w = (i / n) * TAU + 0.3,
        [c, s] = [Math.cos(w) * r, Math.sin(w) * r];
      trace([[q[0] + c * 0.55, q[1] + s * 0.55], [q[0] + c, q[1] + s]]);
    }
  }
};

// what is left of a fleet's course, with a mark for every hour of it
const rest = (f: Fleet) => [f.pos, ...f.plan!.path.slice(Math.ceil((f.in.t - f.plan!.since) / f.in.tick) + 1)];
const drawPath = (path: Vec[]) => {
  const l = path.map(look),
    end = l.at(-1);
  trace(l);
  for (let i = l.length - 1; i > 0; i -= 10) {
    const [p, q] = [l[i], l[i - 1]];
    if (!p || !q) continue;
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1,
      [x, y] = [((q[1] - p[1]) / d) * 3.5, (-(q[0] - p[0]) / d) * 3.5];
    trace([[p[0] - x, p[1] - y], [p[0] + x, p[1] + y]]);
  }
  if (end) circle(end[0], end[1], 7);
};

const drawFleet = (z: Field, f: Fleet, a: number) => {
  const m = look(f.pos),
    on = chosen().includes(f),
    col = C[f.side],
    foot: Vec = [f.pos[0], f.pos[1], 0],
    aimed = !!thought.aim && !!ideas.length;
  if (!m) return;
  // how far above or below the level it is
  if (LAY.guides && Math.abs(f.pos[2]) > 0.6) {
    const down = look(foot);
    pen(col, 0.6 * a);
    if (on) trace([m, down]);
    else
      fading(
        [0, 1, 2, 3, 4].map((i) => look(add(foot, [0, 0, f.pos[2]], (i / 4) * 0.4))),
        0.6 * a,
      );
    g.globalAlpha = 0.6 * a;
    if (down) disc(down[0], down[1], 2);
  }
  if (f.plan && LAY.courses) {
    pen(on ? C.orders : col, a * (on && !aimed ? 0.95 : 0.35), 1.4);
    if (on && !aimed) drawPath(rest(f));
    else trace(rest(f).map(look));
  } else if (f.ring && z.pull && LAY.rings) {
    // the ring it goes round. While a new course is shown, it steps back for it
    pen(on ? C.orders : col, 0.5 * a);
    const u = square(f.ring.n, f.pos),
      w = cross(f.ring.n, u),
      { R } = f.ring,
      part = on && !aimed ? 1 : 0.2,
      l = Array.from({ length: Math.ceil(72 * part) + 1 }, (_, i) => (i / 72) * TAU).map((b) => look(add(mul(u, Math.cos(b) * R), w, Math.sin(b) * R)));
    if (part === 1) trace(l);
    else fading(l, 0.55 * a);
  }
  // the outline of its shape
  pen(col, 0.55 * a);
  const rim = (x: number, r: number) => wheel(add(f.pos, f.axis, x), f.axis, r, 28, f.u).map(look),
    joined = (l: At[], to: (i: number) => At) => [0, 7, 14, 21].forEach((i) => trace([l[i], to(i)]));
  if (f.shape === 'cone') {
    const e = rim(-1.1, 1.35),
      tip = look(add(f.pos, f.axis, 1.6));
    trace(e);
    joined(e, () => tip);
  } else if (f.shape === 'cylinder') {
    const [e, b] = [rim(-1.6, 0.95), rim(1.6, 0.95)];
    trace(e);
    trace(b);
    joined(e, (i) => b[i]);
  } else circle(m[0], m[1], (0.8 + 0.24 * Math.sqrt(f.ships.length)) * UNIT * m[2]);
  for (const s of f.ships) drawShip(s, f.side, f.axis, a);
  if (on) {
    pen(C.orders, a, 1.4);
    brackets(m[0], m[1], 17);
  }
  const r = Math.max(18, 1.3 * scale());
  bodies.push({ b: 'f' + f.id, f, x: m[0], y: m[1], r: 10 });
  take(m[0], m[1], r * 0.8);
  nameTag(f, m[0], m[1], r, on ? 8 : 7, a);
};

const drawPlanet = (z: Field, p: Core, a: number, star: Star) => {
  const q = look([0, 0, 0]);
  if (!q) return;
  const [x, y, k] = q,
    R = GLOBE * UNIT * k,
    b = z.world,
    { ring: ringed } = PLANETS.find((o) => o.id === b.id)!,
    { u } = orbit(0, 0),
    side = square(p.axis, u),
    dirs = [p.axis, side, cross(p.axis, side)].map((d) => unit(sub(at(d), at([0, 0, 0])))),
    axes: Axes = { n: dirs[0], u: dirs[1], v: dirs[2] };
  globe(at([0, 0, 0]), GLOBE * UNIT, axes, C.planets, 0.4);
  // the grid goes through its middle, so in front it is over it, up to where it goes in
  const lean = -dot(V, star.n),
    under = lean >= 0;
  g.save();
  g.beginPath();
  g.arc(x, y, R, 0, Math.PI, !under);
  g.ellipse(x, y, R, R * Math.abs(lean), 0, Math.PI, 0, under);
  g.clip();
  if (LAY.mesh) gridOver(star, b.id);
  g.restore();
  pen(C.planets, a, 1.4);
  for (const s of [GLOBE, -GLOBE]) trace([look(mul(p.axis, s)), look(mul(p.axis, s * 1.45))]);
  // only the part of a line round it that is not behind it
  const rim = R * (ringed ? 1.95 : 1) + 6;
  const front = (l: Vec[]) => trace(l.map((o) => (deep(o) < 0 || len(cross(unit(o), dirIn(star))) * len(o) > GLOBE ? look(o) : null)));
  pen(C.planets, a, 1.1);
  if (ringed) for (const s of [1.55, 1.75, 1.95]) front(wheel([0, 0, 0], p.axis, GLOBE * s, 90));
  // the belt that its guns cover
  const { belt, hp } = GUNS[p.level],
    col = p.own ? C[p.own] : C.planets;
  pen(col, a * (p.own && p.hp > 0 ? 0.9 : 0.4), 1.4);
  for (const e of [-1, 1]) front(wheel(mul(p.axis, Math.sin(belt) * GLOBE * e * 1.01), p.axis, Math.cos(belt) * GLOBE * 1.01, 64));
  if (p.own)
    for (let i = 0; i <= p.level; i++) {
      pen(col, a * 0.35);
      circle(x, y, rim + i * 5);
      pen(col, a, 1.4);
      const part = Math.max(0, Math.min(1, (p.hp / hp) * (p.level + 1) - i));
      if (part) circle(x, y, rim + i * 5, part);
    }
  if (p.hold > 0 && p.taker) {
    pen(C[p.taker], a, 1.6);
    circle(x, y, rim, p.hold);
  }
  bodies.push({ b: b.id, x, y, r: rim });
  take(x, y, rim);
  const from = p.own ? senders(b, p.own) : [];
  if (from.length) tag(x, y, rim + 2 + p.level * 5, fill(TEXT.fleets.crews, { planet: b.name, planets: listed(from) }), 6, { key: 'crews' + b.id, a });
};
// the way the view looks, in the system's own directions
const dirIn = (s: Star): Vec => [dot(V, s.u), dot(V, s.v), dot(V, s.n)];

export const drawField = (z: Field, a: number, star: Star) =>
  within(star, z.pos, () => {
    const { core } = z;
    if (LAY.orbits) for (const m of z.moons) {
      pen(C.orbits, 0.5 * a);
      trace(wheel([0, 0, 0], m.on.n, m.R, 72, m.on.u).map(look));
    }
    for (const m of z.moons) {
      const q = look(m.pos);
      pen(C.planets, a);
      if (q) disc(q[0], q[1], 0.4 * UNIT * q[2]);
    }
    // where crews come in, up to a bar where they are stopped
    if (core?.own && LAY.links)
      for (const b of nextTo(z.world, core.own)) {
        const dir = unit(sub(b.pos, z.pos)),
          stop = shut(z.world, b, core.own),
          across = mul(square(dir, [0, 0, 1]), 1.2),
          end = look(mul(dir, EDGE + 1));
        pen(C[core.own], a, 1.2);
        trace([look(mul(dir, EDGE)), look(mul(dir, stop ? 7 : GLOBE + 1.5))]);
        if (end) tag(end[0], end[1], 2, b.name, 3, { key: 'from' + b.id, a, col: C[core.own] });
        pen(C[other(core.own)], a, 1.4);
        if (stop) trace([look(add(mul(dir, 7), across)), look(add(mul(dir, 7), across, -1))]);
      }
    // what is behind the planet is hidden by it
    for (const f of z.fleets) if (core && deep(f.pos) > 0) drawFleet(z, f, a);
    if (core) drawPlanet(z, core, a, star);
    for (const f of z.fleets) if (!core || deep(f.pos) <= 0) drawFleet(z, f, a);
    drawShots(z, a);
    // what an order would do here
    for (const { c, z: there } of ideas)
      if (c && there === z) {
        pen(C.orders, 0.9 * a, 1.4);
        drawPath(c.path);
      }
    const to = thought.aim?.z === z ? thought.aim.to : null,
      first = ideas.find((i) => i.c && i.z === z);
    if (first && ((to?.kind === 'fleet' && to.side === 'them') || (to?.kind === 'core' && to.own !== 'us'))) drawWeak(to);
    if (to?.kind === 'fleet' && first?.c) {
      // what it is aimed at gets there by its own way
      pen(C.names, 0.6 * a, 1.2, [2, 5]);
      trace(track(z, to, first.c.n).map(look));
    }
    const q = to && to.kind !== 'star' && look(to.pos);
    if (q) {
      pen(C.orders, a, 1.4);
      brackets(q[0], q[1], to.kind === 'core' ? GLOBE * scale() + 12 : 17);
    }
  });
// a ball round something, with the ends of it where it is weak
const drawWeak = (o: Fleet | Core) => {
  const R = o.kind === 'core' ? 4 : 3,
    wide = o.kind === 'core' ? TAU / 4 - GUNS[o.level].belt : SHAPES[o.shape].soft,
    q = look(o.pos);
  for (const w of weakSides(o)) {
    const near = deep(add(o.pos, w)) < deep(o.pos);
    pen(C.planets, near ? 1 : 0.45, near ? 1.3 : 1, near ? [] : [3, 4]);
    for (const part of [0.15, 0.43, 0.71, 1]) trace(wheel(add(o.pos, w, Math.cos(part * wide) * R), w, Math.sin(part * wide) * R, 28).map(look));
  }
  pen(C.names, 0.5);
  if (q) circle(q[0], q[1], R * UNIT * q[2]);
};
// a fleet out in the open, up close
export const drawLoose = (f: Fleet, a: number, star: Star) =>
  within(star, [0, 0, 0], () => {
    for (const s of f.ships) drawShip(s, f.side, f.axis, a);
    const q = look(f.pos);
    if (!q) return;
    const on = chosen().includes(f);
    if (on) {
      pen(C.orders, a, 1.4);
      brackets(q[0], q[1], 17);
    }
    bodies.push({ b: 'f' + f.id, f, x: q[0], y: q[1], r: 10 });
    nameTag(f, q[0], q[1], Math.max(18, 1.3 * scale()), on ? 8 : 7, a);
  });
