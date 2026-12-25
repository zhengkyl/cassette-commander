// ---------- the figures the stars of a sector make: their names, and for now a button to try other shapes
import { add, type Vec } from '../maths.ts';
import { $ } from '../page.ts';
import { C } from '../settings.ts';
import { TEXT } from '../text.ts';
import { see } from './camera.ts';
import { tag } from './marks.ts';
import { redraw } from './stage.ts';
import { STARS } from '../war/galaxy.ts';
import { arrange, shape } from '../war/groups.ts';
import { SHAPES } from '../war/shapes.ts';

export const drawFigures = (a: number) =>
  SHAPES[shape].figures.forEach((l, i) => {
    if (l.length < 2) return; // a home has its ring
    const q = see(l.reduce<Vec>((p, s) => add(p, STARS[s].at, 1 / l.length), [0, 0, 0]));
    if (q) tag(q[0], q[1], 0, TEXT.shapes[shape][i], 3, { col: C.names, a: a * 0.65, mid: true });
  });

// TEMPORARY
const NAMES = Object.keys(SHAPES) as (typeof shape)[];
export const reshape = (to: typeof shape) => {
  arrange(to);
  redraw();
};
$('shapes').onclick = () => reshape(NAMES[(NAMES.indexOf(shape) + 1) % NAMES.length]);
