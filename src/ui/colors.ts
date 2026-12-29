import { $, put, store, stored } from '../page.ts';
import { C, type Role, ROLES, SWATCHES } from '../settings.ts';
import { safe, TEXT } from '../text.ts';
import { redraw } from '../view/stage.ts';

const T = TEXT.colors,
  KEYS = Object.keys(ROLES) as Role[],
  KEPT = 'fleet-colors-2'; // the ones from before the sides changed colors are left alone
const paint = () => {
  for (const k of ['ui', 'names', 'bg', 'them', 'orders'] as const) document.documentElement.style.setProperty('--' + k, C[k]);
  redraw();
};

const swatches = () => {
  for (const k of KEYS) {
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
  store(KEPT, C);
};

const saved = stored(KEPT);
for (const k of KEYS) {
  const c = saved[k];
  if (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)) C[k] = c.toUpperCase();
}

const swatch =
  (k: Role) =>
  ([hue, c]: [string, string]) => {
    const name = safe(T.swatches[hue as keyof typeof SWATCHES]);
    return `<button type="button" class="sw" data-k="${k}" data-c="${c}" style="--c:${c}" aria-label="${name}" title="${name}"></button>`;
  };
$('colors').innerHTML =
  KEYS.map((k) => {
    const n = safe(T.list[k]);
    return `<div class="cr"><label for="col-${k}">${n}</label><span role="group" aria-label="${n}">${Object.entries(SWATCHES).map(swatch(k)).join('')}</span><input type="color" id="col-${k}" data-k="${k}" title="${safe(T.pick)}"></div>`;
  }).join('') +
  `<div class="cf"><button type="button" id="creset">${safe(T.reset)}</button><button type="button" id="ccopy">${safe(T.copy)}</button></div>`;
$('colors').addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('.sw');
  if (b) recolor(b.dataset.k as Role, b.dataset.c!);
});
$('colors').addEventListener('input', (e) => {
  const i = e.target as HTMLInputElement;
  if (i.type === 'color') recolor(i.dataset.k as Role, i.value);
});
$('creset').onclick = () => {
  for (const k of KEYS) recolor(k, ROLES[k]);
};
$('ccopy').onclick = async () => {
  const b = $('ccopy'),
    done = (x: string) => {
      put(b, x);
      setTimeout(() => put(b, T.copy), 1500);
    };
  try {
    await navigator.clipboard.writeText(KEYS.map((k) => T.list[k] + ' ' + C[k]).join('\n'));
    done(T.copied);
  } catch (e) {
    done(T.blocked);
  }
};
swatches();
paint();
