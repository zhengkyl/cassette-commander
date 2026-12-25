// ---------- TEMPORARY: ways to show where a star is in space, to choose between. As it was, on stalks over a floor, or with the
// whole sector pressed nearly flat
import { type Vec, X, Y } from '../maths.ts';
import { $ } from '../page.ts';
import { C } from '../settings.ts';
import { FAR, see } from './camera.ts';
import { ink, line, ring } from './draw.ts';
import { goTo, tilted } from './flight.ts';
import { g, redraw } from './stage.ts';
import { STARS } from '../war/galaxy.ts';
import { flatten } from '../war/groups.ts';

const WAYS = ['plain', 'stalks', 'flat'] as const;
export let way: (typeof WAYS)[number] = 'flat';
export const setWay = (to: typeof way) => {
  way = to;
  flatten(to === 'flat');
  goTo({ b: 'g0', p: [0, 0, 0] }, FAR, false, tilted(to === 'flat' ? 0.95 : 0.42));
  redraw();
};
$('places').onclick = () => setWay(WAYS[(WAYS.indexOf(way) + 1) % WAYS.length]);

const MIDDLE: Vec = [0, 0, 0];
export const drawPlaces = (a: number) => {
  if (way === 'plain') return;
  ink(C.axes, a * 0.35, 1);
  g.beginPath();
  for (const r of [8, 16, 24]) line(ring(MIDDLE, X, Y, r, 96));
  g.stroke();
  if (way === 'flat') return;
  // above the floor the stalk is solid, and below it dotted
  for (const { at } of STARS) {
    const foot: Vec = [at[0], at[1], 0],
      q = see(foot);
    ink(C.guides, a * 0.5, 1, at[2] < 0 ? [2, 4] : []);
    g.beginPath();
    line([at, foot]);
    g.stroke();
    if (!q) continue;
    ink(C.guides, a * 0.7, 1.2);
    g.beginPath();
    line(ring(foot, X, Y, 0.45, 24));
    g.stroke();
  }
};
