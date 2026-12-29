import { $, put } from '../page.ts';
import { C, LAY } from '../settings.ts';
import { fill, TEXT } from '../text.ts';
import { ball, showLevel } from './ball.ts';
import { lights, showSpeed } from './clock.ts';
import { doing } from './orders.ts';
import { center } from './selection.ts';
import { showOrder } from './sentence.ts';
import { cam, close, home, mapped } from '../view/camera.ts';
import { flyMap, flyOut, visit } from '../view/flight.ts';
import { cv, redraw } from '../view/stage.ts';
import { SHAPES } from '../war/fleets.ts';
import { BODY, isGate, isStar, PLANETS, STARS } from '../war/galaxy.ts';
import { sectorOf, SECTORS } from '../war/milkyway.ts';
import { stamp } from '../war/names.ts';
import { type Fleet, isField, type Shape, type World } from '../war/space.ts';
import { band, combine } from '../war/systems.ts';
import { battles, chosen, fleetBy, G, held, living, newWar, ownerOf, worldBy } from '../war/war.ts';

// ---------- what is selected, bottom left
const names = (l: Fleet[]) => (l.length > 1 ? fill(TEXT.fleets.some, { first: l[0].name, more: l.length - 1 }) : l[0].name);
const T = TEXT.selection,
  whose = { us: T.yours, them: T.enemy, '': T.unclaimed };
// what there is to say about a star, a planet or a sector
const about = (id: string): [name: string, line: string] => {
  const b = BODY[id];
  if (!b) return [sectorOf(id)?.name ?? worldBy(id)?.name ?? '', ''];
  if (isGate(b)) return [b.name, ''];
  if (!isStar(b)) return [b.name, whose[ownerOf(id) as keyof typeof whose]];
  const own = PLANETS.filter((p) => p.star === b.star).map((p) => ownerOf(p.id)),
    many = (side: string) => own.filter((o) => o === side).length;
  return [b.name, fill(T.system, { total: own.length, yours: many('us'), enemy: many('them') })];
};

type Row = [name: string, hulls: number[]];
let shown = '';
const panel = () => {
  const foe = G.look ? fleetBy(G.look) : undefined,
    l = foe ? [foe] : chosen();
  $('sel').hidden = !l.length && !G.look;
  if ($('sel').hidden) return;
  const [name, line] = l.length ? [names(l), l.length > 1 && band(l[0]).length < l.length ? '' : doing(l[0])] : about(G.look!),
    // up close a fleet lists its ships, and several fleets are one line each
    rows: Row[] = close() < 0.5 ? [] : l.length > 1 ? l.map((f) => [f.name, f.ships.map((s) => s.hp / s.max)]) : (l[0]?.ships ?? []).map((s) => [s.name, [s.hp / s.max]]),
    key = rows.map(([n, m]) => n + m.length).join();
  $('sname').style.color = $('hulls').style.color = l.length ? C[l[0].side] : C.names;
  put($('sname'), name);
  put($('sline'), line);
  if (key !== shown)
    $('hulls').replaceChildren(
      ...rows.flatMap(([n, m]) => {
        const [span, i] = ['span', 'i'].map((t) => document.createElement(t));
        span.textContent = n;
        i.append(...m.map(() => document.createElement('b')));
        return [span, i];
      }),
    );
  shown = key;
  const bars = $('hulls').querySelectorAll('b');
  rows.flatMap((r) => r[1]).forEach((h, i) => bars[i].style.setProperty('--h', Math.round(h * 100) + '%'));
  acts(foe ? [] : l);
};
// what you can do with what is selected, apart from sending it
interface Act {
  name: string;
  on?: boolean;
  set: () => void;
}
const acts = (l: Fleet[]) => {
  const z = close() > 0.5 && home().p?.field,
    list: Act[] = [
      { name: T.center, on: !!cam.centered, set: () => center(!cam.centered) },
      ...(l.length && l.every((f) => isField(f.in) && f.in === z)
        ? (Object.keys(SHAPES) as Shape[]).map((k) => ({
            name: TEXT.fleets.shapes[k],
            on: l.every((f) => f.shape === k),
            set: () => l.forEach((f) => (f.shape = k)),
          }))
        : []),
      ...(l.length > 1
        ? [
            band(l[0]).length === l.length
              ? { name: TEXT.fleets.split, set: () => l.forEach((f) => (f.team = null)) }
              : { name: TEXT.fleets.combine, set: () => combine(l) },
          ]
        : []),
    ],
    el = $('acts');
  if (el.children.length !== list.length)
    el.replaceChildren(...list.map(() => Object.assign(document.createElement('button'), { type: 'button' })));
  list.forEach(({ name, on, set }, i) => {
    const b = el.children[i] as HTMLButtonElement;
    put(b, name);
    if (on === undefined) b.removeAttribute('aria-pressed');
    else b.setAttribute('aria-pressed', String(on));
    b.onclick = () => {
      set();
      hud();
      redraw();
    };
  });
};

// ---------- where you are, and the date
$('cg').onclick = flyOut;
$('flat').onclick = flyMap;
(['g', 's', 'p'] as const).forEach((k, i) => {
  $('c' + i).onclick = () => {
    const at = home()[k];
    if (at) visit(at.id);
  };
});
$('fight').onclick = () => {
  const [b] = battles();
  if (b) visit(b.id);
};
const fullName = (b: World) => (b.kind === 'clash' ? b.name : `${STARS[b.field.of.star].code} ${b.name}`);

export const hud = () => {
  const { g, s, p } = home(),
    [fight] = battles();
  put($('time'), stamp(G.t));
  showSpeed();
  lights();
  showLevel();
  panel();
  showOrder();
  [g, s, p].forEach((at, i) => {
    $('c' + i).hidden = !at;
    if (at) put($('c' + i), '/ ' + at.name);
  });
  // and what there is to say about it, unless that is selected and says so already
  const here = p ?? s;
  put($('here'), here && here.id !== G.look ? about(here.id)[1] : '');
  $('fight').hidden = !fight;
  if (fight) put($('fight'), fill(TEXT.places.battle, { place: fullName(fight) }));
  $('flat').hidden = !!g;
  $('flat').setAttribute('aria-pressed', String(mapped() > 0.5));
  ball.hidden = !LAY.horizon;
  ['cg', 'c0', 'c1', 'c2'].forEach((c, i) => $(c).classList.toggle('on', i === (p ? 3 : s ? 2 : g ? 1 : 0)));
};

export const ended = () => {
  $('end').hidden = !G.over;
  if (!G.over) return;
  const won = G.over === 'won',
    T = TEXT.end,
    left = living(won ? 'them' : 'us').length;
  put($('eh'), T[G.over]);
  put(
    $('ep'),
    [fill(T.score, { date: stamp(G.t), yours: held('us'), total: PLANETS.length }), left ? '' : won ? T.noEnemy : T.noneLeft].join(' ').trim(),
  );
  $('again').focus();
};
$('again').onclick = () => {
  newWar();
  $('end').hidden = true;
  visit(SECTORS[0].id);
  cv.focus();
};
