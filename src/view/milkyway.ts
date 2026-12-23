// ---------- the galaxy from outside: its sectors, the jump gates that join them, and the fleets at each
import { C, MOCK } from '../settings.ts';
import { fill, TEXT } from '../text.ts';
import { lending } from '../ui/drag.ts';
import { cam, EDGE, eye, see, type Seen } from './camera.ts';
import { brackets, course, ink, line, long, ring, spot } from './draw.ts';
import { drawFronts } from './fronts.ts';
import { bodies, type Spot, tag } from './marks.ts';
import { g, H, W } from './stage.ts';
import { G } from '../war/fleets.ts';
import { contested, holds, type Post, travel, tripAt } from '../war/front.ts';
import { ARMS, KPC, LINKS, MIDDLE, nearestSector, NEXT, type Sector, SECTORS, WIDE } from '../war/milkyway.ts';
import { span } from '../war/names.ts';
import { add, cross, mul, ramp, sub, TAU, unit, X, Y, Z } from '../maths.ts';

// which sectors a jump leads between. Long gates join the hubs of two networks
const drawLinks = (a: number) => {
  const dim = MOCK.war === 1 ? 0 : MOCK.war === 3 ? 0.28 : 0.42;
  for (const big of [false, true]) {
    ink(C.gates, a * dim * (big ? 1.5 : 1), big ? 1.6 : 1);
    g.beginPath();
    for (const l of LINKS) if (l.long === big) long(SECTORS[l.a].at, SECTORS[l.b].at);
    g.stroke();
  }
};

// inside a sector: a gate for each it leads to, out past the last star on the side that sector is on. A click on it means the
// sector beyond
const RING = 1.7;
export const drawGates = (s: Sector, a: number) => {
  for (const i of NEXT[s.i]) {
    const to = SECTORS[i],
      way = unit(sub(to.at, s.at)),
      c = add(s.at, way, WIDE * 1.35),
      side = unit(cross(way, Z)),
      up = cross(side, way),
      q = see(c);
    if (!q) continue;
    ink(C.gates, a, 1.8);
    g.beginPath();
    for (const k of [1, 0.72]) line(ring(c, side, up, RING * k, 48));
    for (let k = 0; k < 8; k++) {
      const p = add(mul(side, Math.cos((k / 8) * TAU)), up, Math.sin((k / 8) * TAU));
      line([add(c, p, RING), add(c, p, RING * 1.3)]);
    }
    g.stroke();
    ink(C.gates, a * 0.6, 1.2, [3, 5]);
    g.beginPath();
    line([c, add(c, way, 9)]);
    g.stroke();
    const r = Math.max(8, RING * 1.3 * q[2]);
    bodies.push({ b: to.id, x: q[0], y: q[1], z: q[3], r });
    tag(q[0], q[1], r, to.name, 5, { holder: holds(G.front.posts[i]), a });
  }
};

// MOCK: rings around the middle of the galaxy, every ten thousand light years, and a line across
const LY = KPC / 3262;
const drawRings = (a: number) => {
  ink(C.axes, a * 0.55, 1);
  g.beginPath();
  for (let n = 10; n <= 50; n += 10) line(ring(MIDDLE, X, Y, n * 1000 * LY, 180));
  for (const d of [X, Y, Z])
    for (const w of [-1, 1]) {
      const end = d === Z ? 20 : 54;
      line([MIDDLE, add(MIDDLE, d, w * end * 1000 * LY)]);
      for (let n = 2; n <= end; n += 2) {
        const c = add(MIDDLE, d, w * n * 1000 * LY),
          l = n % 10 ? 90 : 240;
        line([add(c, d === X ? Y : X, -l), add(c, d === X ? Y : X, l)]);
      }
    }
  g.stroke();
  for (let n = 10; n <= 50; n += 10) {
    const q = see(add(MIDDLE, X, n * 1000 * LY));
    if (q) tag(q[0], q[1], 4, fill(TEXT.galaxy.ring, { n }), 3, { a: a * 0.75 });
  }
};

// one dot for each fleet, yours to the left of the sector and the enemy's to the right
const GAP = 11;
const drawPosts = (p: Post, x: number, y: number, k: number) => {
  if (Math.max(p.us, p.them) > 6) k *= 0.6;
  for (let i = 0; i < p.us; i++) spot(x - (13 + i * GAP) * k, y, 3.8 * k, C.us);
  for (let i = 0; i < p.them; i++) spot(x + (13 + i * GAP) * k, y, 3.8 * k, C.them, true);
};

// the same burst that marks a battle inside a sector
const burst = (x: number, y: number, a: number) => {
  ink(C.names, a, 1.6);
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * TAU;
    g.moveTo(x + Math.cos(a) * 8, y + Math.sin(a) * 8);
    g.lineTo(x + Math.cos(a) * 12, y + Math.sin(a) * 12);
  }
  g.stroke();
};

const drawSector = (s: Sector, q: Seen, a: number, at: Sector) => {
  const wide = WIDE * q[2],
    p = G.front.posts[s.i],
    inside = ramp(14, 40, wide); // 1 once its stars are apart
  if (q[0] < -wide - 60 || q[0] > W + wide + 60 || q[1] < -wide - 60 || q[1] > H + wide + 60) return;
  // from inside one sector the others fade away
  const lit = s.i && s === at ? 1 : ramp(80, EDGE, cam.d);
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
  // from far out a sector is only a point of light. Its fleets and its name come up as you get closer
  const y = q[1] - inside * (wide + 10),
    busy = contested(p),
    chosen = G.look === s.id,
    detail = chosen ? 1 : ramp(11000, 6500, q[3]),
    of: Spot = {
      b: s.id,
      x: q[0],
      y,
      z: q[3],
      r: detail ? 8 + Math.max(p.us, p.them) * GAP * detail : 4,
      sight: busy && detail ? undefined : 'far',
    };
  if (!inside) {
    g.globalAlpha = 1;
    g.fillStyle = C.stars;
    g.beginPath();
    g.arc(q[0], q[1], 1.3 + detail * 0.9, 0, TAU);
    g.fill();
  }
  if (detail) {
    if (busy) burst(q[0], y, detail);
    drawPosts(p, q[0], y, detail);
  }
  if (!s.i && !inside && !chosen) brackets(q[0], q[1], Math.max(10, of.r), C.names); // you are here
  bodies.push(of);
  tag(q[0], y, of.r + (s.i ? 0 : 4), s.name, chosen ? 9 : s.i ? 4 : 8, {
    holder: holds(p),
    of: s.i ? of : undefined,
    a: s.i ? 0.3 + detail * 0.7 : 1,
  });
};

// fleets under way, and the next sector they jump to
const drawTrips = (t: number) => {
  for (const o of G.front.trips) {
    const at = tripAt(o, t),
      q = see(at),
      detail = q ? ramp(11000, 6500, q[3]) : 0;
    if (!q || !detail) continue;
    course(at, SECTORS[o.way[0]].at, Z, C[o.side], false);
    spot(q[0], q[1], 3.8 * detail, C[o.side], o.side === 'them');
  }
};

// where a fleet would go, through the gates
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
  o.way.slice(1, -1).forEach((i, k) => long(SECTORS[o.way[k]].at, SECTORS[i].at));
  g.stroke();
  course(before.at, end.at, Z, C.orders, true);
  if (!q) return;
  brackets(q[0], q[1], 16, C.orders);
  tag(q[0], q[1], 20, fill(TEXT.order.world, { place: end.name, time: span(travel(o.way)) }), 10, {
    order: true,
  });
};

export const drawGalaxy = (a: number, t: number) => {
  if (a > 0.02) {
    if (MOCK.size === 2) drawRings(a * ramp(3000, 9000, cam.d));
    drawFronts(a, cam.d);
    drawLinks(a);
  }
  const at = nearestSector(eye),
    list = SECTORS.map((s) => ({ s, q: see(s.at) })).sort((x, y) => (y.q?.[3] ?? 0) - (x.q?.[3] ?? 0));
  for (const { s, q } of list) if (q) drawSector(s, q, a, at);
  if (a < 0.5) return;
  drawTrips(t);
  drawLoan();
  for (const { name, at } of ARMS) {
    const q = cam.d > 4000 && see(at);
    if (q) tag(q[0], q[1], 0, name, 2, { a: 0.6 });
  }
};
