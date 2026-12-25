import { add, clamp, cross, dot, len, mul, ramp, sub, TAU, unit, type Vec, X, Y, Z } from '../maths.ts';
import { C, LAY } from '../settings.ts';
import { ballShows } from '../ui/ball.ts';
import { gunners, hover, ordering, told, turning } from '../ui/drag.ts';
import {
  type Anchor,
  BALL,
  cam,
  EDGE,
  eye,
  gone,
  type Here,
  home,
  mapped,
  MESH,
  onScreen,
  see,
  type Seen,
  selected,
  spotOf,
  V,
} from './camera.ts';
import { APART, brackets, clearOf, disc, globe, ink, line, pieces, pointTo, ring, shade, spot, SYSTEM } from './draw.ts';
import { drawDust } from './dust.ts';
import { drawHorizon } from './horizon.ts';
import { influence } from './influence.ts';
import { labels } from './labels.ts';
import { bodies, clearMarks, groups, isFoe, tag, tags, under, veil } from './marks.ts';
import { mesh } from './mesh.ts';
import { drawGalaxy, drawGates } from './milkyway.ts';
import { drawFigures } from './shapes.ts';
import { drawCourses, drawFleetOrbits, drawFollowed, drawOrder, drawShips, gather } from './ships.ts';
import { F, g, H, W } from './stage.ts';
import { drawHold, drawLinks, nearness, survey } from './groups.ts';
import { alive, centre, G, place, posOf, type Ship } from '../war/fleets.ts';
import { BODY, DUST, type Planet, PLANETS, type Star, STARS, where } from '../war/galaxy.ts';
import { nearestSector } from '../war/milkyway.ts';
import { chosen } from '../war/names.ts';

// a ship, where it is, and where that is on screen
export interface Live {
  s: Ship;
  w: Vec;
  q: Seen;
}

interface World {
  p: Planet;
  c: Vec;
  z: Seen;
}

export const draw = () => {
  const t = G.t,
    here = home(),
    far = ramp(5, 14, cam.d), // 1 out in the sector, 0 inside a system
    out = ramp(80, EDGE * 1.6, cam.d), // 1 out in the galaxy, 0 inside a sector
    near = 1 - ramp(80, EDGE, cam.d), // what belongs to one sector fades on the way out
    sector = nearestSector(eye),
    mid = sector.at,
    inside = cam.d < EDGE && !sector.i; // in the sector whose war is played
  clearMarks();
  g.globalAlpha = 1;
  g.clearRect(0, 0, W, H); // the background and the stars of the galaxy are behind
  g.lineJoin = 'round';
  survey();
  if (LAY.infl) influence(ramp(9, 26, cam.d) * near);
  drawDust(out * (1 - mapped() * 0.55)); // the map is for reading
  if (LAY.sky && near) drawSky(far, near, mid);
  if (far && near && LAY.axes) drawAxes(far * near, mid, !!turning() || !!ordering());
  if (far && near && !sector.i) {
    drawFigures(far * near);
    drawLinks(far * near);
  }
  if (far && near && LAY.guides) drawTies(far * near, t);
  drawGalaxy(out, t);
  if (far && near) drawGates(sector, far * near);
  if (inside) {
    drawSystems(here, far, t);
    drawBattles(t);
  }
  const all = G.ships
      .filter((s) => inside && alive(s))
      .flatMap((s): Live[] => {
        const w = posOf(s, t),
          q = see(w);
        return q ? [{ s, w, q }] : [];
      }),
    picked = new Set(G.sel),
    // from inside a system, fleets at other stars would look as if they were here
    live = all.filter(({ s, w, q }) => veil(q[3]) < 1 || picked.has(s.id) || (here.s && len(sub(w, here.s.at)) < SYSTEM * 1.5));
  drawCourses(all, picked, t);
  gather(live, 'us');
  gather(live, 'them');
  if (here.s && here.p) drawFleetOrbits(here.s, here.p, live, picked, t);
  if (cam.d < 0.5) drawFire(live, t);
  drawShips(picked);
  const order = ordering();
  if (order) drawOrder(order, t);
  if (gunners) drawAim(gunners);
  const body = G.look && disc(G.look),
    pick = selected(),
    turned = turning();
  if (body) brackets(body.x, body.y, body.r + 7);
  if (pick && !cam.at.fix && !onScreen(see(spotOf(pick)))) pointTo(spotOf(pick));
  if (cam.at.fix) drawFollowed();
  if (turned?.about && turned.held) drawBall(turned.about, turned.held);
  labels(tags);
  if (LAY.horizon && ballShows()) drawHorizon();
};

// choosing an enemy to fire on: a line from the guns to the pointer
const drawAim = (guns: number[]) => {
  const from = groups.find((q) => q.ids.includes(guns[0]));
  if (!from || !hover) return;
  const foe = under(...hover, 14, isFoe);
  ink(C.orders, 1, 1.6, [5, 5]);
  g.beginPath();
  g.moveTo(from.x, from.y);
  g.lineTo(...(foe ? ([foe.x, foe.y] as const) : hover));
  g.stroke();
  if (foe) brackets(foe.x, foe.y, foe.r + 7, C.orders);
};

// The ball a drag rolls: its axis, a faint net over the side that faces you, and the point you hold with the lines through it.
// The net keeps its place in space, so it turns with everything else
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
    level = (h: number) => pieces(ring(add(c, n, h), u, v, Math.sqrt(Math.max(0, r * r - h * h)), 96), near),
    upright = (a: number) => pieces(ring(c, add(mul(u, Math.cos(a)), v, Math.sin(a)), n, r, 96), near),
    hand = see(add(c, held, r));
  ink(C.names, 0.3, 1);
  g.beginPath();
  for (let i = 1; i < 6; i++) upright((i * TAU) / 12);
  for (let i = -2; i < 3; i++) level(r * Math.sin((i * TAU) / 12));
  g.stroke();
  ink(C.names, 1, 1.8);
  g.beginPath();
  upright(0);
  level(up * r);
  for (const k of [-1, 1]) line([add(c, n, k * r), add(c, n, k * r * 1.15)]);
  g.stroke();
  if (hand) spot(hand[0], hand[1], 5, C.names);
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
// they are only marked off while you turn the view or aim an order
const drawAxes = (far: number, mid: Vec, marked: boolean) => {
  for (const [from, to, a] of [
    [0, 20, 1],
    [20, 38, 0.6],
    [38, 56, 0.3],
  ]) {
    ink(C.axes, far * a * (marked ? 1 : 0.5), 1.3);
    g.beginPath();
    for (const [d, e] of ACROSS)
      for (const w of [-1, 1]) {
        line(Array.from({ length: to - from + 1 }, (_, i) => add(mid, d, w * (from + i))));
        for (let i = from + 1; marked && i <= to; i++) {
          const l = i % 5 ? 0.22 : 0.6;
          const c = add(mid, d, w * i);
          line([add(c, e, -l), add(c, e, l)]);
        }
      }
    g.stroke();
  }
};

// tie the chosen thing back to the axes, so its place in depth is plain
const drawTies = (far: number, t: number) => {
  const order = ordering(),
    p = order ? place(order.to, t) : G.look && BODY[G.look] ? where(G.look, t) : chosen().length ? centre(chosen(), t) : null;
  if (!p) return;
  const foot: Vec = [p[0], p[1], 0];
  ink(C.guides, far * 0.9, 1.2, [2, 4]);
  g.beginPath();
  line([p, foot, [p[0], 0, 0]]);
  line([foot, [0, p[1], 0]]);
  line([p, [0, 0, p[2]]]);
  g.stroke();
};

const drawSystems = (here: Here, far: number, t: number) => {
  if (here.s && LAY.mesh) mesh(here.s, t, ramp(MESH.d, 5.5, cam.d) * ramp(MESH.a, 1.9, len(sub(eye, here.s.at))));
  const list = STARS.map((s) => ({ s, q: see(s.at) })).filter((o) => o.q || o.s === here.s);
  for (const { s, q } of list.sort((a, b) => (b.q?.[3] ?? -1) - (a.q?.[3] ?? -1))) drawSystem(s, q, here, far, t);
};

const drawSystem = (s: Star, q: Seen | null, here: Here, far: number, t: number) => {
  const mine = s === here.s,
    wide = SYSTEM * (q ? q[2] : F / cam.d); // the system's size on screen
  if (!mine && q && (q[0] < -wide - 60 || q[0] > W + wide + 60 || q[1] < -wide - 60 || q[1] > H + wide + 60)) return;
  const a = ramp(16, 80, wide) * (here.s && !mine ? ramp(5, 9, cam.d) : 1),
    worlds = PLANETS.filter((p) => p.star === s.star);
  if (a > 0) {
    if (LAY.orbits) {
      ink(C.orbits, a * (0.95 - ramp(0.5, 0.12, cam.d) * 0.5), 1.4);
      g.beginPath();
      for (const p of worlds) line(ring(s.at, s.u, s.v, p.R, cam.d < 0.6 ? 360 : 96));
      g.stroke();
    }
    // far worlds, then the star, then near worlds
    const seen = worlds
      .flatMap((p): World[] => {
        const c = where(p.id, t),
          z = see(c);
        return z ? [{ p, c, z }] : [];
      })
      .sort((x, y) => y.z[3] - x.z[3]);
    for (const o of seen) if (!q || o.z[3] >= q[3]) drawPlanet(o, a, wide, here, t);
    if (q) drawStar(s, q, far);
    for (const o of seen) if (q && o.z[3] < q[3]) drawPlanet(o, a, wide, here, t);
  } else if (q) drawStar(s, q, far);
  if (!q) return;
  const own = worlds.map((p) => G.own[p.id]),
    who = own.every((o) => o === own[0]) ? own[0] : 'mixed';
  const n = told.indexOf(s.star),
    ringed = far * ramp(EDGE, 80, cam.d);
  const aimed = ordering()?.pitch?.star === s.star;
  if (ringed) drawHold(s, q, ringed);
  // the stars a commander is talking about carry the number of the plan
  tag(q[0], q[1], Math.max(ringed ? 14 : 7, s.r * q[2]), n < 0 || aimed ? s.name : `${n + 1} ${s.name}`, n < 0 || aimed ? 4 : 9, {
    // out in the sector a star is only its letter, until it matters
    short: ringed && n < 0 && G.look !== s.id ? s.letter : undefined,
    id: s.id,
    a: ringed ? clamp(nearness(q[3]), 0.5, 1) : 1,
    holder: ringed ? undefined : who,
    col: n < 0 ? undefined : C.ui,
    of: bodies.find((o) => o.b === s.id),
  });
};

const drawStar = (s: Star, q: Seen, far: number) => {
  const px = s.r * q[2];
  if (px > 5) globe(s.at, s.r, s, C.stars);
  else {
    const grown = (2.6 + ramp(0, 5, px) * 2.4) * (1 + far * (clamp(cam.d / q[3], 0.7, 1.5) - 1));
    spot(q[0], q[1], grown * (1 - veil(q[3]) / 2), C.stars, false, shade(q[3]));
  }
  bodies.push({ b: s.id, x: q[0], y: q[1], z: q[3], r: Math.max(6, px) });
};

const drawPlanet = ({ p, c, z }: World, a: number, wide: number, here: Here, t: number) => {
  const r = p.r * z[2],
    moon = ramp(60, 260, 0.06 * z[2]);
  if (r < 200 && (z[0] < -200 || z[0] > W + 200 || z[1] < -200 || z[1] > H + 200)) return;
  if (r > 4) {
    globe(c, p.r, p.axis, C.planets);
    if (p.ring && r > 12) {
      ink(C.planets, 0.9, 1.3);
      g.beginPath();
      for (const k of [1.55, 1.75, 1.95]) pieces(ring(c, p.axis.u, p.axis.v, p.r * k, 90), clearOf(z, r));
      g.stroke();
    }
  } else {
    g.globalAlpha = a * shade(z[3]);
    g.fillStyle = C.planets;
    g.beginPath();
    g.arc(z[0], z[1], 1.8 + ramp(0, 4, r) * 2.2, 0, TAU);
    g.fill();
  }
  if (p.moon && moon > 0) {
    const w = p.ma + (TAU * t) / 170;
    if (LAY.orbits) {
      ink(C.orbits, moon * 0.5, 1);
      g.beginPath();
      line(ring(c, p.way.u, p.way.v, p.moon));
      g.stroke();
    }
    globe(add(add(c, p.way.u, Math.cos(w) * p.moon), p.way.v, Math.sin(w) * p.moon), 0.0016, p.way, C.planets);
  }
  if (wide < APART) return; // too small to tell from its neighbours, so a click here means the star
  const of = { b: p.id, x: z[0], y: z[1], z: z[3], r: Math.max(6, r) };
  bodies.push(of);
  tag(z[0], z[1], Math.max(7, r), p.short, here.p === p ? 5 : 3, { holder: G.own[p.id], of, a: ramp(APART, 300, wide) });
};

const drawBattles = (t: number) => {
  for (const id in G.fights) {
    const q = see(where(id, t));
    if (!q || veil(q[3]) === 1) continue;
    const r = Math.max(17, BODY[id].r * q[2] * 1.3);
    ink(C.names, 1 - veil(q[3]), 2);
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * TAU,
        x = Math.cos(a),
        y = Math.sin(a);
      g.moveTo(q[0] + x * r, q[1] + y * r);
      g.lineTo(q[0] + x * (r + 8), q[1] + y * (r + 8));
    }
    g.stroke();
  }
};

const drawFire = (live: Live[], t: number) => {
  for (const side of ['us', 'them'] as const) {
    ink(C[side], 0.9, 1.2);
    g.beginPath();
    for (const { s, q } of live)
      if (s.side === side && s.tg >= 0 && s.loc.b && G.fights[s.loc.b] && (Math.floor(t * 9) + s.id * 7) % 4 === 0) {
        const e = see(posOf(G.ships[s.tg], t));
        if (e) {
          g.moveTo(q[0], q[1]);
          g.lineTo(e[0], e[1]);
        }
      }
    g.stroke();
  }
};
