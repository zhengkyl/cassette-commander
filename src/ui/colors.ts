import { $, put, store, stored } from '../page.ts';
import { C, type Role, ROLES, SWATCH } from '../settings.ts';
import { redraw } from '../view/stage.ts';

// colors
const paint = () => {
  for (const k of ['ui', 'names', 'bg', 'us', 'them'] as const) document.documentElement.style.setProperty('--' + k, C[k]);
  redraw();
};

const swatches = () => {
  for (const [k] of ROLES) {
    $('colors')
      .querySelectorAll<HTMLElement>(`[data-k="${k}"][data-c]`)
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.c === C[k])));
    $<HTMLInputElement>('col-' + k).value = C[k].toLowerCase();
  }
};

const recolor = (k: Role, c: string) => {
  C[k] = c.toUpperCase();
  paint();
  swatches();
  store('fleet-colors', C);
};

const saved = stored('fleet-colors');
for (const [k] of ROLES) {
  const c = saved[k];
  if (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)) C[k] = c.toUpperCase();
}

const swatch =
  (k: Role) =>
  ([name, c]: [string, string]) =>
    `<button type="button" class="sw" data-k="${k}" data-c="${c}" style="--c:${c}" aria-label="${name}" title="${name}"></button>`;
$('colors').innerHTML =
  ROLES.map(
    ([k, n]) =>
      `<div class="cr"><label for="col-${k}">${n}</label><span role="group" aria-label="${n}">${SWATCH.map(swatch(k)).join('')}</span><input type="color" id="col-${k}" data-k="${k}" title="Pick any color"></div>`,
  ).join('') +
  '<div class="cf"><button type="button" id="creset">Reset</button><button type="button" id="ccopy">Copy colors</button></div>';
$('colors').addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('.sw');
  if (b) recolor(b.dataset.k as Role, b.dataset.c!);
});
$('colors').addEventListener('input', (e) => {
  const i = e.target as HTMLInputElement;
  if (i.type === 'color') recolor(i.dataset.k as Role, i.value);
});
$('creset').onclick = () => {
  for (const [k, , c] of ROLES) recolor(k, c);
};
$('ccopy').onclick = async () => {
  const b = $('ccopy'),
    done = (x: string) => {
      put(b, x);
      setTimeout(() => put(b, 'Copy colors'), 1500);
    };
  try {
    await navigator.clipboard.writeText(ROLES.map(([k, n]) => n + ' ' + C[k]).join('\n'));
    done('Copied');
  } catch (e) {
    done('Copy was blocked');
  }
};
swatches();
paint();
