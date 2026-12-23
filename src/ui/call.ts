// ---------- a fleet's commander on camera, asking what to do next
import NAMES from '../../names.json' with { type: 'json' };
import { $, put } from '../page.ts';
import { setPlan } from './drag.ts';
import { act, cast } from './face.ts';
import { hulls } from './hulls.ts';
import { flyShips } from '../view/flight.ts';
import { redraw } from '../view/stage.ts';
import { answer, call, type Choice, choices, type Kind } from '../war/calls.ts';
import { alive, FLEETS, G } from '../war/fleets.ts';
import { BODY } from '../war/galaxy.ts';
import { span, stamp } from '../war/names.ts';

const TEXT: Record<Kind, string> = NAMES.answers;

const list = $('choices');
let fleet = -1,
  step = 0,
  offers: Choice[] = [],
  shown = '';
const crew = () => G.ships.filter((s) => s.fleet === fleet && alive(s));

// moves at the slow pace of the rest of the interface, like a poor video link
export const showCall = () => {
  G.calls = G.calls.filter((f) => G.ships.some((s) => s.fleet === f && alive(s)));
  const next = G.over ? -1 : (G.calls[0] ?? -1);
  if (next !== fleet) {
    fleet = next;
    step = 0;
    if (fleet >= 0) cast(NAMES.fleets.yours[fleet].face);
    shown = '';
    setPlan(null);
    redraw();
  }
  $('call').hidden = fleet < 0;
  if (fleet < 0) return;
  act(step++);
  put($('cname'), FLEETS[fleet].name);
  put($('cwhen'), stamp(G.t));
  hulls($('chulls'), crew());
  put($('cwho'), NAMES.fleets.yours[fleet].commander);
  put($('csays'), NAMES.fleets.yours[fleet].says);
  offers = choices(fleet);
  const key = offers.map((o) => o.kind + o.b).join();
  if (key !== shown) {
    setPlan(null);
    list.innerHTML = offers
      .map(
        (o, i) =>
          `<button type="button" data-i="${i}"><span>${TEXT[o.kind]} ${o.kind !== 'stay' && o.b ? BODY[o.b].name : ''}</span><i></i><b></b></button>`,
      )
      .join('');
  }
  shown = key;
  offers.forEach((o, i) => {
    const b = list.children[i];
    put(b.querySelector('i')!, o.h ? span(o.h) : '');
    put(b.querySelector('b')!, o.foes ? String(o.foes) : '');
  });
};

const offer = (e: Event) => offers[Number((e.target as Element).closest('button')?.dataset.i ?? -1)];
// pointing at a choice shows its course on the map
const preview = (e: Event) => {
  const o = offer(e);
  setPlan(o?.b && o.kind !== 'stay' ? { to: { b: o.b, p: [0, 0, 0], hit: true }, ids: crew().map((s) => s.id) } : null);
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
  answer(fleet, o);
  showCall();
  redraw();
});
$('feed').onclick = () => flyShips(crew());

// TEMPORARY, for trying the call without waiting for a fleet to take a world
$('mock').onclick = () => {
  const f = [0, 1, 2].find((x) => !G.calls.includes(x) && G.ships.some((s) => s.fleet === x && alive(s) && !s.mv));
  if (f !== undefined) call(f);
  showCall();
  redraw();
};
