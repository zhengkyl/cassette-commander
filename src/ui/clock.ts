// ---------- how fast time runs, as a multiple of real time. It goes in steps, faster at each zoom level further out, and it is real time
// while you choose where fleets go
import { $, put } from '../page.ts';
import { choosing } from './orders.ts';
import { cam, scale, WHOLE } from '../view/camera.ts';
import { fill, TEXT } from '../text.ts';
import { battles, G } from '../war/war.ts';

// powers of ten, with one step in between
const SPEEDS = [1000, 3000, 10_000, 30_000, 100_000],
  LEVELS = [0, 2, 3, 4], // the ones where you see ships, in part of a system, with all of it in view, and out in the cluster
  SLACK = 1.15; // you have to zoom back this far past the edge of a level to undo it, so that it never flickers

export let level = 0; // which of the LEVELS it is at
export const pace = () => {
  // where ships turn into marks, where a system is all in view, and where it turns into a star
  const edges = [(scale() * cam.d) / 6, WHOLE * 0.7, 9];
  level = edges.filter((d, i) => cam.d > (i < level ? d / SLACK : d * SLACK)).length;
  // a battle of yours makes it one step slower
  return SPEEDS[Math.max(0, LEVELS[level] - (battles().length ? 1 : 0))];
};

const HOUR = 3600; // seconds
const stopped = () => G.paused || G.over;
let flow = 1; // it takes a moment to slow down to real time and to go on
// how many hours pass in a second right now
export const speed = () => (stopped() ? 0 : Math.max(1, pace() * flow) / HOUR);
// and how many in this many of them
export const passing = (dt: number) => {
  flow = choosing() ? Math.max(0, flow - dt * 6) : Math.min(1, flow + dt * 3);
  return speed() * dt;
};
// it lights up for a moment when it changes
export const showSpeed = () => {
  const text = fill(TEXT.time.speed, { n: (stopped() ? 0 : choosing() ? 1 : pace()).toLocaleString(TEXT.page.language) });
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
