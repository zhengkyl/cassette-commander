// ---------- a window for each of your fleets, stacked at the top right: its commander on camera, its ships, and the plans the
// commander pitches
import { $, put } from '../page.ts';
import { fill, safe, TEXT } from '../text.ts';
import { setPlan, setTold } from './drag.ts';
import { act, cast } from './face.ts';
import { hulls } from './hulls.ts';
import { flyShips } from '../view/flight.ts';
import { redraw } from '../view/stage.ts';
import { FLEETS, G, newWar } from '../war/fleets.ts';
import { STARS } from '../war/galaxy.ts';
import { arrange, labels, shape } from '../war/groups.ts';
import { doing, span } from '../war/names.ts';
import { answer, call, crew, type Pitch, pitches, stay } from '../war/pitches.ts';
import { LABELS, type ShapeName, SHAPES } from '../war/shapes.ts';

const OURS = FLEETS.filter((f) => f.side === 'us'),
  WAVES = '<svg viewBox="0 0 16 12" aria-hidden="true"><path d="M1 5a9 9 0 0 1 14 0M4 8a5 5 0 0 1 8 0M7 11a2 2 0 0 1 2 0"/></svg>',
  body = $('call'),
  list = $('choices');
let open = -1, // the fleet whose window is open
  asked = false, // whether that fleet is calling
  step = 0,
  offers: Pitch[] = [],
  heard = { t: 0, of: '' }, // when they were worked out, and for what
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
  heard.of = '';
  step = 0;
  shown = '';
  setPlan(null);
  setTold([]);
  redraw();
  if (fleet < 0) return;
  cast(TEXT.fleets.yours[fleet].face);
  bars[fleet].after(body);
};

// only fleets that call in are listed, each on one line, and the one you are talking to is open below its line. Nothing opens by
// itself
export const showFleets = () => {
  const done = asked && !G.calls.includes(open),
    next = done || (open >= 0 && !crew(open).length) ? -1 : open;
  if (next !== open || asked !== G.calls.includes(open)) show(next);
  bars.forEach((b, f) => {
    const l = crew(f);
    b.hidden = !l.length || (f !== open && !G.calls.includes(f));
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
  const { morale, why } = G.plans[open],
    { commander, says } = TEXT.fleets.yours[open];
  hulls($('chulls'), crew(open));
  $('morale')
    .querySelector('b')!
    .style.setProperty('--h', morale + '%');
  put($('cwho'), commander);
  put($('csays'), asked ? says[why] : '');
  listen();
  const key = offers.map((o) => o.kind + o.star + o.fleets + o.need).join();
  if (key !== shown) {
    setPlan(null);
    list.innerHTML = offers
      .map(
        (o, i) =>
          `<button type="button" data-i="${i}" ${o.need ? 'disabled' : ''}><span>${o.star === null ? '' : i + 1 + ' '}${safe(planName(o))}</span><i></i><b></b></button>`,
      )
      .join('');
  }
  shown = key;
  offers.forEach((o, i) => {
    const b = list.children[i];
    b.setAttribute('aria-pressed', String(follows(o) && !(asked && o.kind === 'stay')));
    put(
      b.querySelector('i')!,
      o.need ? TEXT.unwilling[FLEETS[open].nature] : [o.h ? span(o.h) : '', ...details(o)].filter(Boolean).join(', '),
    );
    put(b.querySelector('b')!, o.need ? morale + '/' + o.need : o.foes ? String(o.foes) : '');
    b.classList.toggle('foes', !o.need && o.foes > 0);
  });
};

// A commander's pitches hold for half a day, so that they do not change while you are reading them. A plan under way comes first
const HOLD = 12;
const follows = ({ kind, star }: Pitch) => star === G.plans[open].star && (star !== null || kind === 'stay');
const listen = () => {
  const { kind, star, why } = G.plans[open],
    of = [open, asked, kind, star, why].join();
  if (of === heard.of && G.t >= heard.t && G.t < heard.t + HOLD) return;
  heard = { t: G.t, of };
  const made = pitches(open),
    now = made.find(follows) ?? { ...stay(open), kind, star };
  offers = star === null ? [...made, stay(open)] : [now, ...made.filter((p) => p !== now), stay(open)];
  setTold(offers.map((o) => o.star));
  redraw();
};

// a plan, and the star it is for
export const planName = ({ kind, star }: { kind: Pitch['kind']; star: number | null }) =>
  TEXT.pitches[kind] + (star === null ? '' : ' ' + STARS[star].name);
// what else there is to know about it
const details = ({ fleets, cuts, joins, opens }: Pitch) => {
  const say = (sentence: string, l: number[]) => (l.length ? fill(sentence, { stars: l.map((i) => STARS[i].name).join(', ') }) : '');
  return [
    ...fleets.slice(1).map((f) => fill(TEXT.details.with, { fleet: FLEETS[f].name })),
    say(TEXT.details.cuts, cuts),
    say(TEXT.details.joins, joins),
    say(TEXT.details.opens, opens),
  ];
};

// open a fleet's window, or close it again
export const talkTo = (f: number) => {
  show(f === open ? -1 : f);
  showFleets();
};
export const talking = () => open;
for (const b of bars)
  b.onclick = () => {
    talkTo(Number(b.dataset.f));
  };

const offer = (e: Event) => offers[Number((e.target as Element).closest('button')?.dataset.i ?? -1)];
// pointing at a choice shows its course on the map
const preview = (e: Event) => {
  const o = offer(e);
  setPlan(o?.b && !o.need ? { to: { b: o.b, p: [0, 0, 0], hit: true }, ids: o.fleets.flatMap(crew).map((s) => s.id), pitch: o } : null);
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
  if (o.b || o.kind === 'stay') answer(o);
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

// TEMPORARY, for trying the shapes for the sector and the labels for its stars. Each shape starts a new war
const after = <T>(l: readonly T[], x: T) => l[(l.indexOf(x) + 1) % l.length];
const mocks = () => {
  put($('shapes'), `[MOCK: shape, ${shape}]`);
  put($('labels'), `[MOCK: labels, ${labels}]`);
  show(-1);
  showFleets();
};
$('shapes').onclick = () => {
  arrange(after(Object.keys(SHAPES) as ShapeName[], shape));
  newWar();
  mocks();
};
$('labels').onclick = () => {
  arrange(shape, after(LABELS, labels));
  mocks();
};
put($('shapes'), `[MOCK: shape, ${shape}]`);
put($('labels'), `[MOCK: labels, ${labels}]`);
