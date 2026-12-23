// ---------- how fast time runs
import { $, put } from '../page.ts';
import { safe, TEXT } from '../text.ts';
import { G } from '../war/fleets.ts';

export const SPEED: [string, number][] = [
    [TEXT.time.pause, 0],
    ['100×', 100],
    ['1k×', 1e3],
    ['10k×', 1e4],
    ['100k×', 1e5],
    ['1M×', 1e6],
  ],
  SLOW = 2;
const TURTLE =
  '<svg viewBox="0 0 22 14" aria-hidden="true"><path d="M3 10C3 5 6 2 10 2s7 3 7 8zM17 8l2-2h2v3l-4 1M5 10v3M14 10v3M3 10H1M7 10l1-4h4l1 4M8 6L7 3M12 6l1-3"/></svg>';
$('spd').innerHTML =
  SPEED.map(([n], i) => `<button type="button" data-i="${i}">${safe(n)}</button>`).join('') +
  `<button type="button" id="turtle" aria-label="${safe(TEXT.time.turtle)}" title="${safe(TEXT.time.turtle)}">${TURTLE}</button>`;

// turtle mode caps the speed while a battle is on or a fleet waits for an answer, then lets it go again. Picking a speed
// meanwhile overrides it for that battle or call
const pressing = () => [...Object.keys(G.fights), ...G.calls.map((f) => 'f' + f)];
export const pace = () => (G.turtle && G.sp > SLOW && pressing().some((id) => !G.skip[id]) ? SLOW : G.sp);
export const lights = () => {
  const p = pace();
  put($('now'), SPEED[p][0]);
  $('now').classList.toggle('paused', !p);
  $('spd')
    .querySelectorAll('[data-i]')
    .forEach((b, i) => b.setAttribute('aria-pressed', String(i === p)));
  $('turtle').setAttribute('aria-pressed', String(G.turtle));
};

export const speed = (i: number) => {
  if (i) G.keep = i;
  G.sp = i;
  if (i > SLOW) for (const id of pressing()) G.skip[id] = 1;
  lights();
};
$('clock').onclick = () => $('clock').setAttribute('aria-expanded', String($('clock').getAttribute('aria-expanded') !== 'true'));
$('spd').onclick = (e) => {
  const b = (e.target as Element).closest('button');
  if (!b) return;
  if (b.id === 'turtle') {
    G.turtle = !G.turtle;
    G.skip = {};
    lights();
  } else speed(Number(b.dataset.i));
};
