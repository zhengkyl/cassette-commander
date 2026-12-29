// ---------- the marks of fleets, wherever they are too small to see their ships
import { C } from '../settings.ts';
import { fill, TEXT } from '../text.ts';
import { hover } from '../ui/drag.ts';
import { making } from '../ui/orders.ts';
import { brackets, circle, long, pen, stamp } from './draw.ts';
import { bodies, tag, take } from './marks.ts';
import { g } from './stage.ts';
import { TAU } from '../maths.ts';
import { STARS } from '../war/galaxy.ts';
import { type Fleet } from '../war/space.ts';
import { chosen, living } from '../war/war.ts';

export const nameTag = (f: Fleet, x: number, y: number, r: number, pri: number, a = 1) =>
  tag(x, y, r, fill(TEXT.fleets.count, { fleet: f.name, ships: f.ships.length - 1 }), pri, { key: 'f' + f.id, col: C[f.side], a });

// `a` is the way it points
export const drawFleet = (f: Fleet, x: number, y: number, a: number, light: number) => {
  const on = chosen().includes(f);
  pen(C[f.side], light, 1.4);
  stamp('fleet', x, y, 5.2, { a, full: f.side === 'us', clear: true });
  if (on) {
    pen(C.orders, light, 1.4);
    brackets(x, y, 12);
  }
  bodies.push({ b: 'f' + f.id, f, x, y, r: 5 });
  take(x, y, 8);
  if ((on && !making()) || (hover && Math.hypot(x - hover[0], y - hover[1]) < 10)) nameTag(f, x, y, on ? 13 : 9, on ? 8 : 9);
};

// the ones at one place stand in a row, yours above theirs
export const rowOf = (fleets: Fleet[], x: number, y: number, light: (f: Fleet) => number) => {
  let row = y;
  for (const side of ['us', 'them']) {
    const l = fleets.filter((f) => f.side === side);
    l.forEach((f, i) => drawFleet(f, x + (i - (l.length - 1) / 2) * 16, row, -TAU / 4, light(f)));
    if (l.length) row += 18;
  }
};

// the way through the sector of each fleet that goes to another system
export const drawRoutes = (a: number) => {
  for (const f of living()) {
    if (!f.trip) continue;
    const on = chosen().includes(f),
      stops = [f.in.of.star, ...f.trip.stars].map((i) => STARS[i].at);
    pen(on ? C.orders : C[f.side], a * (on ? 1 : 0.7), 1.3);
    g.beginPath();
    for (let i = 1; i < stops.length; i++) long(stops[i - 1], stops[i]);
    g.stroke();
  }
};

// a ring shared out by who is stronger
export const shares = (x: number, y: number, r: number, us: number, them: number, a: number) => {
  const wide = r * (1 + 0.12 * Math.sin(performance.now() / 160)),
    part = us / (us + them || 1);
  for (const [col, w, share] of [
    [C.them, 1.6, 1],
    [C.bg, 2.6, part],
    [C.us, 1.6, part],
  ] as const) {
    pen(col, a, w);
    circle(x, y, wide, share);
  }
};
