// ---------- the galaxy from outside: its sectors, and the jump gates that join them
import { add, clamp, ramp, TAU } from '../maths.ts';
import { C } from '../settings.ts';
import { hover } from '../ui/drag.ts';
import { cam, EDGE, eye, mapped, see, type Seen } from './camera.ts';
import { ink, long } from './draw.ts';
import { bodies, tag } from './marks.ts';
import { g, H, W } from './stage.ts';
import { G } from '../war/fleets.ts';
import { ARMS, jumps, LINKS, nearestSector, type Sector, sectorOf, SECTORS, WIDE } from '../war/milkyway.ts';

// ---------- how much shows. The map and the view from the side are opposites: on the map the network is bright and the stars are
// faint, and from the side it is the other way round. From furthest out there are only stars. What is a few jumps from the pointer,
// or else from the selected sector, is always bright, and so is everything once you are close
const FAINT = 0.35;
let all = 1, // how much of the whole network
  from: Sector | undefined, // the sector whose surroundings show
  around: number[] = []; // and how much of each
const reveal = () => {
  const side = FAINT * ramp(34000, 25000, cam.d) + (1 - FAINT) * ramp(11000, 6500, cam.d);
  all = side + (1 - side) * mapped();
  from = pointed() ?? sectorOf(G.look);
  around = from ? jumps(from.i).map((n) => [1, 1, 0.7, 0.35][n] ?? 0) : [];
};
const pointed = () => {
  if (!hover) return;
  const [x, y] = hover,
    gaps = SECTORS.map((s) => {
      const q = see(s.at);
      return q ? Math.hypot(q[0] - x, q[1] - y) : Infinity;
    }),
    least = Math.min(...gaps);
  return least < 20 ? SECTORS[gaps.indexOf(least)] : undefined;
};
const shows = (i: number) => Math.max(all, around[i] ?? 0);

const drawLinks = (a: number) => {
  for (const wide of [false, true]) {
    // links that show equally are drawn in one go
    const strokes = new Map<number, typeof LINKS>();
    for (const l of LINKS) {
      const light = Math.min(shows(l.a), shows(l.b));
      if (l.long === wide && light > 0.05) strokes.set(light, [...(strokes.get(light) ?? []), l]);
    }
    for (const [light, list] of strokes) {
      ink(C.gates, a * light * (wide ? 0.8 : 0.6), wide ? 1.7 : 1);
      g.beginPath();
      for (const l of list) long(SECTORS[l.a].at, SECTORS[l.b].at);
      g.stroke();
    }
  }
};

const dot = (x: number, y: number, r: number, a: number) => {
  g.globalAlpha = a;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
};

// the bones of the creature a sector's stars make, thicker and brighter the nearer they are
const drawBones = (s: Sector, a: number) => {
  for (const [i, j] of a > 0 ? s.bones : []) {
    const ends = [i, j].map((k) => add(s.at, s.stars[k])),
      [p, q] = ends.map((e) => see(e)?.[3] ?? cam.d), // how deep they are
      near = clamp(((2 * cam.d) / (p + q)) ** 1.5, 0.5, 1.7);
    ink(C.names, a * 0.6 * Math.min(1, near), near);
    g.beginPath();
    long(ends[0], ends[1]);
    g.stroke();
  }
};

// from far out a sector is a point of light, and closer in the stars in it come apart
const drawSector = (s: Sector, q: Seen, at: Sector) => {
  const wide = WIDE * q[2],
    inside = ramp(14, 40, wide); // 1 once its stars are apart
  if (q[0] < -wide - 60 || q[0] > W + wide + 60 || q[1] < -wide - 60 || q[1] > H + wide + 60) return;
  g.fillStyle = C.stars;
  // from inside one sector the others fade away. The one you play in has real stars there instead
  const lit = s.i && s === at ? 1 : ramp(80, EDGE, cam.d);
  drawBones(s, inside * (s === at ? ramp(5, 14, cam.d) : lit));
  if (inside && lit && (s.i || cam.d > EDGE))
    for (const o of s.stars) {
      const e = see(add(s.at, o));
      if (e) dot(e[0], e[1], 1.2 + inside * 1.4, lit);
    }
  if (cam.d < EDGE) return;
  const chosen = G.look === s.id,
    y = q[1] - inside * (wide + 10),
    r = s.i ? 1.5 + ramp(11000, 6500, q[3]) * 0.9 : 3;
  if (!inside) dot(q[0], q[1], r, s.i ? shows(s.i) : 1);
  bodies.push({ b: s.id, x: q[0], y, r: 4 });
  // the cluster you play in is always named, and another only while you point at it or select it
  if (!s.i || chosen || s === from) tag(q[0], y, 5, s.name, chosen ? 9 : 8, {});
};

export const drawGalaxy = (a: number) => {
  if (a) {
    reveal();
    drawLinks(a);
  }
  const at = nearestSector(eye);
  for (const s of SECTORS) {
    const q = see(s.at);
    if (q) drawSector(s, q, at);
  }
  // up close the names of the arms would only be in the way
  const far = ramp(14000, 22000, cam.d) * mapped();
  for (const { name, at } of far ? ARMS : []) {
    const q = see(at);
    if (q) tag(q[0], q[1], 0, name, 2, { a: 0.45 * far });
  }
};
