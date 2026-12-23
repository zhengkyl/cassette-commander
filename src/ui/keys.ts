// ---------- keys
import { actKey } from './actions.ts';
import { glance, nextLevel } from './ball.ts';
import { speed } from './clock.ts';
import { gunners, setDrag, setGunners } from './drag.ts';
import { meet, workGate } from './hud.ts';
import { show } from './menus.ts';
import { flyChosen, look, nextFleet } from './selection.ts';
import { roll, turn, zoom } from '../view/camera.ts';
import { flyMap } from '../view/flight.ts';
import { remeasure } from '../view/labels.ts';
import { cv, size } from '../view/stage.ts';
import { G } from '../war/fleets.ts';

const rolling = (a: number) => {
  glance();
  roll(a);
};
const KEYS: Record<string, () => void> = {
  ' ': () => speed(G.sp ? 0 : G.keep),
  Tab: nextFleet,
  f: flyChosen,
  h: nextLevel,
  Enter: meet,
  m: flyMap,
  x: workGate,
  q: () => rolling(-0.12),
  e: () => rolling(0.12),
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
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (k === 'Escape') {
    setDrag(null);
    show();
    if (gunners) setGunners(null);
    else look(null);
  } else if (/^[1-5]$/.test(k)) speed(Number(k));
  else if (k === 'l') show('layers');
  else if (k === 'c') show('colors');
  // the rest belong to the map, so that buttons and Shift+Tab still work as they do everywhere
  else if (KEYS[k] && !(k === 'Tab' && e.shiftKey) && (e.target === cv || e.target === document.body)) {
    e.preventDefault();
    KEYS[k]();
  } else if (e.target === cv || e.target === document.body) actKey(k);
});

// after a mouse click on a button the keys go back to the map
addEventListener('click', (e) => {
  const on = e.target as Element;
  if (e.detail && on.closest('button') && !on.closest('#layers, #colors')) cv.focus();
});
addEventListener('resize', size);
document.fonts?.ready.then(remeasure);
