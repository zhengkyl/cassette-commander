import { $, put } from '../page.ts';
import { C, LAY } from '../settings.ts';
import { ball, showLevel } from './ball.ts';
import { showCall } from './call.ts';
import { lights, speed } from './clock.ts';
import { home } from '../view/camera.ts';
import { flyOut, visit } from '../view/flight.ts';
import { cv } from '../view/stage.ts';
import { alive, G, moving, newWar, type Ship, SHIPS, SQUADS } from '../war/fleets.ts';
import { type Body, BODY, isStar, PLANETS, type Side } from '../war/galaxy.ts';
import { chosen, placeName, span, stamp, title } from '../war/names.ts';

// what is selected, bottom left
const doing = (l: Ship[]) => {
  const m = l.find(moving),
    b = l[0].loc.b;
  return m ? 'To ' + placeName(m.loc) + ', ' + span(m.mv.t1 - G.t) : (b && G.fights[b] ? 'Fighting at ' : 'At ') + placeName(l[0].loc);
};

const holding = (b: Body) => {
  if (!isStar(b)) return { us: 'Yours', them: 'Enemy', '': 'Unclaimed' }[G.own[b.id]];
  const w = PLANETS.filter((p) => p.star === b.star),
    n = (x: Side) => w.filter((p) => G.own[p.id] === x).length;
  return w.length + ' worlds, ' + n('us') + ' yours, ' + n('them') + ' enemy';
};

type Row = [name: string, ships: Ship[]];
let shown = '';
export const panel = () => {
  const l = chosen(),
    b = G.look && BODY[G.look];
  $('sel').hidden = !b && !l.length;
  if ($('sel').hidden) return;
  $('sname').style.color = $('hulls').style.color = b ? C.names : C[l[0].side];
  put($('sname'), b ? b.name : title(l));
  put($('sline'), b ? holding(b) : doing(l));
  // a fleet lists its squadrons, a squadron its ships
  const squads = [...new Set(l.map((s) => s.squad))],
    rows =
      squads.length > 1
        ? squads.map((q): Row => [SQUADS[q], l.filter((s) => s.squad === q)])
        : l.map((s): Row => [l.length > 1 ? SHIPS[s.id] : 'Hull', [s]]);
  const key = rows.map(([n, m]) => n + m.map((s) => s.id)).join();
  if (key !== shown) $('hulls').innerHTML = rows.map(([n, m]) => `<span>${n}</span><i>${'<b></b>'.repeat(m.length)}</i>`).join('');
  shown = key;
  const bars = $('hulls').querySelectorAll('b');
  rows.flatMap((x) => x[1]).forEach((s, i) => bars[i].style.setProperty('--h', Math.round(s.hull) + '%'));
};
$('c0').onclick = flyOut;
$('c1').onclick = () => {
  const { s } = home();
  if (s) visit(s.id);
};
$('c2').onclick = () => {
  const { p } = home();
  if (p) visit(p.id);
};
$('fight').onclick = () => {
  const id = Object.keys(G.fights)[0];
  if (id) visit(id);
};

export const hud = () => {
  const { s, p } = home(),
    id = Object.keys(G.fights)[0];
  put($('time'), stamp(G.t));
  lights();
  showLevel();
  showCall();
  panel();
  $('c1').hidden = !s;
  $('c2').hidden = !p;
  $('fight').hidden = !id;
  ball.hidden = !LAY.horizon;
  if (s) put($('c1'), '/ ' + s.name);
  if (p) put($('c2'), '/ ' + p.name.split(' ').pop());
  if (id) put($('fight'), 'Battle at ' + BODY[id].name);
  ['c0', 'c1', 'c2'].forEach((c, i) => $(c).classList.toggle('on', i === (p ? 2 : s ? 1 : 0)));
};

export const ended = () => {
  $('end').hidden = !G.over;
  if (!G.over) return;
  const won = G.over === 'won',
    left = G.ships.some((s) => s.side === (won ? 'them' : 'us') && alive(s));
  put($('eh'), won ? 'You won the war' : 'You lost the war');
  put(
    $('ep'),
    stamp(G.t) +
      '. ' +
      PLANETS.filter((p) => G.own[p.id] === 'us').length +
      ' of ' +
      PLANETS.length +
      ' worlds are yours. ' +
      (left ? '' : won ? 'No enemy ship is left.' : 'None of your ships are left.'),
  );
  $('again').focus();
};
$('again').onclick = () => {
  newWar();
  $('end').hidden = true;
  speed(G.sp);
  flyOut();
  cv.focus();
};
