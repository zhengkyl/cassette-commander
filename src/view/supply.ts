// ---------- supply on the map: a line between stars that supply each other, and a ring around each side's home
import { TAU } from '../maths.ts';
import { C } from '../settings.ts';
import { ordering } from '../ui/drag.ts';
import { see } from './camera.ts';
import { ink, line } from './draw.ts';
import { g } from './stage.ts';
import { type Side, STARS } from '../war/galaxy.ts';
import { HOME, LINKED, type Lines, linesOf } from '../war/supply.ts';

// while a plan is being thought about, the enemy's lines show as they would be without the star it is for
export let lines: Record<Side, Lines> = { us: new Set(), them: new Set() };
export const survey = () => {
  lines = { us: linesOf('us'), them: linesOf('them', { lost: ordering()?.pitch?.star ?? undefined }) };
};

export const drawSupply = (a: number) => {
  for (const side of ['us', 'them'] as const) {
    // hollow, so that they are not taken for courses
    g.beginPath();
    for (const [i, j] of LINKED) if (lines[side].has(i) && lines[side].has(j)) line([STARS[i].at, STARS[j].at]);
    ink(C[side], a, 4.5);
    g.stroke();
    ink(C.bg, a, 2.2);
    g.stroke();
    const q = see(STARS[HOME[side]].at);
    if (!q) continue;
    ink(C[side], a, 1.6);
    g.beginPath();
    g.arc(q[0], q[1], 10, 0, TAU);
    g.stroke();
  }
};
