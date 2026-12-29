// ---------- how fast time runs. It goes in steps, faster at each zoom level further out, and it stops while you choose where fleets go
import { $, put } from '../page.ts';
import { choosing } from './orders.ts';
import { cam, scale } from '../view/camera.ts';
import { fill, TEXT } from '../text.ts';
import { battles, G } from '../war/war.ts';

const SPEEDS = [1, 8, 32], // hours in a second where you see ships, where fleets are marks in a system, and out in the cluster
  BATTLE = 4, // how many times slower it runs while a battle of yours goes on
  SLACK = 1.15; // you have to zoom back this far past the edge of a step to undo it, so that it never flickers

let flow = 1; // it takes a moment to stop and to go on
export const flowing = (dt: number) => {
  flow = choosing() ? Math.max(0, flow - dt * 6) : Math.min(1, flow + dt * 3);
  return stopped() ? 0 : flow;
};
const stopped = () => G.paused || G.over;

let level = 0; // which of the speeds the zoom is at
export const pace = () => {
  const edges = [(scale() * cam.d) / 6, 9]; // where ships turn into marks, and where a system turns into a star
  level = edges.filter((d, i) => cam.d > (i < level ? d / SLACK : d * SLACK)).length;
  return Math.max(1, SPEEDS[level] / (battles().length ? BATTLE : 1));
};
// it lights up for a moment when it changes
export const showSpeed = () => {
  const text = fill(TEXT.time.speed, { n: stopped() || choosing() ? 0 : pace() });
  if ($('speed').textContent === text) return;
  put($('speed'), text);
  $('speed').animate([{ color: 'var(--ui)' }, { color: 'var(--ui)' }, { color: 'var(--names)' }], 1200);
};
export const pause = (on: boolean) => {
  G.paused = on;
  lights();
};
export const lights = () => $('pause').setAttribute('aria-pressed', String(G.paused));
$('pause').onclick = () => pause(!G.paused);
