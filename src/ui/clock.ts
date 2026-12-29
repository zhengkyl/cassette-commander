// ---------- how fast time runs. The further out you are the faster it goes, and it stops while you choose where fleets go
import { $ } from '../page.ts';
import { choosing } from './orders.ts';
import { cam, scale, WHOLE } from '../view/camera.ts';
import { battles, G } from '../war/war.ts';

const CLOSE = 12.5, // pixels to a length, from where on in it does not get slower: an hour takes a second
  SYSTEM = 7, // and how many hours it takes with a whole system in view
  CLUSTER = 28, // or the cluster
  DEEP = Math.log(CLOSE);

let flow = 1; // it takes a moment to stop and to go on
export const flowing = (dt: number) => {
  flow = choosing() ? Math.max(0, flow - dt * 6) : Math.min(1, flow + dt * 3);
  return G.paused || G.over ? 0 : flow;
};
// hours in a second. A battle of yours slows it down
export const pace = () => {
  const whole = Math.log((scale() * cam.d) / WHOLE),
    near = Math.min(1, Math.max(0, (DEEP - Math.log(scale())) / (DEEP - whole))),
    hours = SYSTEM ** near * (CLUSTER / SYSTEM) ** (Math.log(Math.max(1, cam.d / WHOLE)) / Math.log(30 / WHOLE));
  return Math.min(CLUSTER, hours) ** (battles().length ? 0.6 : 1);
};
export const pause = (on: boolean) => {
  G.paused = on;
  lights();
};
export const lights = () => $('pause').setAttribute('aria-pressed', String(G.paused));
$('pause').onclick = () => pause(!G.paused);
