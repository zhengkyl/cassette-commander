// ---------- the galaxy from outside: its sectors, the jump gates that join them, and the fleets at each
import { C, MOCK, type Role } from '../settings.ts';
import { fill, TEXT } from '../text.ts';
import { hover, lending } from '../ui/drag.ts';
import { cam, EDGE, eye, mapped, see, type Seen } from './camera.ts';
import { brackets, course, ink, line, long, spot } from './draw.ts';
import { bodies, REACH, type Spot, tag } from './marks.ts';
import { g, H, W } from './stage.ts';
import { G } from '../war/fleets.ts';
import { contested, holds, lean, type Post, travel, tripAt } from '../war/front.ts';
import { where } from '../war/galaxy.ts';
import { ARMS, LINKS, nearestSector, NEXT, reach, type Sector, SECTORS, WIDE } from '../war/milkyway.ts';
import { span } from '../war/names.ts';
import { add, cross, mix, mul, ramp, sub, TAU, unit, type Vec, Z } from '../maths.ts';

// ---------- how much shows. Tilted and from far out the galaxy is there to look at, so only a little of the network does. All of
// it does on the map, as you come closer, and while you send a fleet. Whatever is a few jumps from the pointer always does
let all = 1, // how much of the whole network
  map = 0,
  around: number[] = [], // how much of each sector's surroundings, for the pointer
  live = new Set<number>(); // sectors where the sides meet
const isFront = (a: Post, b: Post) => (a.ours > 0 && b.theirs > 0) || (a.theirs > 0 && b.ours > 0);
const reveal = () => {
  const { posts, gates } = G.front,
    yes = () => true,
    on =
      hover &&
      SECTORS.map((s) => ({ i: s.i, q: see(s.at) }))
        .map(({ i, q }) => ({ i, far: q ? Math.hypot(q[0] - hover![0], q[1] - hover![1]) : 1e9 }))
        .reduce((a, b) => (b.far < a.far ? b : a)),
    from = on && on.far < REACH ? on.i : G.look?.[0] === 'g' ? Number(G.look.slice(1)) : -1;
  map = mapped();
  all = Math.max(map, ramp(17000, 10000, cam.d), lending() || MOCK.net === 'lines' ? 1 : 0);
  around = from < 0 ? [] : reach(from, yes, (l) => !gates[l].down).far.map((n) => [1, 1, 0.7, 0.35][n] ?? 0);
  live = new Set(LINKS.flatMap(({ a, b }, i) => (!gates[i].down && isFront(posts[a], posts[b]) ? [a, b] : [])));
};
const linkShows = (i: number) => {
  const { a, b } = LINKS[i],
    front = MOCK.net === 'front' && live.has(a) && live.has(b) && isFront(G.front.posts[a], G.front.posts[b]);
  return Math.max(all, Math.min(around[a] ?? 0, around[b] ?? 0), front || G.look === 'l' + i ? 1 : 0);
};
const sectorShows = (i: number) =>
  Math.max(all, around[i] ?? 0, !i || MOCK.net === 'dots' || (MOCK.net === 'front' && live.has(i)) ? 1 : 0);

// ---------- the network. Each half of a link has the color of whoever holds the sector at that end, so the front is wherever two
// colors meet, and the bright links are the ones fought over. An arrowhead points the way it moved over the last month
const tint = (p: Post): Role => (p.ours > p.theirs ? 'us' : p.theirs > p.ours ? 'them' : p.ours ? 'names' : 'gates');
interface Half {
  from: Vec;
  to: Vec;
}
const drawLinks = (a: number) => {
  const { posts, gates, past } = G.front,
    strokes = new Map<string, { col: string; a: number; w: number; dash: number[]; halves: Half[] }>(),
    put = (from: Vec, to: Vec, col: string, alpha: number, w: number, dash: number[] = []) => {
      const key = [col, alpha, w, dash.length].join(),
        o = strokes.get(key) ?? { col, a: alpha, w, dash, halves: [] };
      strokes.set(key, o);
      o.halves.push({ from, to });
    },
    arrows: { at: Vec; way: Vec; col: string }[] = [];
  LINKS.forEach((l, i) => {
    const [p, q] = [posts[l.a], posts[l.b]],
      [A, B] = [SECTORS[l.a].at, SECTORS[l.b].at],
      { down, hp, job } = gates[i],
      front = isFront(p, q),
      shows = linkShows(i),
      // where the colors meet: nearer to whoever is being pushed back
      meet = mix(A, B, 0.5 + (tint(p) === tint(q) ? 0 : (lean(p) + lean(q)) * (lean(p) >= lean(q) ? 0.18 : -0.18))),
      wide = (front ? 2.2 : 1) * (l.long ? 1.7 : 1),
      light = (front ? 1 : l.long ? 0.8 : 0.6) * shows;
    if (shows < 0.05) return;
    for (const [end, post] of [
      [A, p],
      [B, q],
    ] as const) {
      const col = C[tint(post)];
      // a destroyed gate leaves a stump at each end, which grows back as it is repaired
      if (down) put(end, mix(end, meet, 0.22 + hp * 0.78), col, 0.8 * shows, 1.4, [2, 4]);
      else put(end, meet, col, light, wide, hp < 1 ? [7, 4] : []);
    }
    if (job) crossing(A, B, a * shows, C[job.side === 'us' ? 'orders' : 'them'], job.kind === 'mend');
    else if (down) crossing(A, B, a * shows, C.names);
    if (front && !down && past[0] && all > 0.5) {
      const moved = lean(p) + lean(q) - past[0][l.a] - past[0][l.b];
      if (Math.abs(moved) > 0.5) {
        const toB = lean(p) > lean(q) === moved > 0;
        arrows.push({ at: meet, way: toB ? sub(B, A) : sub(A, B), col: C[moved > 0 ? 'us' : 'them'] });
      }
    }
  });
  for (const o of [...strokes.values()].sort((x, y) => x.w - y.w)) {
    ink(o.col, a * o.a, o.w, o.dash);
    g.beginPath();
    for (const h of o.halves) long(h.from, h.to);
    g.stroke();
  }
  for (const o of arrows) arrowhead(o.at, o.way, o.col, a);
};

// two points a little way apart along a line on screen, as where it is and which way it goes
const heading = (at: Vec, way: Vec) => {
  const q = see(at),
    e = q && see(add(at, unit(way), 12 / q[2]));
  if (!q || !e) return null;
  const n = Math.hypot(e[0] - q[0], e[1] - q[1]) || 1;
  return { x: q[0], y: q[1], dx: (e[0] - q[0]) / n, dy: (e[1] - q[1]) / n };
};
const arrowhead = (at: Vec, way: Vec, col: string, a: number) => {
  const h = heading(at, way);
  if (!h) return;
  const { x, y, dx, dy } = h;
  g.globalAlpha = a;
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(x + dx * 9, y + dy * 9);
  g.lineTo(x - dx * 4 - dy * 6, y - dy * 4 + dx * 6);
  g.lineTo(x - dx * 4 + dy * 6, y - dy * 4 - dx * 6);
  g.fill();
};

// a mark on a link: a cross in the middle where a gate is gone or being destroyed, and a plus where it is being repaired
const crossing = (A: Vec, B: Vec, a: number, col: string, plus = false) => {
  const q = see(mix(A, B, 0.5));
  if (!q) return;
  const [i, j] = plus ? [5.5, 0] : [4, 4];
  ink(col, a, 1.8);
  g.beginPath();
  g.moveTo(q[0] - i, q[1] - j);
  g.lineTo(q[0] + i, q[1] + j);
  g.moveTo(q[0] + j, q[1] - i);
  g.lineTo(q[0] - j, q[1] + i);
  g.stroke();
};

// a link is picked by its middle, if it is long enough on screen to tell it from its ends
const markLinks = () => {
  LINKS.forEach((l, i) => {
    const [p, q] = [see(SECTORS[l.a].at), see(SECTORS[l.b].at)],
      id = 'l' + i,
      m = see(where(id, 0));
    if (!m || linkShows(i) < 0.3 || (G.look !== id && (!p || !q || Math.hypot(p[0] - q[0], p[1] - q[1]) < 44))) return;
    const of: Spot = { b: id, x: m[0], y: m[1], z: m[3], r: 5, sight: 'far' };
    bodies.push(of);
    tag(m[0], m[1], 10, gateName(i), 3, { of });
  });
};
export const gateName = (link: number) => fill(TEXT.galaxy.gate, { a: SECTORS[LINKS[link].a].name, b: SECTORS[LINKS[link].b].name });

// inside a sector: a gate for each it leads to, out past the last star on the side that sector is on. One that is destroyed is
// in pieces, and they come together again as it is repaired
const RING = 1.7;
export const drawGates = (s: Sector, a: number) => {
  for (const { link, to } of NEXT[s.i]) {
    const { hp, down, job } = G.front.gates[link],
      way = unit(sub(SECTORS[to].at, s.at)),
      c = add(s.at, way, WIDE * 1.35),
      side = unit(cross(way, Z)),
      up = cross(side, way),
      q = see(c);
    if (!q) continue;
    const loose = down ? 1 - hp : 0,
      rim = (n: number, k: number) => add(mul(side, Math.cos(n) * k), up, Math.sin(n) * k);
    ink(C.gates, a * (down ? 0.6 : 1), 1.8);
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const mid = ((i + 0.5) / 6) * TAU,
        off = add(c, rim(mid, RING * loose * (0.25 + 0.3 * ((i * 7) % 3)))),
        half = (TAU / 12) * (1 - loose * 0.45);
      for (const k of [1, 0.72]) line(Array.from({ length: 9 }, (_, n) => add(off, rim(mid + (n / 4 - 1) * half, RING * k))));
      line([add(off, rim(mid, RING)), add(off, rim(mid, RING * 1.25))]);
    }
    g.stroke();
    // how far the work has got
    if (job) {
      ink(C[job.side === 'us' ? 'orders' : 'them'], a, 2.4);
      g.beginPath();
      const done = job.kind === 'wreck' ? 1 - hp : hp;
      line(Array.from({ length: 49 }, (_, n) => add(c, rim((n / 48) * TAU * done, RING * 1.5))));
      g.stroke();
    }
    const r = Math.max(8, RING * 1.3 * q[2]),
      of: Spot = { b: 'l' + link, x: q[0], y: q[1], z: q[3], r, sight: 'far' };
    bodies.push(of);
    tag(q[0], q[1], r, SECTORS[to].name, 5, { holder: holds(G.front.posts[to]), a, of });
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
    shows = sectorShows(s.i),
    of: Spot = {
      b: s.id,
      x: q[0],
      y,
      z: q[3],
      r: detail ? 8 + Math.max(p.us, p.them) * GAP * detail : 4,
      sight: busy && p.us && detail ? undefined : 'far', // only battles of yours are named
    };
  if (!inside) {
    // on the map a sector is a square in the color of whoever holds it, as beside its name
    g.globalAlpha = shows;
    const held = holds(p),
      flat = Math.max(map * (1 - detail), all < 0.5 && MOCK.net === 'dots' ? 0.7 : 0),
      r = 1.3 + detail * 0.9 + flat * 1.7;
    g.fillStyle = flat > 0.3 ? (held === 'mixed' ? C.names : held ? C[held] : C.gates) : C.stars;
    g.beginPath();
    if (flat > 0.3) g.rect(q[0] - r, q[1] - r, r * 2, r * 2);
    else g.arc(q[0], q[1], r, 0, TAU);
    g.fill();
    if (map > 0.5 && busy && !detail) burst(q[0], q[1], map);
  }
  if (detail) {
    if (busy) burst(q[0], y, detail);
    drawPosts(p, q[0], y, detail);
  }
  bodies.push(of);
  tag(q[0], y, of.r, s.name, chosen ? 9 : s.i ? 4 : 8, {
    holder: holds(p),
    of: s.i ? of : undefined,
    a: s.i ? Math.max(0.3, detail, around[s.i] ?? 0) : 1,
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
    reveal();
    drawLinks(a);
    if (a > 0.5) markLinks();
  }
  const at = nearestSector(eye),
    list = SECTORS.map((s) => ({ s, q: see(s.at) })).sort((x, y) => (y.q?.[3] ?? 0) - (x.q?.[3] ?? 0));
  for (const { s, q } of list) if (q) drawSector(s, q, a, at);
  if (a < 0.5) return;
  drawTrips(t);
  drawLoan();
  for (const { name, at } of ARMS) {
    const q = see(at),
      far = ramp(14000, 22000, cam.d) * (MOCK.net === 'lines' ? 1 : map); // up close they would only be in the way
    if (q && far) tag(q[0], q[1], 0, name, 2, { a: 0.45 * far });
  }
};
