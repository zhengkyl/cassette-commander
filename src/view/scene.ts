// ---------- one picture: the galaxy, the sector with its stars, the system you are in, and the battlefield you are close to
import { add, clamp, cross, dot, len, mul, ramp, sub, TAU, unit, type Vec, X, Y, Z } from '../maths.ts';
import { C, LAY } from '../settings.ts';
import { drag, hover, turning } from '../ui/drag.ts';
import { setOver, think } from '../ui/orders.ts';
import { covered } from '../ui/sentence.ts';
import { targetAt } from '../ui/target.ts';
import { type Anchor, cam, close, EDGE, eye, followed, gone, home, mapped, markOf, onScreen, scale, see, type Seen, selected, spotOf, V } from './camera.ts';
import { brackets, ink, line, loop, pen, pieces, pointTo, ring, spot } from './draw.ts';
import { drawDust } from './dust.ts';
import { drawField, drawLoose } from './field.ts';
import { drawRoutes, rowOf, shares } from './fleets.ts';
import { drawGrids } from './grid.ts';
import { drawHorizon } from './horizon.ts';
import { influence } from './influence.ts';
import { labels } from './labels.ts';
import { within } from './local.ts';
import { balls, bodies, clearMarks, suns, tag, tags, taken } from './marks.ts';
import { drawGalaxy } from './milkyway.ts';
import { clearGhosts, drawFar } from './plans.ts';
import { g, H, W } from './stage.ts';
import { drawSystem } from './system.ts';
import { along, DUST, GLOBE, LAST, outOf, type Planet, PLANETS, type Star, STARS, UNIT, where } from '../war/galaxy.ts';
import { nearestSector } from '../war/milkyway.ts';
import { bodies as bodiesOf, EDGE as FIELD, fleetsOf } from '../war/space.ts';
import { fought, strength } from '../war/systems.ts';
import { chosen, G, ownerOf, place, systemAt } from '../war/war.ts';

const SYSTEM = LAST * UNIT, // a system's size
  WORLDS = STARS.map((s) => PLANETS.filter((p) => p.star === s.star));

export const draw = () => {
  const here = home().s,
    far = ramp(5, 14, cam.d), // 1 out in the cluster, 0 inside a system
    out = ramp(80, EDGE * 1.6, cam.d), // 1 out in the galaxy, 0 inside a sector
    near = 1 - ramp(80, EDGE, cam.d), // what belongs to one sector fades on the way out
    sector = nearestSector(eye);
  setOver(hover && !drag ? targetAt(...hover) : null); // by what was drawn last
  think();
  clearMarks();
  if (covered) taken.push(covered);
  clearGhosts();
  g.globalAlpha = 1;
  g.clearRect(0, 0, W, H); // the background and the stars of the galaxy are behind
  g.lineJoin = 'round';
  if (LAY.infl) influence(ramp(9, 26, cam.d) * near);
  drawDust(out * (1 - mapped() * 0.55)); // the map is for reading
  if (LAY.sky && near) drawSky(far, near, sector.at);
  if (far && near && LAY.axes) drawAxes(far * near, sector.at);
  if (far && near && LAY.guides) drawTies(far * near);
  drawGalaxy(out);
  // in the cluster, where the war is
  if (cam.d < EDGE && !sector.i) drawStars(here, far, near);
  const pick = selected(),
    turned = turning();
  if (G.look) drawPicked(G.look);
  if (pick && !onScreen(see(spotOf(pick)))) pointTo(spotOf(pick));
  const goes = followed();
  if (goes) drawFollowed(markOf(goes));
  if (turned?.about && turned.held) drawBall(turned.about, turned.held);
  labels(tags);
  if (LAY.horizon) drawHorizon();
};

const sizeOf = (id: string, k: number) => {
  const mark = bodies.find((q) => q.b === id),
    r = id[0] === 's' ? STARS[Number(id.slice(1))].r : id[0] === 'p' ? GLOBE * UNIT : 0;
  return Math.max(mark?.r ?? 6, r * k);
};
// the frame round the star, planet or gate selected
const drawPicked = (id: string) => {
  const q = place(id) && see(place(id)!);
  if (!q) return;
  pen(C.names, 1, 1.5);
  brackets(q[0], q[1], sizeOf(id, q[2]) + 7);
};
// a broken circle around whatever the view follows
const drawFollowed = (id: string) => {
  const q = place(id) && see(place(id)!);
  if (!q) return;
  const r = sizeOf(id, q[2]) + 13;
  ink(C.ui, 1, 1.5);
  g.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    g.moveTo(q[0] + r * Math.cos(a - 0.45), q[1] + r * Math.sin(a - 0.45));
    g.arc(q[0], q[1], r, a - 0.45, a + 0.45);
  }
  g.stroke();
};

const BALL = 40; // its radius in pixels, at every zoom level

// The ball a drag rolls: its outline and axis, and the point you hold with the lines through it. They keep their place in space,
// so they turn with everything else
const drawBall = (about: Anchor, held: Vec) => {
  if (gone(about)) return;
  const c = spotOf(about),
    q = see(c);
  if (!q) return;
  const { n } = cam,
    r = BALL / q[2],
    up = dot(held, n),
    u = unit(sub(held, mul(n, up))),
    v = cross(n, u),
    out = sub(add(eye, V, -cam.d), c),
    near = (p: Vec) => dot(sub(p, c), out) > r * r,
    hand = see(add(c, held, r));
  ink(C.names, 0.6, 1.2);
  g.beginPath();
  g.arc(q[0], q[1], BALL, 0, TAU);
  g.stroke();
  ink(C.names, 1, 1.6);
  g.beginPath();
  pieces(ring(c, u, n, r), near);
  pieces(ring(add(c, n, up * r), u, v, r * dot(held, u)), near);
  for (const k of [-1, 1]) line([add(c, n, k * r), add(c, n, k * r * 1.25)]);
  g.stroke();
  if (hand) spot(hand[0], hand[1], 4, C.names);
};

// stars nobody fights over: arms of the galaxy from outside, the night sky from inside
const drawSky = (far: number, a: number, mid: Vec) => {
  const s = far > 0.5 ? 1.5 : 1.2;
  g.fillStyle = C.sky;
  g.globalAlpha = a * (0.45 + Math.abs(far - 0.5) * 0.7);
  for (const p of DUST) {
    const q = see(add(mid, p));
    if (q) g.fillRect(q[0], q[1], s, s);
  }
};

// each axis, and the way its ticks point
const ACROSS = [
  [X, Y],
  [Y, X],
  [Z, X],
];
const drawAxes = (far: number, mid: Vec) => {
  for (const [from, to, a] of [
    [0, 20, 1],
    [20, 38, 0.6],
    [38, 56, 0.3],
  ]) {
    ink(C.axes, far * a, 1.3);
    g.beginPath();
    for (const [d, e] of ACROSS)
      for (const w of [-1, 1]) {
        line(Array.from({ length: to - from + 1 }, (_, i) => add(mid, d, w * (from + i))));
        for (let i = from + 1; i <= to; i++) {
          const l = i % 5 ? 0.22 : 0.6,
            c = add(mid, d, w * i);
          line([add(c, e, -l), add(c, e, l)]);
        }
      }
    g.stroke();
  }
};

// tie the chosen thing back to the axes, so its place in depth is plain
const drawTies = (far: number) => {
  const [f] = chosen(),
    p = (G.look && place(G.look)) || (f && place('f' + f.id));
  if (!p) return;
  const foot: Vec = [p[0], p[1], 0];
  ink(C.guides, far * 0.9, 1.2, [2, 4]);
  g.beginPath();
  line([p, foot, [p[0], 0, 0]]);
  line([foot, [0, p[1], 0]]);
  line([p, [0, 0, p[2]]]);
  g.stroke();
};

// ---------- the stars of the cluster, with their planets and fleets
const drawStars = (here: Star | null, far: number, near: number) => {
  const inside = here ? ramp(9, 6.5, cam.d) : 0, // 1 once you see the system you are in, and not only its star
    list = STARS.map((s) => ({ s, q: see(s.at) })).sort((a, b) => (b.q?.[3] ?? -1) - (a.q?.[3] ?? -1));
  if (here && LAY.mesh) drawGrids(here, inside);
  drawRoutes(1 - inside);
  for (const { s, q } of list) if (s !== here && q) drawStar(s, q, far, here ? ramp(5, 9, cam.d) : 1, near);
  if (here) {
    const q = see(here.at);
    drawOrbits(here, inside);
    drawHere(here, q, far, inside, near);
  }
  drawFar(near);
};

const drawStar = (s: Star, q: Seen, far: number, light: number, near: number) => {
  const wide = SYSTEM * q[2]; // the system's size on screen
  if (q[0] < -wide - 60 || q[0] > W + wide + 60 || q[1] < -wide - 60 || q[1] > H + wide + 60) return;
  const a = ramp(16, 80, wide) * light;
  if (a > 0) {
    if (LAY.orbits) {
      ink(C.orbits, a * 0.65, 1);
      g.beginPath();
      for (const p of WORLDS[s.star]) line(round(s, p));
      g.stroke();
    }
    for (const p of WORLDS[s.star]) dotOf(p, a, see(where(p.id, G.t)));
  }
  drawSun(s, q, far);
  starTag(s, q);
  drawForces(s, q, light * near);
};
// an orbit from far off
const round = (s: Star, p: Planet) => Array.from({ length: 73 }, (_, i) => outOf(s, mul(along(p.on, (i / 72) * TAU), p.R)));

const starTag = (s: Star, q: Seen, a = 1) => {
  const own = WORLDS[s.star].map((p) => ownerOf(p.id)),
    who = own.every((o) => o === own[0]) ? own[0] : 'mixed';
  tag(q[0], q[1], Math.max(7, s.r * q[2]), s.name, 4, { short: s.code, holder: who, z: q[3], a });
};
const drawSun = (s: Star, q: Seen, far: number) => {
  const px = s.r * q[2];
  spot(q[0], q[1], Math.max(px, (2.6 + ramp(0, 5, px) * 2.4) * (1 + far * (clamp(cam.d / q[3], 0.7, 1.5) - 1))), C.stars);
  if (px > 5) {
    balls.push([q[0], q[1], px, q[3]]);
    suns.push({ x: q[0], y: q[1], r: px });
  }
  bodies.push({ b: s.id, x: q[0], y: q[1], r: Math.max(6, px) });
};
// from out there the fleets in a system stand in rows under its star, and a ring round it says that they fight
const drawForces = (s: Star, q: Seen, a: number) => {
  if (a < 0.02) return;
  const sys = systemAt(s.star),
    r = Math.max(13, s.r * q[2] + 6),
    fights = bodiesOf(sys).filter((b) => fought(b.field));
  if (fights.length) {
    const [us, them] = (['us', 'them'] as const).map((side) => fights.reduce((n, b) => n + strength(b.field, side), 0));
    shares(q[0], q[1], r, us, them, a);
  }
  rowOf(fleetsOf(sys), q[0], q[1] + r + 9, () => a);
};
const dotOf = (p: Planet, a: number, q: Seen | null) => {
  if (!q) return;
  g.globalAlpha = a;
  g.fillStyle = C.planets;
  g.beginPath();
  g.arc(q[0], q[1], 1.8 + ramp(0, 0.03, scale()) * 1.8, 0, TAU);
  g.fill();
  if (p.ring) {
    ink(C.planets, a, 1);
    g.beginPath();
    g.ellipse(q[0], q[1], 6.5, 2, -0.4, 0, TAU);
    g.stroke();
  }
};

// ---------- the system you are in
// up close the orbits would all be at different heights, which tells you nothing. The farthest go first, and the one you are at goes last
const drawOrbits = (s: Star, a: number) => {
  if (!LAY.orbits) return;
  const from = len(sub(eye, s.at)) / UNIT,
    far = Math.min(1, Math.log((12.5 * 2.4) / Math.max(0.05, scale() * 5)) / Math.log(3));
  for (const p of WORLDS[s.star]) {
    const fits = Math.min(far, (0.9 - (Math.abs(from - p.R) * scale()) / W) / 0.4);
    if (fits <= 0) continue;
    pen(C.orbits, 0.65 * fits * a, 1);
    loop((part) => outOf(s, mul(along(p.on, part * TAU), p.R)));
  }
};
const drawHere = (s: Star, q: Seen | null, far: number, a: number, near: number) => {
  const sys = systemAt(s.star),
    up = close();
  if (q) {
    drawSun(s, q, far);
    if (a < 1) starTag(s, q, 1 - a);
    drawForces(s, q, (1 - a) * near);
  }
  for (const p of WORLDS[s.star]) {
    const w = see(where(p.id, G.t));
    if (up < 1) dotOf(p, Math.max(a, 0.3) * (1 - up), w);
  }
  if (up < 1) within(s, [0, 0, 0], () => drawSystem(sys, a * (1 - up)));
  if (!up) return;
  for (const b of bodiesOf(sys)) {
    const w = see(outOf(s, b.pos)),
      r = FIELD * scale() * 1.4;
    if (w && w[0] > -r && w[0] < W + r && w[1] > -r && w[1] < H + r) drawField(b.field, up, s);
  }
  for (const f of sys.fleets) {
    const w = see(outOf(s, f.pos));
    if (onScreen(w)) drawLoose(f, up, s);
  }
};
