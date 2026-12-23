import { $, put } from '../page.ts';
import { cam, type Level, LEVELS, roll, setLevel } from '../view/camera.ts';

// drag the ball to roll the view, press it to change what the horizon follows
export const ball = $<HTMLButtonElement>('ball');
let rolling: { x: number; far: number } | null = null;
export const showLevel = () => {
  put($('level'), cam.level);
  ball.title = 'Horizon ' + LEVELS[cam.level];
  ball.setAttribute('aria-label', 'Horizon: ' + cam.level + ', ' + LEVELS[cam.level]);
};

export const nextLevel = () => {
  const l = Object.keys(LEVELS) as Level[];
  setLevel(l[(l.indexOf(cam.level) + 1) % l.length]);
};
ball.addEventListener('pointerdown', (e) => {
  rolling = { x: e.clientX, far: 0 };
  ball.setPointerCapture(e.pointerId);
});
ball.addEventListener('pointermove', (e) => {
  if (!rolling || !e.buttons) return;
  const dx = e.clientX - rolling.x;
  rolling.x = e.clientX;
  rolling.far += Math.abs(dx);
  if (rolling.far > 4) roll(dx * 0.012);
});
ball.addEventListener('click', () => {
  if (!rolling || rolling.far <= 4) nextLevel();
  rolling = null;
});
