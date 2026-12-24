// ---------- ships
import { add, cross, len, ramp, sub, TAU, unit, type Vec } from '../maths.ts';
import { still } from '../page.ts';
import { C, LAY } from '../settings.ts';
import { fill, TEXT } from '../text.ts';
import { type Order, ordering } from '../ui/drag.ts';
import { cam, see } from './camera.ts';
import { brackets, clearOf, course, disc, ink, line, pieces, ring, shade, spot } from './draw.ts';
import { balls, bodies, type Group, groups, type Spot, tag, veil } from './marks.ts';
import { flat, floor, lay, press } from './mesh.ts';
import { type Live } from './scene.ts';
import { g, redraw } from './stage.ts';
import { lines } from './supply.ts';
import { alive, centre, G, hours, moving, normalFor, orbit, pathAt, place, prog, type Ship } from '../war/fleets.ts';
import { BODY, type Planet, type Side, type Star, STARS, where } from '../war/galaxy.ts';
import { span, title } from '../war/names.ts';
import { cutOff } from '../war/supply.ts';

export const drawCourses = (live: Live[], picked: Set<number>, t: number) => {
  const ways = new Map(
    live
      .map((o) => o.s)
      .filter(moving)
      .map((s) => [s.mv.o, s]),
  );
  for (const s of ways.values()) {
    const on = picked.has(s.id),
      e = prog(s, t);
    if (e > 0.995 || !(on || LAY.courses)) continue;
    // only courses that start or end where you are
    const [from, to] = [see(pathAt(s, e, t)), see(place(s.loc, t))];
    if (!on && [from, to].every((q) => !q || veil(q[3]) === 1)) continue;
    course(pathAt(s, e, t), place(s.loc, t), s.mv.n, on ? C.orders : C[s.side], on);
  }
};

// Anything closer together than a fingertip is drawn as one dot, so dots open up as you come in. A squadron opens into ships
// all at once, and a fleet into squadrons, so a dot stands for a whole unit wherever it can
const held = new Set<string>();

// how far each ship is from its true place on screen, and the dot it was last drawn in
const slides = new WeakMap<Ship, { x: number; y: number; dot: number }>();
interface Part {
  i: number;
  x: number;
  y: number;
}

export const gather = (live: Live[], side: Side) => {
  const l = live.filter((o) => o.s.side === side),
    root = l.map((_, i) => i),
    find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
  const gap = (a: Part, b: Part) => Math.hypot(a.x - b.x, a.y - b.y),
    join = (a: number, b: number) => {
      root[find(a)] = find(b);
    };
  const tidy = (parts: Part[], near: number, wide: number, key: string) => {
    let lo = 1e9,
      hi = 0;
    parts.forEach((a, i) =>
      parts.slice(i + 1).forEach((b) => {
        lo = Math.min(lo, gap(a, b));
        hi = Math.max(hi, gap(a, b));
      }),
    );
    if (lo < near * (held.has(key) ? 1.2 : 1) && hi < wide) {
      held.add(key);
      for (const p of parts) join(p.i, parts[0].i);
    } else held.delete(key);
  };
  for (const f of new Set(l.map((o) => o.s.fleet))) {
    const squads = [...new Set(l.filter((o) => o.s.fleet === f).map((o) => o.s.squad))].map((k) => {
      const m = l.map((o, i) => ({ k: o.s.squad, i, x: o.q[0], y: o.q[1] })).filter((o) => o.k === k);
      tidy(m, 24, 110, 's' + k);
      return {
        i: m[0].i,
        x: m.reduce((a, o) => a + o.x, 0) / m.length,
        y: m.reduce((a, o) => a + o.y, 0) / m.length,
        whole: m.every((o) => find(o.i) === find(m[0].i)),
      };
    });
    if (squads.every((q) => q.whole)) tidy(squads, 40, 150, 'f' + f);
  }
  for (let i = 0; i < l.length; i++)
    for (let j = i + 1; j < l.length; j++) {
      const a = l[i],
        b = l[j],
        was = slides.get(a.s)?.dot;
      if (a.s.squad === b.s.squad || find(i) === find(j)) continue;
      if (Math.hypot(a.q[0] - b.q[0], a.q[1] - b.q[1]) < (was !== undefined && was === slides.get(b.s)?.dot ? 17 : 12)) join(i, j);
    }
  const sets = new Map<number, Live[]>();
  l.forEach((o, i) => {
    const k = find(i);
    sets.set(k, [...(sets.get(k) || []), o]);
  });
  for (const m of sets.values()) groups.push(dotFor(m, side));
};

const dotFor = (m: Live[], side: Side): Group => {
  let x = 0,
    y = 0;
  for (const { q } of m) {
    x += q[0] / m.length;
    y += q[1] / m.length;
  }
  // a fleet holding at a world too small to see stands beside it
  if (cam.d > 0.3) {
    const [b, d] = bodies.reduce<[Spot | null, number]>(
        (best, q) => {
          const e = Math.hypot(q.x - x, q.y - y);
          return e < best[1] ? [q, e] : best;
        },
        [null, 24],
      ),
      k = side === 'us' ? -1 : 1,
      w = 1 - ramp(10, 24, d);
    if (b) {
      x += (b.x + k * 13 - x) * w;
      y += (b.y - k * 11 - y) * w;
    }
  }
  // each ship slides to its place in the dot instead of jumping
  let ox = 0,
    oy = 0;
  for (const { s, q } of m) {
    const tx = x - q[0],
      ty = y - q[1];
    let o = slides.get(s);
    if (!o || still.matches || Math.hypot(o.x, o.y) > 80) o = { x: tx, y: ty, dot: 0 };
    slides.set(s, o);
    o.x += (tx - o.x) * 0.25;
    o.y += (ty - o.y) * 0.25;
    o.dot = m[0].s.id;
    if (Math.abs(tx - o.x) + Math.abs(ty - o.y) > 0.4) redraw();
    ox += (q[0] + o.x) / m.length;
    oy += (q[1] + o.y) / m.length;
  }
  return {
    x: ox,
    y: oy,
    r: 3.2 + Math.sqrt(m.length) * 0.95,
    side,
    on: false,
    z: m[0].q[3],
    ids: m.map((o) => o.s.id),
    at: m.reduce((a, o) => add(a, o.w, 1 / m.length), [0, 0, 0] as Vec),
  };
};

// waves over a fleet that is calling in
const calling = (q: Group) => {
  ink(C[q.side], 1, 1.6);
  g.beginPath();
  for (const r of [q.r + 6, q.r + 11, q.r + 16]) {
    g.moveTo(q.x + r * Math.cos(-2.1), q.y + r * Math.sin(-2.1));
    g.arc(q.x, q.y, r, -2.1, -1.04);
  }
  g.stroke();
};

// a fleet that is cut off says so
const name = ({ ids, side }: Group) => {
  const l = ids.map((i) => G.ships[i]);
  return title(l) + (l.some((s) => cutOff(s, lines[side])) ? ' ' + TEXT.supply.cut : '');
};

export const drawShips = (picked: Set<number>) => {
  const aims = new Set([...picked].flatMap((i) => G.ships[i].aim || []));
  const called = new Set<number>();
  for (const q of groups) {
    q.on = q.ids.some((i) => picked.has(i));
    if (balls.some((b) => q.z > b[3] && Math.hypot(b[0] - q.x, b[1] - q.y) < b[2])) {
      ink(C[q.side], 0.7, 1.2, [2, 3]);
      g.beginPath();
      g.arc(q.x, q.y, q.r, 0, TAU);
      g.stroke();
    } // behind a world
    else spot(q.x, q.y, q.r, C[q.side], q.side === 'them', q.on ? 1 : shade(q.z));
    if (q.on) brackets(q.x, q.y, q.r + 7);
    else if (q.ids.some((i) => aims.has(i))) brackets(q.x, q.y, q.r + 7, C.orders); // what the selection was told to fire on
    const caller = G.calls.find((f) => q.ids.some((i) => G.ships[i].fleet === f));
    if (caller !== undefined && !called.has(caller)) {
      called.add(caller);
      calling(q);
    }
    tag(q.x, q.y, q.r + (q.on ? 8 : 2), name(q), q.on ? 9 : q.ids.length > 1 ? 7 : 6, {
      col: C[q.side],
      of: q,
    });
  }
};

// close in: the ring each fleet flies, and a drop line from each dot to the mesh
export const drawFleetOrbits = (s: Star, p: Planet, live: Live[], picked: Set<number>, t: number) => {
  const c = where(p.id, t),
    b = see(c),
    a = ramp(0.6, 0.3, cam.d),
    f = floor(s),
    h = press(s, f, t),
    rings = new Map<string, Ship>();
  if (!b) return;
  const hoop = (o: { c?: Vec; n?: Vec }, col: string, alpha: number, w: number) => {
    if (!o.c || !o.n) return;
    const y = unit(o.c);
    ink(col, alpha, w);
    g.beginPath();
    pieces(ring(c, cross(o.n, y), y, len(o.c), 120), clearOf(b, p.r * b[2]));
    g.stroke();
  };
  for (const { s: q } of live)
    if (q.loc.n && q.loc.b === p.id && (!q.mv || picked.has(q.id))) {
      const k = q.fleet + ':' + q.loc.k;
      if (!rings.has(k) || picked.has(q.id)) rings.set(k, q);
    }
  for (const q of rings.values())
    if (picked.has(q.id)) hoop(q.loc, C.orders, a * 0.9, 1.6);
    else if (LAY.rings) hoop(q.loc, C[q.side], a * 0.55, 1.1);
  const order = ordering();
  if (order?.to.b === p.id) hoop(orbit(p.id, G.ships[order.ids[0]].fleet, order.to.hit ? null : order.to.p), C.orders, 1, 1.6);
  if (!LAY.guides) return;
  ink(C.guides, a * 0.6, 1, [2, 4]);
  g.beginPath();
  for (const q of groups)
    if (len(sub(q.at, c)) < 0.12) {
      const [x, y] = flat(f, q.at);
      line([q.at, lay(f, x, y, h(x, y))]);
    }
  g.stroke();
};

export const drawOrder = ({ to, ids, pitch }: Order, t: number) => {
  const l = ids.map((i) => G.ships[i]).filter(alive);
  if (!l.length) return;
  const end = place(to, t),
    from = centre(l, t),
    q = see(end),
    // in a plan each fleet has its own way there
    starts = pitch
      ? pitch.fleets.map((f) =>
          centre(
            l.filter((s) => s.fleet === f),
            t,
          ),
        )
      : [from];
  for (const a of starts) course(a, end, normalFor(a, end, t), C.orders, true);
  for (const i of pitch?.opens ?? []) {
    const s = see(STARS[i].at);
    if (!s) continue;
    ink(C.them, 1, 1.6, [3, 4]);
    g.beginPath();
    g.arc(s[0], s[1], 15, 0, TAU);
    g.stroke();
  }
  if (!q) return;
  if (to.hit && to.b) brackets(q[0], q[1], Math.max(15, BODY[to.b].r * q[2] + 8));
  if (to.foot) {
    ink(C.guides, 0.9, 1.3, [3, 4]);
    g.beginPath();
    line([end, to.foot]);
    g.stroke();
  }
  const time = span(pitch ? pitch.h : hours(len(sub(end, from))));
  tag(q[0], q[1], 20, to.b ? fill(to.hit ? TEXT.order.world : TEXT.order.orbit, { place: BODY[to.b].name, time }) : time, 10, {
    order: true,
  });
};

// a broken circle around whatever the view follows
export const drawFollowed = () => {
  const { b, ships } = cam.at,
    body = b ? disc(b) : null,
    dots = ships ? groups.filter((q) => q.ids.some((i) => ships.includes(i))) : body ? [body] : [];
  if (!dots.length) return;
  const x = dots.reduce((a, q) => a + q.x, 0) / dots.length,
    y = dots.reduce((a, q) => a + q.y, 0) / dots.length,
    r = Math.max(...dots.map((q) => Math.hypot(q.x - x, q.y - y) + q.r)) + 13;
  ink(C.ui, 1, 1.5);
  g.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    g.moveTo(x + r * Math.cos(a - 0.45), y + r * Math.sin(a - 0.45));
    g.arc(x, y, r, a - 0.45, a + 0.45);
  }
  g.stroke();
};
