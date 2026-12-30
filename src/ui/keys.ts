// ---------- keys
import { nextLevel } from './ball.ts';
import { pause } from './clock.ts';
import { setDrag } from './drag.ts';
import { hud } from './hud.ts';
import { closed, show } from './menus.ts';
import { send, undo } from './orders.ts';
import { goThere, look, nextFleet, nthFleet, switchCenter } from './selection.ts';
import { roll, turn, zoom } from '../view/camera.ts';
import { back, flyMap } from '../view/flight.ts';
import { remeasure } from '../view/labels.ts';
import { cv, size } from '../view/stage.ts';
import { G } from '../war/war.ts';

const KEYS: Record<string, (shift: boolean) => void> = {
  ' ': () => pause(!G.paused),
  Tab: nextFleet,
  Enter: () => {
    send();
    hud();
  },
  f: (shift) => (shift ? switchCenter() : goThere()),
  Backspace: back,
  h: nextLevel,
  m: flyMap,
  q: () => roll(-0.12),
  e: () => roll(0.12),
  ArrowLeft: () => turn(-13, 0),
  ArrowRight: () => turn(13, 0),
  ArrowUp: () => turn(0, 13),
  ArrowDown: () => turn(0, -13),
  '-': () => zoom(1.3),
  '=': () => zoom(1 / 1.3),
  '+': () => zoom(1 / 1.3),
};
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key,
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
  // the rest belong to the map, so that buttons and Shift+Tab still work as they do everywhere
  else if (KEYS[k] && !(k === 'Tab' && e.shiftKey) && (e.target === cv || e.target === document.body)) {
    e.preventDefault();
    KEYS[k](e.shiftKey);
  }
});

// after a mouse click on a button the keys go back to the map
addEventListener('click', (e) => {
  const on = e.target as Element;
  if (e.detail && on.closest('button') && !on.closest('#layers, #colors')) cv.focus();
});
addEventListener('resize', size);
document.fonts?.ready.then(remeasure);
