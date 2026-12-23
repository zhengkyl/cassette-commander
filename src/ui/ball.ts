import { $, put } from '../page.ts';
import { fill, TEXT } from '../text.ts';
import { turning } from './drag.ts';
import { redraw } from '../view/stage.ts';
import { cam, LEVELS, roll, setLevel, turn } from '../view/camera.ts';

// drag the ball and it turns under the pointer, and the view with it. By its edge it rolls. Press it to change the horizon
export const ball = $<HTMLButtonElement>('ball');
const SIZE = 29; // its radius on screen
let held: { x: number; y: number; far: number; edge: boolean } | null = null;

// it shows while the view turns, for a moment after the horizon changes, and when the pointer is on it
let until = 0;
export const glance = () => {
  until = performance.now() + 1500;
  setTimeout(redraw, 1550);
};
export const ballShows = () => !!turning() || !!held || performance.now() < until || ball.matches(':hover, :focus-visible');
for (const e of ['pointerenter', 'pointerleave', 'focus', 'blur']) ball.addEventListener(e, redraw);

export const showLevel = () => {
  ball.classList.toggle('on', ballShows());
  const { hint, spoken, levels } = TEXT.horizon,
    level = levels[cam.level];
  put($('level'), level.name);
  ball.title = fill(hint, level);
  ball.setAttribute('aria-label', fill(spoken, level));
};

export const nextLevel = () => {
  glance();
  setLevel(LEVELS[(LEVELS.indexOf(cam.level) + 1) % LEVELS.length]);
};

// where the pointer is from the middle of the ball
const from = (e: MouseEvent) => {
  const b = ball.getBoundingClientRect();
  return { x: e.clientX - b.left - b.width / 2, y: e.clientY - b.top - 46 };
};
ball.addEventListener('pointerdown', (e) => {
  const p = from(e);
  held = { ...p, far: 0, edge: Math.hypot(p.x, p.y) > SIZE * 0.75 };
  ball.setPointerCapture(e.pointerId);
});
ball.addEventListener('pointermove', (e) => {
  if (!held || !e.buttons) return;
  const p = from(e),
    [dx, dy] = [p.x - held.x, p.y - held.y],
    a = Math.atan2(p.y, p.x) - Math.atan2(held.y, held.x);
  held = { ...held, ...p, far: held.far + Math.hypot(dx, dy) };
  if (held.far <= 4) return;
  if (held.edge) roll(-Math.atan2(Math.sin(a), Math.cos(a)));
  else turn(dx, dy, undefined, 1 / SIZE);
});
ball.addEventListener('click', () => {
  if (!held || held.far <= 4) nextLevel();
  held = null;
});
