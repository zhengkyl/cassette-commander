// ---------- keys
import { nextLevel } from './ball.ts';
import { pause } from './clock.ts';
import { setDrag, setRounding, turning } from './drag.ts';
import { hud } from './hud.ts';
import { closed, show } from './menus.ts';
import { send, undo } from './orders.ts';
import { focus, look, nextFleet, nthFleet, switchCentering } from './selection.ts';
import { facing, go, origin, turn, zoom } from '../view/camera.ts';
import { back, flyMap, goBack } from '../view/flight.ts';
import { remeasure } from '../view/labels.ts';
import { cv, redraw, size } from '../view/stage.ts';
import { G } from '../war/war.ts';

const KEYS: Record<string, (shift: boolean) => void> = {
  ' ': () => pause(!G.paused),
  Tab: nextFleet,
  Enter: () => {
    send();
    hud();
  },
  f: (shift) => (shift ? goBack() : focus()),
  y: switchCentering,
  Backspace: back,
  h: nextLevel,
  m: flyMap,
  '-': () => zoom(1.3),
  '=': () => zoom(1 / 1.3),
  '+': () => zoom(1 / 1.3),
};
// The keys move you, and the mouse moves what it holds, so the two go opposite ways. The arrows take you round what you turn around. These go
// on for as long as you hold them, this many pixels in a second
const SPEED = 500,
  HOLD: Record<string, (far: number) => void> = {
    w: (far) => go(0, far, 0),
    a: (far) => go(-far, 0, 0),
    s: (far) => go(0, -far, 0),
    d: (far) => go(far, 0, 0),
    q: (far) => go(0, 0, -far),
    e: (far) => go(0, 0, far),
    ArrowUp: (far) => round(0, far),
    ArrowLeft: (far) => round(far, 0),
    ArrowDown: (far) => round(0, -far),
    ArrowRight: (far) => round(-far, 0),
  },
  held = new Set<string>();
export const holding = (dt: number) => held.forEach((k) => HOLD[k](SPEED * dt));

const nameOf = (e: KeyboardEvent) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
// the arrows go on around the same origin until you let go of them
const round = (dx: number, dy: number) => {
  let at = turning();
  if (!at?.about) {
    const about = origin();
    setRounding((at = { about, held: facing(about) }));
  }
  turn(dx / 2, dy / 2, at.about);
};
const release = (k?: string) => {
  if (k) held.delete(k);
  else held.clear();
  if (!turning() || [...held].some((k) => k.startsWith('Arrow'))) return;
  setRounding();
  redraw();
};
addEventListener('blur', () => release());
addEventListener('keyup', (e) => release(nameOf(e)));
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return release();
  const k = nameOf(e),
    onMap = e.target === cv || e.target === document.body,
    n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1]; // with Shift the key itself is another sign
  if (k === 'Escape') {
    setDrag(null);
    // one thing at a time: the open panel, a step of the order, and then the selection
    if (closed()) return;
    if (undo()) hud();
    else look(null);
  } else if (n) nthFleet(Number(n), e.shiftKey);
  else if (k === 'l') show('layers');
  else if (k === 'c') show('colors');
  else if (k === '/' || k === '?') {
    e.preventDefault(); // Firefox searches the page with it
    show('keys');
  }
  // the rest belong to the map, so that buttons and Shift+Tab still work as they do everywhere
  else if (HOLD[k] && onMap) {
    e.preventDefault();
    if (!held.has(k)) HOLD[k](SPEED / 60); // a tap is one step at least
    held.add(k);
  } else if (KEYS[k] && !(k === 'Tab' && e.shiftKey) && onMap) {
    e.preventDefault();
    KEYS[k](e.shiftKey);
  }
});

// after a mouse click on a button the keys go back to the map
addEventListener('click', (e) => {
  const on = e.target as Element;
  if (e.detail && on.closest('button') && !on.closest('#layers, #colors, #keys')) cv.focus();
});
addEventListener('resize', size);
document.fonts?.ready.then(remeasure);
