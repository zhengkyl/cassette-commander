import { $, store, stored } from '../page.ts';
import { LAY, type Layer } from '../settings.ts';
import { safe, TEXT } from '../text.ts';
import { hud } from './hud.ts';
import { redraw } from '../view/stage.ts';

// layers
const LAYERS = Object.entries(TEXT.layers.list) as [Layer, string][];
{
  const o = stored('fleet-layers');
  for (const [k] of LAYERS) {
    const on = o[k];
    if (typeof on === 'boolean') LAY[k] = on;
  }
  if (typeof o.strength === 'number' && o.strength >= 10 && o.strength <= 100) LAY.strength = o.strength;
}
$('layers').innerHTML = LAYERS.map(([k, n]) => `<button type="button" data-l="${k}" aria-pressed="${LAY[k]}">${safe(n)}</button>`).join('');
$('layers').firstElementChild!.insertAdjacentHTML(
  'afterend',
  `<label id="str">${safe(TEXT.layers.strength)}<input id="istr" type="range" min="10" max="100" value="${LAY.strength}"></label>`,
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
