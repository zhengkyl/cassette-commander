// ---------- the names of the figures the stars of a sector make
import { add, type Vec } from '../maths.ts';
import { C } from '../settings.ts';
import { TEXT } from '../text.ts';
import { see } from './camera.ts';
import { tag } from './marks.ts';
import { STARS } from '../war/galaxy.ts';
import { labels, shape } from '../war/groups.ts';
import { LETTERS, SHAPES } from '../war/shapes.ts';

// stars that go by their own names do not need them
export const drawFigures = (a: number) => {
  if (!LETTERS[labels]) return;
  SHAPES[shape].figures.forEach((l, i) => {
    if (l.length < 2) return; // a home has its ring
    const q = see(l.reduce<Vec>((p, s) => add(p, STARS[s].at, 1 / l.length), [0, 0, 0]));
    if (q) tag(q[0], q[1], 0, TEXT.shapes[shape][i], 3, { col: C.names, a: a * 0.65, mid: true });
  });
};
