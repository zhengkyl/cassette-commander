// ---------- names. One keeps its side of what it is about. If something more important gets in the way it fades out where it is, and only
// comes back, perhaps on another side, once it has been out of sight
import { TAU } from '../maths.ts';
import { still } from '../page.ts';
import { C, LAY } from '../settings.ts';
import { hover } from '../ui/drag.ts';
import { cam } from './camera.ts';
import { type Box, suns, type Tag, taken } from './marks.ts';
import { g, H, redraw, W } from './stage.ts';

interface Memory {
  side: number;
  a: number;
  clear?: boolean;
}

const memo = new Map<string, Memory>(),
  widths = new Map<string, number>();
let last = 0;

const keyOf = (l: Tag) => l.key ?? l.text;
// how much of a name is showing now
const showing = (l: Tag) => memo.get(keyOf(l))?.a ?? 0;
export const remeasure = () => {
  widths.clear();
  redraw();
};
const measure = (text: string) => {
  let w = widths.get(text);
  if (!w) widths.set(text, (w = g.measureText(text).width));
  return w;
};

export const labels = (all: Tag[]) => {
  let tags = all;
  if (!LAY.names) tags = tags.filter((l) => l.pri >= 9);
  if (cam.d < 5) tags = tags.filter((l) => l.z === undefined || l.z < cam.d * 1.9 || l.pri >= 9);
  for (const l of tags) if (l.short && !(hover && Math.hypot(l.x - hover[0], l.y - hover[1]) < l.r + 14)) [l.key, l.text] = [l.text, l.short];
  g.textBaseline = 'middle';
  g.setLineDash([]);
  g.font = "700 16px Lekton,'Lucida Console',monospace";
  if (widths.size > 900) widths.clear();
  const now = performance.now(),
    dt = Math.min(0.1, (last ? now - last : 16) / 1000),
    used: Box[] = [],
    seen = new Set<string>();
  last = now;
  const rank = (l: Tag) => l.pri * 10 + (showing(l) > 0.5 ? 5 : 0),
    hits = (b: Box, list: Box[], m: number) => list.some((u) => b[0] < u[2] + m && b[2] > u[0] - m && b[1] < u[3] + m && b[3] > u[1] - m);
  for (const l of tags.sort((a, b) => rank(b) - rank(a) || (keyOf(a) < keyOf(b) ? -1 : 1))) {
    if (l.x < -40 || l.y < -20 || l.x > W + 40 || l.y > H + 20) continue;
    const side = l.holder ? 11 : 0,
      w = measure(l.text) + side,
      pad = l.button ? 6 : 0,
      room = 5 + pad * 2;
    const box = (i: number): Box => {
      const [x, y] = [
        [l.x + l.r + 6 + pad, l.y],
        [l.x - l.r - 6 - pad - w, l.y],
        [l.x - w / 2, l.y + l.r + 12 + pad],
        [l.x - w / 2, l.y - l.r - 12 - pad],
      ][i];
      return [x, y - 8, x + w, y + 8];
    };
    const key = keyOf(l);
    let m = memo.get(key);
    if (!m) memo.set(key, (m = { side: 0, a: 0 }));
    seen.add(key);
    const inside = (b: Box) => b[0] > 2 && b[2] < W - 2;
    if (m.a < 0.04 || (l.hops && (hits(box(m.side), used, room) || hits(box(m.side), taken, 1)))) {
      const i = [m.side, 0, 1, 2, 3].find((i) => inside(box(i)) && !hits(box(i), used, room) && !hits(box(i), taken, 1));
      if (i !== undefined) m.side = i;
      m.clear = i !== undefined;
    }
    const b = box(m.side),
      clear = (m.a < 0.04 ? m.clear : !hits(b, used, -3)) || l.pri >= 9,
      goal = clear ? l.a : 0;
    m.a += (goal - m.a) * (still.matches || l.hops ? 1 : Math.min(1, dt * (goal > m.a ? 5 : 9)));
    if (Math.abs(goal - m.a) > 0.01) redraw();
    else m.a = goal;
    if (clear) used.push(b);
    if (m.a < 0.02) continue;
    g.globalAlpha = m.a;
    const [x] = b,
      y = (b[1] + b[3]) / 2,
      col = l.col ?? C.names;
    if (l.button) {
      l.box = [b[0] - 6, y - 11, b[2] + 6, y + 11];
      g.fillStyle = l.on ? col : C.bg;
      g.strokeStyle = col;
      g.lineWidth = 1.3;
      g.fillRect(l.box[0], l.box[1], w + 12, 22);
      g.strokeRect(l.box[0], l.box[1], w + 12, 22);
    }
    // worlds and stars: white names, with a small square in the holder's color
    if (l.holder) {
      g.fillStyle = l.holder === 'mixed' ? '#8a8a8a' : C[l.holder];
      g.fillRect(x, y - 4, 7, 7);
    }
    g.fillStyle = l.on ? C.bg : col;
    g.fillText(l.text, x + side, y + 1);
    // the part of it over a star is dark
    if (!l.button)
      for (const s of suns) {
        if (b[0] > s.x + s.r || b[2] < s.x - s.r || b[1] > s.y + s.r || b[3] < s.y - s.r) continue;
        g.save();
        g.beginPath();
        g.arc(s.x, s.y, s.r, 0, TAU);
        g.clip();
        g.fillStyle = C.bg;
        g.fillText(l.text, x + side, y + 1);
        g.restore();
      }
  }
  for (const k of memo.keys()) if (!seen.has(k)) memo.delete(k);
  g.globalAlpha = 1;
};
