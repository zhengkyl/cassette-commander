// ---------- the links between stars, and how each star is held
import { clamp, TAU } from '../maths.ts';
import { C } from '../settings.ts';
import { ordering } from '../ui/drag.ts';
import { cam, see, type Seen } from './camera.ts';
import { ink, line } from './draw.ts';
import { g } from './stage.ts';
import { G } from '../war/fleets.ts';
import { type Side, type Star, STARS } from '../war/galaxy.ts';
import { HOLDS_OUT, holder, HOME, LINKED, type Lines, linesOf, TAKES, WORLDS } from '../war/groups.ts';

// while a plan is being thought about, the enemy's group shows as it would be without the star it is for
export let lines: Record<Side, Lines> = { us: new Set(), them: new Set() };
export const survey = () => {
  lines = { us: linesOf('us'), them: linesOf('them', { lost: ordering()?.pitch?.star ?? undefined }) };
};

// how much nearer than the middle something is. Nearer rings are bigger, and nearer links thicker and brighter
export const nearness = (z: number) => clamp((cam.d / z) ** 1.5, 0.5, 1.7);

// Every link shows, faintly, and fainter further away. Inside a side's group it is a hollow line in its color, so that it is not taken for a course, and
// between stars that were cut off, a broken one
export const drawLinks = (a: number) => {
  for (const [i, j] of LINKED) {
    const p = see(STARS[i].at),
      q = see(STARS[j].at),
      side = holder(i),
      ours = side && holder(j) === side,
      whole = ours && lines[side].has(i) && lines[side].has(j),
      k = nearness(((p?.[3] ?? cam.d) + (q?.[3] ?? cam.d)) / 2);
    if (!p && !q) continue;
    const stroke = (col: string, alpha: number, w: number, dash?: number[]) => {
      ink(col, a * alpha * Math.min(1, k), w * k, dash);
      g.beginPath();
      line([STARS[i].at, STARS[j].at]);
      g.stroke();
    };
    if (whole) {
      stroke(C[side], 1, 4.5);
      stroke(C.bg, 1, 2.2);
    } else if (ours) stroke(C[side], 0.9, 1.6, [3, 6]);
    else stroke(C.names, 0.6, 1);
  }
};

const RING = 11,
  GAP = 0.22;
// Around each star, a stroke for each of its worlds in the color of whoever holds it. One being taken fills up. A second ring marks
// a home, and around a star that is cut off it runs down until the star is lost
export const drawHold = ({ star }: Star, [x, y, , z]: Seen, a: number) => {
  const k = nearness(z),
    worlds = WORLDS[star],
    each = TAU / worlds.length,
    arc = (r: number, from: number, to: number, col: string, alpha: number, w: number) => {
      ink(col, a * alpha, w * k);
      g.beginPath();
      g.arc(x, y, r * k, from - TAU / 4, to - TAU / 4);
      g.stroke();
    };
  worlds.forEach((p, k) => {
    const own = G.own[p.id],
      taking = G.hold[p.id],
      from = k * each + GAP / 2,
      size = each - GAP;
    arc(RING, from, from + size, own ? C[own] : C.names, own ? 1 : 0.35, own ? 2.6 : 1.4);
    if (taking) arc(RING, from, from + size * Math.min(1, taking.h / TAKES(taking.side, star)), C[taking.side], 1, 2.6);
  });
  const side = holder(star),
    cut = G.cut[star];
  if (cut) arc(RING + 5, 0, TAU * (1 - (G.t - cut.t0) / HOLDS_OUT), C[cut.side], 1, 1.6);
  else if (side && star === HOME[side]) arc(RING + 5, 0, TAU, C[side], 1, 1.6);
};
