// ---------- pointer. A click selects and never moves the view, a double-click goes there and follows. Drag turns, the wheel
// zooms, right-drag moves, a right-click deselects. Dragging your own ships gives an order; the middle button turns even there
import { add, clamp, dot, sub, unit, type Vec, Z } from '../maths.ts';
import { closeRing, heldRing, openRing, releaseRing, ringMode } from './actions.ts';
import { drag, gunners, type Pinch, type Press, setDrag, setGunners, setHover, type Target } from './drag.ts';
import { panel } from './hud.ts';
import { look, pick } from './selection.ts';
import { cam, detach, eye, home, origin, pan, push, R, roll, see, turn, U, V, zoom } from '../view/camera.ts';
import { flyBody, flyShips } from '../view/flight.ts';
import { groups, under } from '../view/marks.ts';
import { cv, cx, cy, F, redraw } from '../view/stage.ts';
import { fireOn } from '../war/actions.ts';
import { alive, type Destination, G, send, nearby, type Ship } from '../war/fleets.ts';
import { BODY, isStar, PLANETS } from '../war/galaxy.ts';

let last: { t: number; x: number; y: number } | null = null;
const fingers = new Map<number, [number, number]>();

// a free point in space: on the level the ships are at now, or raised and lowered from there while Shift is held
const freePoint = (d: Press, x: number, y: number, lifting: boolean): Target => {
  const at = d.hit && 'ids' in d.hit ? d.hit.at : eye,
    n = home().s?.n || Z,
    ray = unit(add(add(V, R, (x - cx) / F), U, (cy - y) / F)),
    from = add(eye, V, -cam.d);
  let p: Vec;
  if (lifting && d.base) {
    const q = see(d.base);
    p = add(d.base, n, (d.baseY - y) / (q ? q[2] : F / cam.d) / Math.max(0.25, Math.abs(dot(U, n))));
  } else {
    let k = dot(sub(at, from), n) / dot(ray, n);
    if (!(k > 0) || k > cam.d * 6 || Math.abs(dot(ray, n)) < 0.1) k = cam.d / dot(ray, V);
    p = d.base = add(from, ray, k);
    d.baseY = y;
  }
  return { ...nearby(p, G.t), foot: d.base };
};

// an order to a star means its busiest world: one you hold, or else the innermost
const busiest = (id: string) => {
  if (!isStar(BODY[id]) || cam.d < 6) return id;
  const l = PLANETS.filter((p) => p.star === BODY[id].star);
  return (l.find((p) => G.ships.some((s) => alive(s) && s.loc.b === p.id)) || l.find((p) => G.own[p.id] === 'us') || l[0]).id;
};

const aim = (d: Press, e: PointerEvent) => {
  const foe = groups.find((q) => q.side === 'them' && Math.hypot(q.x - e.clientX, q.y - e.clientY) < 22);
  const body = under(e.clientX, e.clientY, 22, true),
    b = body && 'b' in body ? body.b : foe && G.ships[foe.ids[0]].loc.b,
    lifting = e.shiftKey && !!d.base;
  d.to = b && !lifting ? { b: busiest(b), p: [0, 0, 0], hit: true } : freePoint(d, e.clientX, e.clientY, lifting);
  redraw();
};

const give = (list: Ship[], to: Target) => {
  send(list, to.hit && to.b ? { b: to.b } : ({ b: to.b, p: to.p } as Destination));
  panel();
  redraw();
};

const pinch = () => {
  const [a, b] = [...fingers.values()];
  return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), a: Math.atan2(b[1] - a[1], b[0] - a[0]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 };
};

// two fingers zoom at once. Moving or twisting them counts only past a threshold, so a plain pinch never pans or rolls
const pinched = (drag: Pinch) => {
  const p = pinch(),
    from = drag.from,
    twist = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  drag.moves ||= Math.hypot(p.x - from.x, p.y - from.y) > 24 || !cam.at.fix;
  drag.twists ||= Math.abs(twist(p.a - from.a)) > 0.35;
  if (drag.moves) pan(p.x - drag.p.x, p.y - drag.p.y);
  zoom(drag.p.d / p.d, p.x, p.y);
  if (drag.twists) roll(twist(p.a - drag.p.a));
  drag.p = p;
};
// holding still on your own ships opens the ring of actions around them
let hold = 0;
const held = () => {
  if (!drag || drag.kind !== 'order' || drag.moved) return;
  drag.kind = 'menu';
  pick(drag.ids);
  openRing();
};

cv.addEventListener('pointerdown', (e) => {
  cv.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (fingers.size === 2) {
    const p = pinch();
    setDrag({ kind: 'pinch', from: p, p });
    return;
  }
  const hit = under(e.clientX, e.clientY, 20),
    own = !!hit && 'ids' in hit && hit.side === 'us' && !e.button,
    kind = own ? 'order' : e.button === 2 || e.shiftKey ? 'pan' : 'turn';
  setDrag({
    kind,
    x: e.clientX,
    y: e.clientY,
    x0: e.clientX,
    y0: e.clientY,
    button: e.button,
    hit,
    moved: false,
    ids: !own ? [] : hit.on && !e.shiftKey && hit.ids.every((i) => G.sel.includes(i)) ? G.sel.slice() : hit.ids,
    baseY: 0,
    about: kind === 'turn' ? origin() : undefined,
  });
  closeRing();
  if (own && !gunners && ringMode()) hold = window.setTimeout(held, 300);
  redraw();
});
cv.addEventListener('pointermove', (e) => {
  const x = e.clientX,
    y = e.clientY;
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [x, y]);
  if (!drag) {
    setHover(e.pointerType === 'mouse' ? [x, y] : null);
    if (cam.d > 4 || gunners) redraw();
    cv.style.cursor = under(x, y, 14) ? 'pointer' : 'grab';
    return;
  }
  if (drag.kind === 'pinch') {
    if (fingers.size === 2) pinched(drag);
    return;
  }
  if (drag.kind === 'menu') return heldRing(x, y);
  if (!drag.moved && Math.hypot(x - drag.x0, y - drag.y0) < 5) return;
  if (!drag.moved && drag.kind === 'order') pick(drag.ids);
  const dx = x - drag.x,
    dy = y - drag.y;
  Object.assign(drag, { moved: true, x, y });
  if (drag.kind === 'order') aim(drag, e);
  else if (drag.kind === 'pan') pan(dx, dy);
  else turn(dx, dy, drag.about);
});

const lift = (e: PointerEvent) => {
  const d = drag,
    now = performance.now();
  fingers.delete(e.pointerId);
  clearTimeout(hold);
  setDrag(null);
  redraw();
  if (!d || d.kind === 'pinch' || e.type === 'pointercancel') return;
  const h = d.hit;
  if (d.kind === 'menu') return releaseRing();
  if (d.moved) {
    if (d.to) give(d.ids.map((i) => G.ships[i]).filter(alive), d.to);
    return;
  }
  if (gunners) {
    if (!d.button && h && 'ids' in h && h.side === 'them')
      fireOn(
        gunners.map((i) => G.ships[i]),
        h.ids,
      );
    return setGunners(null);
  }
  if (d.button) return d.button === 2 ? look(null) : undefined;
  const twice = last && now - last.t < 380 && Math.hypot(d.x0 - last.x, d.y0 - last.y) < 14;
  last = twice ? null : { t: now, x: d.x0, y: d.y0 };
  if (!h) {
    if (!e.shiftKey) look(null);
  } else if ('ids' in h) {
    if (twice) flyShips(h.ids.map((i) => G.ships[i]));
    else pick(h.ids, e.shiftKey);
  } else if (twice) flyBody(h.b);
  else look(h.b);
};
cv.addEventListener('pointerup', lift);
cv.addEventListener('pointercancel', lift);
cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('mousedown', (e) => e.button === 1 && e.preventDefault()); // no scrolling with the middle button
cv.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    if (drag?.kind === 'order' && drag.moved) detach(); // so an order can zoom in on somewhere else
    push(clamp(e.deltaY * (e.deltaMode === 1 ? 30 : 1), -240, 240) * (e.ctrlKey ? 0.009 : 0.0024), e.clientX, e.clientY);
  },
  { passive: false },
);
