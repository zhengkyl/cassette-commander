// ---------- the window with the order: a sentence, and what the word you are on could be. It is only there with a fleet selected
import { $, put } from '../page.ts';
import { type Option, sentence, type Word } from './choices.ts';
import { point, send, undo } from './orders.ts';
import { type Box } from '../view/marks.ts';
import { cv } from '../view/stage.ts';

// the same elements for as long as there are as many, so that a click is never lost
const fit = <T>(el: Element, list: T[], tag: (x: T) => string, each: (e: HTMLElement, x: T) => void) => {
  const fits = el.children.length === list.length && list.every((x, i) => el.children[i].localName === tag(x));
  if (!fits)
    el.replaceChildren(
      ...list.map((x) => {
        const e = document.createElement(tag(x));
        if (e instanceof HTMLButtonElement) e.type = 'button';
        return e;
      }),
    );
  list.forEach((x, i) => each(el.children[i] as HTMLElement, x));
};
// where it is on the page, so that no names go under it
export let covered: Box | null = null;
const then = (act?: () => void) => () => {
  act?.();
  showOrder();
};
const word = (b: HTMLElement, w: Word) => {
  put(b, w.text);
  b.classList.toggle('ask', !!w.ask);
  b.onclick = then(w.set);
};
const row = (b: HTMLElement, o: Option) => {
  if (!b.children.length) b.append(...['b', 'span', 'small'].map((t) => document.createElement(t)));
  [o.name, o.time ?? '', o.note ?? ''].forEach((x, i) => put(b.children[i], x));
  (b as HTMLButtonElement).disabled = !o.can;
  if (o.on === undefined) b.removeAttribute('aria-pressed');
  else b.setAttribute('aria-pressed', String(o.on));
  const { aim } = o;
  b.onpointerenter = b.onfocus = () => aim && o.can && point(aim);
  b.onpointerleave = b.onblur = () => point(null);
  b.onclick = then(o.set);
};
export const showOrder = () => {
  const o = sentence();
  $('order').hidden = !o;
  covered = null;
  if (!o) return;
  put($('step'), o.step);
  fit($('words'), o.words, (w) => (w.set ? 'button' : 'span'), word);
  put($('notes'), o.notes);
  fit($('rows'), o.rows, () => 'button', row);
  $('sends').hidden = !o.can;
  const { left, top, right, bottom } = $('order').getBoundingClientRect();
  covered = [left, top, right, bottom];
};
$('send').onclick = () => {
  send();
  showOrder();
  cv.focus();
};
$('back').onclick = then(undo);
