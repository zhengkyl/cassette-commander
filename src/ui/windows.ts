// ---------- a window for each of your fleets, stacked at the top right: its commander on camera, its ships, and the
// strategies it can follow
import { $, put } from '../page.ts';
import { safe, TEXT } from '../text.ts';
import { setPlan } from './drag.ts';
import { act, cast } from './face.ts';
import { hulls } from './hulls.ts';
import { flyShips } from '../view/flight.ts';
import { redraw } from '../view/stage.ts';
import { FLEETS, G, type Strategy } from '../war/fleets.ts';
import { BODY } from '../war/galaxy.ts';
import { doing, span } from '../war/names.ts';
import { answer, call, type Choice, choices, crew, natureOf } from '../war/strategies.ts';

const OURS = FLEETS.filter((f) => f.side === 'us'),
  WAVES = '<svg viewBox="0 0 16 12" aria-hidden="true"><path d="M1 5a9 9 0 0 1 14 0M4 8a5 5 0 0 1 8 0M7 11a2 2 0 0 1 2 0"/></svg>',
  body = $('call'),
  list = $('choices');
let open = -1, // the fleet whose window is open
  asked = false, // whether that fleet is calling
  shut: number[] = [], // calls that were put away unanswered
  step = 0,
  offers: Choice[] = [],
  shown = '';
put($('morale').querySelector('span')!, TEXT.morale);
$('fleets').insertAdjacentHTML(
  'afterbegin',
  OURS.map(
    ({ id, name }) =>
      `<button type="button" class="bar" data-f="${id}" aria-controls="call"><b>${safe(name)}</b>${WAVES}<span></span></button>`,
  ).join(''),
);
const bars = OURS.map(({ id }) => $('fleets').querySelector<HTMLElement>(`[data-f="${id}"]`)!);

const show = (fleet: number) => {
  open = fleet;
  asked = G.calls.includes(fleet);
  step = 0;
  shown = '';
  setPlan(null);
  redraw();
  if (fleet < 0) return;
  cast(TEXT.fleets.yours[fleet].face);
  bars[fleet].after(body);
};

// one window is open at a time. A call opens its fleet's window, unless another is open or it was put away
export const showFleets = () => {
  G.calls = G.calls.filter((f) => crew(f).length);
  shut = shut.filter((f) => G.calls.includes(f));
  const done = asked && !G.calls.includes(open);
  let next = done || !crew(open).length ? -1 : open;
  if (next < 0 && !G.over) next = G.calls.find((f) => !shut.includes(f)) ?? -1;
  if (next !== open || asked !== G.calls.includes(open)) show(next);
  bars.forEach((b, f) => {
    const l = crew(f);
    b.hidden = !l.length;
    b.classList.toggle('calling', G.calls.includes(f));
    b.setAttribute('aria-expanded', String(f === open));
    if (l.length) put(b.querySelector('span')!, doing(l));
  });
  body.hidden = open < 0;
  if (open >= 0) fillIn();
};

// moves at the slow pace of the rest of the interface, like a poor video link
const fillIn = () => {
  act(step++, asked);
  const { morale, kind, why } = G.plans[open],
    { commander, says } = TEXT.fleets.yours[open];
  hulls($('chulls'), crew(open));
  $('morale')
    .querySelector('b')!
    .style.setProperty('--h', morale + '%');
  put($('cwho'), commander);
  put($('csays'), asked ? says[why] : '');
  offers = choices(open);
  const key = offers.map((o) => o.kind + o.b + o.lock).join();
  if (key !== shown) {
    setPlan(null);
    list.innerHTML = offers
      .map(
        (o, i) => `<button type="button" data-i="${i}" ${o.lock ? 'disabled' : ''}><span>${safe(label(o))}</span><i></i><b></b></button>`,
      )
      .join('');
  }
  shown = key;
  offers.forEach((o, i) => {
    const b = list.children[i];
    b.setAttribute('aria-pressed', String(o.kind === kind));
    put(b.querySelector('i')!, o.lock ? reason(o) : o.h ? span(o.h) : '');
    put(b.querySelector('b')!, o.need ? morale + '/' + o.need : o.foes ? String(o.foes) : '');
    b.classList.toggle('foes', !o.lock && o.foes > 0);
  });
};

// a strategy, and the world or the fleet it leads to now
const label = ({ kind, b, friend, lock }: Choice) => {
  const to = friend !== undefined ? FLEETS[friend].name : b && BODY[b].name;
  return TEXT.strategies[kind] + (to && !lock ? ' ' + to : '');
};
const reason = ({ kind, lock }: Choice) => {
  const why: Partial<Record<Strategy, string>> = lock === 'morale' ? TEXT.unwilling[natureOf(open)] : TEXT.nothing;
  return why[kind] ?? '';
};

for (const b of bars)
  b.onclick = () => {
    const f = Number(b.dataset.f);
    shut = f === open ? [...shut, f] : shut.filter((x) => x !== f);
    show(f === open ? -1 : f);
    showFleets();
  };

const offer = (e: Event) => offers[Number((e.target as Element).closest('button')?.dataset.i ?? -1)];
// pointing at a choice shows its course on the map
const preview = (e: Event) => {
  const o = offer(e);
  setPlan(o?.b && !o.lock ? { to: { b: o.b, p: [0, 0, 0], hit: true }, ids: crew(open).map((s) => s.id) } : null);
  redraw();
};
const unpreview = () => {
  setPlan(null);
  redraw();
};
list.addEventListener('pointerover', preview);
list.addEventListener('focusin', preview);
list.addEventListener('pointerleave', unpreview);
list.addEventListener('focusout', unpreview);
list.addEventListener('click', (e) => {
  const o = offer(e);
  if (!o) return;
  answer(open, o);
  showFleets();
  redraw();
});
$('feed').onclick = () => flyShips(crew(open));

// TEMPORARY, for trying the call without waiting for a fleet to take a world
$('mock').onclick = () => {
  const f = OURS.find(({ id }) => !G.calls.includes(id) && crew(id).some((s) => !s.mv));
  if (f) call(f.id, 'done');
  showFleets();
  redraw();
};
