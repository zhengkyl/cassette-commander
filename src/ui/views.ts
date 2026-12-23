// ---------- TEMPORARY: switches between the ways the galaxy could look. Remove it, and MOCK, once one is chosen
import { $ } from '../page.ts';
import { MOCK } from '../settings.ts';
import { flyOut } from '../view/flight.ts';
import { redraw } from '../view/stage.ts';

const WAYS = { size: ['Whole', 'Low', 'Measured'], war: ['Front line', 'Gates', 'Territory', 'Posts'] };
const box = $('views');
box.innerHTML = (['size', 'war'] as const)
  .map(
    (k) => `<div>[MOCK: ${k}] ${WAYS[k].map((n, i) => `<button type="button" data-k="${k}" data-i="${i}">${n}</button>`).join('')}</div>`,
  )
  .join('');
const light = () =>
  box
    .querySelectorAll('button')
    .forEach((b) => b.setAttribute('aria-pressed', String(MOCK[b.dataset.k as keyof typeof MOCK] === Number(b.dataset.i))));
light();
box.onclick = (e) => {
  const b = (e.target as Element).closest('button');
  if (!b) return;
  const k = b.dataset.k as keyof typeof MOCK;
  MOCK[k] = Number(b.dataset.i);
  light();
  if (k === 'size') flyOut();
  redraw();
};
