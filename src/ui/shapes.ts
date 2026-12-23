// ---------- TEMPORARY: switches between shapes of the network, and between ways to show it, out in the galaxy. Each shape starts its
// own war for the galaxy
import { $ } from '../page.ts';
import { look } from './selection.ts';
import { MOCK, NETS } from '../settings.ts';
import { cam, EDGE } from '../view/camera.ts';
import { redraw } from '../view/stage.ts';
import { G } from '../war/fleets.ts';
import { freshFront, passed } from '../war/front.ts';
import { type Shape, SHAPES } from '../war/shapes.ts';

const box = $('shapes'),
  row = (k: string, list: readonly string[]) =>
    `<p>${list.map((s) => `<button type="button" data-k="${k}" data-s="${s}">[MOCK: ${s}]</button>`).join('')}</p>`;
box.innerHTML = row('shape', SHAPES) + row('net', NETS);
const buttons = [...box.querySelectorAll('button')];

export const showShapes = () => {
  box.hidden = cam.d < EDGE;
  for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.s === (b.dataset.k === 'net' ? MOCK.net : G.front.shape)));
};
box.onclick = (e) => {
  const b = (e.target as Element).closest('button');
  if (!b) return;
  if (b.dataset.k === 'net') MOCK.net = b.dataset.s as typeof MOCK.net;
  else {
    G.front = freshFront(b.dataset.s as Shape);
    passed(G.front, G.t);
    look(null);
  }
  redraw();
  showShapes();
};
