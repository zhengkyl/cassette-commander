import { $, put, store, stored } from '../page.ts';
import { C, type Role, ROLES, SWATCH } from '../settings.ts';
import { safe, TEXT } from '../text.ts';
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
  ([name, c]: (typeof SWATCH)[number]) =>
    `<button type="button" class="sw" data-k="${k}" data-c="${c}" style="--c:${c}" aria-label="${safe(TEXT.colors.swatches[name])}" title="${safe(TEXT.colors.swatches[name])}"></button>`;
$('colors').innerHTML =
  ROLES.map(
    ([k]) =>
      `<div class="cr"><label for="col-${k}">${safe(TEXT.colors.list[k])}</label><span role="group" aria-label="${safe(TEXT.colors.list[k])}">${SWATCH.map(swatch(k)).join('')}</span><input type="color" id="col-${k}" data-k="${k}" title="${safe(TEXT.colors.pick)}"></div>`,
  ).join('') +
  `<div class="cf"><button type="button" id="creset">${safe(TEXT.colors.reset)}</button><button type="button" id="ccopy">${safe(TEXT.colors.copy)}</button></div>`;
$('colors').addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('.sw');
  if (b) recolor(b.dataset.k as Role, b.dataset.c!);
});
$('colors').addEventListener('input', (e) => {
  const i = e.target as HTMLInputElement;
  if (i.type === 'color') recolor(i.dataset.k as Role, i.value);
});
$('creset').onclick = () => {
  for (const [k, c] of ROLES) recolor(k, c);
};
$('ccopy').onclick = async () => {
  const b = $('ccopy'),
    done = (x: string) => {
      put(b, x);
      setTimeout(() => put(b, TEXT.colors.copy), 1500);
    };
  try {
    await navigator.clipboard.writeText(ROLES.map(([k]) => TEXT.colors.list[k] + ' ' + C[k]).join('\n'));
    done(TEXT.colors.copied);
  } catch (e) {
    done(TEXT.colors.blocked);
  }
};
swatches();
paint();
