// ---------- the galaxy from outside: the stars of the disc in the colors of whoever holds them, and its sectors with their fleets
import { C, LAY } from '../settings.ts';
import { fill, TEXT } from '../text.ts';
import { lending } from '../ui/drag.ts';
import { cam, EDGE, eye, see, type Seen } from './camera.ts';
import { brackets, course, ink, line, spot } from './draw.ts';
import { bodies, type Spot, tag } from './marks.ts';
import { g, H, W } from './stage.ts';
import { G } from '../war/fleets.ts';
import { contested, holds, type Post, travel, tripAt } from '../war/front.ts';
import type { Side } from '../war/galaxy.ts';
import { ARMS, LANES, nearestSector, type Sector, SECTORS, SPECKS, WIDE } from '../war/milkyway.ts';
import { span } from '../war/names.ts';
import { add, ramp, TAU, type Vec, Z } from '../maths.ts';

// a dot of the disc, by how much of its sector each side holds
const holder = (p: Post, lot: number): Side | 'sky' => (lot < p.ours ? 'us' : lot > 1 - p.theirs ? 'them' : 'sky');

export const drawDisc = (a: number) => {
  if (a < 0.02 || !LAY.sky) return;
  const s = 1 + a * 0.6;
  for (const who of ['sky', 'us', 'them'] as const) {
    g.fillStyle = C[who];
    g.globalAlpha = a * (who === 'sky' ? 0.6 : 0.85);
    for (const o of SPECKS) {
      if (holder(G.front.posts[o.sector], o.lot) !== who) continue;
      const q = see(o.at);
      if (q && q[0] > 0 && q[0] < W && q[1] > 0 && q[1] < H) g.fillRect(q[0], q[1], s, s);
    }
  }
};

const drawLanes = (a: number) => {
  for (const front of [false, true]) {
    ink(C.axes, a * (front ? 1 : 0.5), front ? 1.8 : 1.1);
    g.beginPath();
    for (const [i, j] of LANES) {
      const [p, q] = [G.front.posts[i], G.front.posts[j]];
      if (((p.ours > 0 && q.theirs > 0) || (p.theirs > 0 && q.ours > 0)) === front) line([SECTORS[i].at, SECTORS[j].at]);
    }
    g.stroke();
  }
};

// one dot for each fleet, yours to the left of the sector and the enemy's to the right
const GAP = 11;
const drawPosts = (p: Post, x: number, y: number) => {
  for (let i = 0; i < p.us; i++) spot(x - 13 - i * GAP, y, 3.8, C.us);
  for (let i = 0; i < p.them; i++) spot(x + 13 + i * GAP, y, 3.8, C.them, true);
};

// the same burst that marks a battle inside a sector
const burst = (x: number, y: number) => {
  ink(C.names, 1, 1.6);
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * TAU;
    g.moveTo(x + Math.cos(a) * 8, y + Math.sin(a) * 8);
    g.lineTo(x + Math.cos(a) * 12, y + Math.sin(a) * 12);
  }
  g.stroke();
};

const drawSector = (s: Sector, q: Seen, a: number) => {
  const wide = WIDE * q[2],
    p = G.front.posts[s.i],
    inside = ramp(14, 40, wide); // 1 once its stars are apart
  if (q[0] < -wide - 60 || q[0] > W + wide + 60 || q[1] < -wide - 60 || q[1] > H + wide + 60) return;
  // from inside one sector the others fade away
  const lit = s.i && s === nearestSector(eye) ? 1 : ramp(80, EDGE, cam.d);
  if (inside && lit && (s.i || cam.d > EDGE)) {
    g.fillStyle = C.stars;
    g.globalAlpha = lit;
    for (const o of s.stars) {
      const e = see(add(s.at, o));
      if (!e) continue;
      g.beginPath();
      g.arc(e[0], e[1], 1.2 + inside * 1.4, 0, TAU);
      g.fill();
    }
  }
  if (a < 0.5) return;
  const y = q[1] - inside * (wide + 10),
    busy = contested(p),
    of: Spot = { b: s.id, x: q[0], y, z: q[3], r: 8 + Math.max(p.us, p.them) * GAP, sight: busy ? undefined : 'far' };
  if (!inside) spot(q[0], q[1], 2.6, C.stars);
  if (busy) burst(q[0], y);
  drawPosts(p, q[0], y);
  bodies.push(of);
  tag(q[0], y, of.r, s.name, G.look === s.id ? 9 : s.i ? 4 : 6, { holder: holds(p), of });
};

const drawTrips = (t: number) => {
  for (const o of G.front.trips) {
    const at = tripAt(o, t),
      q = see(at);
    let from: Vec = at;
    for (const [k, i] of o.way.entries()) {
      if (k === o.way.length - 1) course(from, SECTORS[i].at, Z, C[o.side], false);
      else {
        ink(C[o.side], 0.6, 1.2);
        g.beginPath();
        line([from, SECTORS[i].at]);
        g.stroke();
      }
      from = SECTORS[i].at;
    }
    if (q) spot(q[0], q[1], 3.8, C[o.side], o.side === 'them');
  }
};

// where a fleet would go, along the lanes
const drawLoan = () => {
  const o = lending();
  if (!o) return;
  if (o.way.length < 2) {
    const q = see(SECTORS[o.way[0]].at);
    if (!q) return;
    ink(C.orders, 1, 1.6, [5, 5]);
    g.beginPath();
    g.moveTo(q[0], q[1]);
    g.lineTo(o.x, o.y);
    g.stroke();
    return;
  }
  const end = SECTORS[o.way.at(-1)!],
    before = SECTORS[o.way.at(-2)!],
    q = see(end.at);
  ink(C.orders, 1, 2);
  g.beginPath();
  line(o.way.slice(0, -1).map((i) => SECTORS[i].at));
  g.stroke();
  course(before.at, end.at, Z, C.orders, true);
  if (!q) return;
  brackets(q[0], q[1], 16, C.orders);
  tag(q[0], q[1], 14 + G.front.posts[end.i].them * GAP, fill(TEXT.order.world, { place: end.name, time: span(travel(o.way)) }), 10, {
    order: true,
  });
};

export const drawGalaxy = (a: number, t: number) => {
  if (a > 0.02) drawLanes(a);
  const list = SECTORS.map((s) => ({ s, q: see(s.at) })).sort((x, y) => (y.q?.[3] ?? 0) - (x.q?.[3] ?? 0));
  for (const { s, q } of list) if (q) drawSector(s, q, a);
  if (a < 0.5) return;
  drawTrips(t);
  drawLoan();
  for (const { name, at } of ARMS) {
    const q = see(at);
    if (q) tag(q[0], q[1], 0, name, 2, { a: 0.6 });
  }
};
