// ---------- a fleet's commander on camera, asking what to do next
import { $, put, still } from '../page.ts';
import { setPlan } from './drag.ts';
import { drawFace, LOOKS } from './face.ts';
import { flyShips } from '../view/flight.ts';
import { redraw } from '../view/stage.ts';
import { answer, call, type Choice, choices, type Kind } from '../war/calls.ts';
import { alive, FLEETS, G } from '../war/fleets.ts';
import { BODY } from '../war/galaxy.ts';
import { span } from '../war/names.ts';

// PLACEHOLDER text, for the owner to write
const TEXT: Record<Kind, string> = { claim: '[Claim]', attack: '[Attack]', defend: '[Defend]', stay: '[Stay]' };
const NAMES = ['[PLACEHOLDER: name 1]', '[PLACEHOLDER: name 2]', '[PLACEHOLDER: name 3]'];
const LINE = '[PLACEHOLDER: what the commander says]';

const cam = $<HTMLCanvasElement>('cam'),
  list = $('choices'),
  g = cam.getContext('2d')!,
  TALK = 3; // seconds
let fleet = -1,
  since = 0,
  offers: Choice[] = [],
  shown = '';
const crew = () => G.ships.filter((s) => s.fleet === fleet && alive(s));

const film = () => {
  const W = cam.clientWidth,
    H = cam.clientHeight,
    r = devicePixelRatio || 1,
    s = still.matches ? TALK + 1 : (performance.now() - since) / 1000;
  if (cam.width !== W * r) {
    cam.width = W * r;
    cam.height = H * r;
  }
  g.setTransform(r, 0, 0, r, 0, 0);
  drawFace(g, W, H, LOOKS[fleet], {
    yaw: -0.2 + 0.09 * Math.sin(s * 0.7),
    tip: 0.05 + 0.03 * Math.sin(s * 1.1),
    blink: s % 4.1 > 3.9 ? 1 : 0,
    talk: s < TALK ? Math.abs(Math.sin(s * 9) * Math.sin(s * 3.7)) : 0,
  });
};

// drawn at the slow pace of the rest of the interface, like a poor video link
export const showCall = () => {
  G.calls = G.calls.filter((f) => G.ships.some((s) => s.fleet === f && alive(s)));
  const next = G.over ? -1 : (G.calls[0] ?? -1);
  if (next !== fleet) {
    fleet = next;
    since = performance.now();
    shown = '';
    setPlan(null);
    redraw();
  }
  $('call').hidden = fleet < 0;
  if (fleet < 0) return;
  film();
  put($('cname'), FLEETS[fleet].name);
  put($('cwho'), NAMES[fleet]);
  put($('csays'), LINE);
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
