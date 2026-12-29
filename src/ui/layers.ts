import { $, store, stored } from '../page.ts';
import { LAY, type Layer } from '../settings.ts';
import { hud } from './hud.ts';
import { redraw } from '../view/stage.ts';

// layers
const LNAMES: [Layer, string][] = [
  ['infl', 'Influence'],
  ['axes', 'Axes'],
  ['sky', 'Background stars'],
  ['names', 'Names'],
  ['horizon', 'Galactic horizon'],
  ['mesh', 'Gravity mesh'],
  ['orbits', 'Planet orbits'],
  ['rings', 'Fleet orbits'],
  ['courses', 'Courses'],
  ['guides', 'Guide lines'],
];
{
  const o = stored('fleet-layers');
  for (const [k] of LNAMES) {
    const on = o[k];
    if (typeof on === 'boolean') LAY[k] = on;
  }
  if (typeof o.strength === 'number' && o.strength >= 10 && o.strength <= 100) LAY.strength = o.strength;
}
$('layers').innerHTML = LNAMES.map(([k, n]) => `<button type="button" data-l="${k}" aria-pressed="${LAY[k]}">${n}</button>`).join('');
$('layers').firstElementChild!.insertAdjacentHTML(
  'afterend',
  `<label id="str">Strength<input id="istr" type="range" min="10" max="100" value="${LAY.strength}"></label>`,
);

const strength = $<HTMLInputElement>('istr');
strength.oninput = () => {
  LAY.strength = Number(strength.value);
  redraw();
  store('fleet-layers', LAY);
};
$('layers').onclick = (e) => {
  const b = (e.target as Element).closest('button'),
    k = b?.dataset.l as Layer | undefined;
  if (!b || !k) return;
  LAY[k] = !LAY[k];
  b.setAttribute('aria-pressed', String(LAY[k]));
  redraw();
  store('fleet-layers', LAY);
  hud();
};
