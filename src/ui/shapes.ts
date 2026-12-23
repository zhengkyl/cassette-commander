// ---------- TEMPORARY: the switch between shapes of the network, shown out in the galaxy. Each starts its own war for the galaxy
import { $ } from '../page.ts';
import { look } from './selection.ts';
import { cam, EDGE } from '../view/camera.ts';
import { G } from '../war/fleets.ts';
import { freshFront, passed } from '../war/front.ts';
import { SHAPES } from '../war/shapes.ts';

const box = $('shapes');
box.innerHTML = SHAPES.map((s) => `<button type="button" data-s="${s}">[MOCK: ${s}]</button>`).join('');
const buttons = [...box.querySelectorAll('button')];

export const showShapes = () => {
  box.hidden = cam.d < EDGE;
  for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.s === G.front.shape));
};
for (const [i, b] of buttons.entries())
  b.onclick = () => {
    G.front = freshFront(SHAPES[i]);
    passed(G.front, G.t);
    look(null);
    showShapes();
  };
