import { $, put } from '../page.ts';
import { fill, TEXT } from '../text.ts';
import { cam, LEVELS, roll, setLevel } from '../view/camera.ts';

// drag the ball to roll the view, press it to change what the horizon follows
export const ball = $<HTMLButtonElement>('ball');
let rolling: { x: number; far: number } | null = null;
export const showLevel = () => {
  const T = TEXT.horizon,
    is = T.levels[cam.level];
  put($('level'), is.name);
  ball.title = fill(T.hint, is);
  ball.setAttribute('aria-label', fill(T.spoken, is));
};

export const nextLevel = () => {
  setLevel(LEVELS[(LEVELS.indexOf(cam.level) + 1) % LEVELS.length]);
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
  if (rolling.far > 4) roll(-dx * 0.012); // the top of it goes the way you drag
});
ball.addEventListener('click', () => {
  if (!rolling || rolling.far <= 4) nextLevel();
  rolling = null;
});
