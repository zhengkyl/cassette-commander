// ---------- pointer. A click selects and never moves the view, a double-click goes there. Drag turns, the wheel
// zooms, right-drag moves, a right-click deselects. With fleets of yours selected, a click on anything else is where they go, and a
// double-click goes and looks at it too
import { clamp } from '../maths.ts';
import { dot } from '../maths.ts';
import { drag, HOLD, type Pinch, setDrag, setHover } from './drag.ts';
import { hud } from './hud.ts';
import { aimAt, making, raise } from './orders.ts';
import { act } from './preview.ts';
import { look, pick } from './selection.ts';
import { overPlace, targetAt } from './target.ts';
import { cam, along, facing, home, origin, pan, push, roll, scale, turn, U, zoom } from '../view/camera.ts';
import { visit } from '../view/flight.ts';
import { under } from '../view/marks.ts';
import { cv, redraw } from '../view/stage.ts';
import { type Aim, type Goal } from '../war/routes.ts';
import { chosen, fleetBy } from '../war/war.ts';

const TWICE = 380; // how long a double-click takes at most, in ms
let last: { t: number; x: number; y: number; on: string | null } | null = null; // the last click, and what it was on
const fingers = new Map<number, [number, number]>();

const pinch = () => {
  const [a, b] = [...fingers.values()];
  return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), a: Math.atan2(b[1] - a[1], b[0] - a[0]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 };
};

// two fingers zoom at once. Moving or twisting them counts only past a threshold, so a plain pinch never pans or rolls
const pinched = (drag: Pinch) => {
  const p = pinch(),
    from = drag.from,
    twist = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  drag.moves ||= Math.hypot(p.x - from.x, p.y - from.y) > 24 || !along();
  drag.twists ||= Math.abs(twist(p.a - from.a)) > 0.35;
  if (drag.moves) pan(p.x - drag.p.x, p.y - drag.p.y);
  zoom(drag.p.d / p.d, p.x, p.y);
  if (drag.twists) roll(twist(p.a - drag.p.a));
  drag.p = p;
};
cv.addEventListener('pointerdown', (e) => {
  const [x, y] = [e.clientX, e.clientY];
  cv.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, [x, y]);
  if (fingers.size === 2) {
    const p = pinch();
    setDrag({ kind: 'pinch', from: p, p });
    return;
  }
  const from = (!e.button && overPlace(x, y)) || undefined,
    kind = from ? 'lift' : e.button === 2 || e.shiftKey ? 'pan' : 'turn',
    about = kind === 'turn' ? origin() : undefined;
  setDrag({ kind, x, y, x0: x, y0: y, button: e.button, t: performance.now(), moved: false, about, held: about && facing(about), from });
  if (about) setTimeout(redraw, HOLD + 10); // the ball comes up
  redraw();
});
cv.addEventListener('pointermove', (e) => {
  const x = e.clientX,
    y = e.clientY;
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [x, y]);
  if (!drag) {
    setHover(e.pointerType === 'mouse' ? [x, y] : null);
    redraw();
    cv.style.cursor = overPlace(x, y) ? 'ns-resize' : under(x, y, 14) ? 'pointer' : 'grab';
    return;
  }
  if (drag.kind === 'pinch') {
    if (fingers.size === 2) pinched(drag);
    return;
  }
  if (!drag.moved && Math.hypot(x - drag.x0, y - drag.y0) < 5) return;
  const dx = x - drag.x,
    dy = y - drag.y;
  Object.assign(drag, { moved: true, x, y });
  if (drag.kind === 'pan') pan(dx, dy);
  else if (drag.kind === 'turn') turn(dx, dy, drag.about);
  else if (drag.from) raise(drag.from, (drag.y0 - y) / scale() / Math.max(0.25, Math.abs(dot(U, home().s?.n ?? cam.n))));
});
cv.addEventListener('pointerleave', () => {
  setHover(null);
  redraw();
});

// up close an order goes at once. From further out it is a sentence that you finish first
const order = (aim: Aim) => {
  if (aim.z) act(aim);
  else aimAt(aim);
  hud();
  redraw();
};
const idOf = (to: Goal) => (to.kind === 'star' ? 's' + to.star : to.kind === 'fleet' ? 'f' + to.id : 'id' in to ? to.id : null);
// gives what the click was on, so that a second one goes there
const click = (x: number, y: number, more: boolean) => {
  const h = under(x, y, 20),
    mine = h?.f?.side === 'us' && h.f;
  // once there is a target, a click on the map changes nothing
  if (making()) return h && h.b;
  if (mine) {
    pick(mine, more);
    return h.b;
  }
  const aim = targetAt(x, y);
  if (aim) order(aim);
  else if (h || !more) look(h && !chosen().length ? h.b : null);
  return (aim && idOf(aim.to)) ?? (h && h.b);
};
// the first click selected something or gave an order, and that stays
const goTwice = (id: string) => {
  const f = fleetBy(id);
  // the first one let go of a fleet of yours if it was selected already
  if (f?.side === 'us' && !making() && !chosen().includes(f)) pick(f);
  visit(id);
};
const lift = (e: PointerEvent) => {
  const d = drag,
    now = performance.now();
  fingers.delete(e.pointerId);
  setDrag(null);
  redraw();
  if (!d || d.kind === 'pinch' || d.moved || d.kind === 'lift' || e.type === 'pointercancel') return;
  if (d.button) return d.button === 2 ? look(null) : undefined;
  const twice = !!last && now - last.t < TWICE && Math.hypot(d.x0 - last.x, d.y0 - last.y) < 14;
  if (!twice) last = { t: now, x: d.x0, y: d.y0, on: click(d.x0, d.y0, e.shiftKey) };
  else {
    if (last?.on) goTwice(last.on);
    last = null;
  }
};
cv.addEventListener('pointerup', lift);
cv.addEventListener('pointercancel', lift);
cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('mousedown', (e) => e.button === 1 && e.preventDefault()); // no scrolling with the middle button
cv.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    push(clamp(e.deltaY * (e.deltaMode === 1 ? 30 : 1), -240, 240) * (e.ctrlKey ? 0.009 : 0.0024), e.clientX, e.clientY);
  },
  { passive: false },
);
