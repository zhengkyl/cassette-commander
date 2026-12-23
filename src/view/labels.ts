// ---------- labels
import { still } from '../page.ts';
import { C, LAY } from '../settings.ts';
import { hover, ordering } from '../ui/drag.ts';
import { cam, EDGE } from './camera.ts';
import { DEEP, groups, REACH, type Tag, under } from './marks.ts';
import { g, H, redraw, W } from './stage.ts';
import { BODY, STARS } from '../war/galaxy.ts';

interface Memory {
  side: number;
  a: number;
  clear?: boolean;
}

const memo = new Map<string, Memory>(),
  widths = new Map<string, number>();
let last = 0;

// how much of a name is showing now
const showing = (l: Tag) => memo.get(l.text)?.a ?? 0;
export const remeasure = () => {
  widths.clear();
  redraw();
};

// the viewing distance. Out in the cluster only the nearest few are within it, and inside a system whatever is near where you
// look. Names show within it, and clicks and zooming go by it too
const sight = (tags: Tag[]) => {
  if (cam.d > EDGE) return; // sectors decide for themselves
  const out = cam.d > 5,
    on = tags.flatMap((l) => (l.of && l.x > 0 && l.y > 0 && l.x < W && l.y < H ? [l.of.z] : [])).sort((a, b) => a - b),
    cap = W < 700 ? 5 : 7,
    // out in the sector only fleets are named, and stars once you come closer
    lim = cam.d > 40 ? 0 : !out ? cam.d * DEEP : on.length > cap ? (on[cap - 1] + on[cap]) / 2 : 1e9;
  for (const { of, text } of tags) {
    if (!of || ('ids' in of && of.on)) continue;
    const slack = (memo.get(text)?.a ?? 0) > 0.5 ? 0.97 : 1.01; // so that nothing flickers at the edge
    if (of.z * slack >= lim) of.sight = out ? 'far' : 'backdrop';
  }
};

type Box = [left: number, top: number, right: number, bottom: number];
export const labels = (all: Tag[]) => {
  sight(all);
  // what the pointer is on is named, so you can see what a click would pick
  const on = hover && !ordering() && under(...hover, REACH);
  let tags = all.filter((l) => l.order || l.pri >= 9 || (on ? l.of === on : false) || (LAY.names && !l.of?.sight));
  const to = ordering()?.to,
    aimed = to?.hit && to.b ? BODY[to.b] : null,
    skip = aimed ? [aimed.name, 'short' in aimed ? aimed.short : '', STARS[aimed.star].name] : [];
  tags = tags.filter((l) => l.order || l.pri > 5 || !skip.includes(l.text));
  for (const l of tags) if (on && l.of === on) l.pri = Math.max(l.pri, 8.5);
  g.textBaseline = 'middle';
  g.setLineDash([]);
  g.font = "700 16px Lekton,'Lucida Console',monospace";
  // a label keeps its side of the dot. If something more important gets in the way it fades out where it is,
  // and only comes back, perhaps on another side, once it has been out of sight
  const now = performance.now(),
    dt = Math.min(0.1, (last ? now - last : 16) / 1000),
    used: Box[] = [],
    dots = groups.map((q): Box => [q.x - q.r, q.y - q.r, q.x + q.r, q.y + q.r]),
    seen = new Set<string>();
  last = now;
  const rank = (l: Tag) => l.pri * 10 + (showing(l) > 0.5 ? 5 : 0),
    hits = (b: Box, list: Box[], m: number) => list.some((u) => b[0] < u[2] + m && b[2] > u[0] - m && b[1] < u[3] + m && b[3] > u[1] - m);
  for (const l of tags.sort((a, b) => rank(b) - rank(a) || (a.text < b.text ? -1 : 1))) {
    if (l.x < -40 || l.y < -20 || l.x > W + 40 || l.y > H + 20) continue;
    let w = widths.get(l.text);
    if (!w) widths.set(l.text, (w = g.measureText(l.text).width));
    const side = l.holder ? 11 : 0,
      tw = w + side;
    const box = (i: number): Box => {
      const [x, y] = [
        [l.x + l.r + 6, l.y],
        [l.x - l.r - 6 - tw, l.y],
        [l.x - tw / 2, l.y + l.r + 12],
        [l.x - tw / 2, l.y - l.r - 12],
      ][i];
      return [x, y - 8, x + tw, y + 8];
    };
    if (l.order) {
      const b = box(0)[2] > W - 8 ? box(1) : box(0);
      g.globalAlpha = 1;
      g.fillStyle = C.orders;
      g.fillText(l.text, b[0], l.y + 1);
      used.push(b);
      continue;
    }
    let m = memo.get(l.text);
    if (!m) memo.set(l.text, (m = { side: 0, a: 0 }));
    seen.add(l.text);
    const inside = (b: Box) => b[0] > 2 && b[2] < W - 2;
    if (m.a < 0.04) {
      const i = [m.side, 0, 1, 2, 3].find((i) => {
        const b = box(i);
        return inside(b) && !hits(b, used, 5) && !hits(b, dots, 1);
      });
      if (i !== undefined) m.side = i;
      m.clear = i !== undefined;
    }
    const b = box(m.side),
      clear = (m.a < 0.04 ? m.clear : !hits(b, used, -3)) || l.pri >= 9,
      goal = clear ? l.a : 0;
    m.a += (goal - m.a) * (still.matches ? 1 : Math.min(1, dt * (goal > m.a ? 5 : 9)));
    if (Math.abs(goal - m.a) > 0.01) redraw();
    else m.a = goal;
    if (clear) used.push(b);
    if (m.a < 0.02) continue;
    g.globalAlpha = m.a;
    const [x] = b,
      y = (b[1] + b[3]) / 2;
    if (l.col) {
      g.fillStyle = l.col;
      g.fillText(l.text, x, y + 1);
      continue;
    }
    // worlds and stars: white names, with a small square in the holder's color
    if (l.holder) {
      g.fillStyle = l.holder === 'mixed' ? '#8a8a8a' : C[l.holder];
      g.fillRect(x, y - 4, 7, 7);
    }
    g.fillStyle = C.names;
    g.fillText(l.text, x + side, y + 1);
  }
  for (const k of memo.keys()) if (!seen.has(k)) memo.delete(k);
  g.globalAlpha = 1;
};
