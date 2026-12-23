import { $, put } from '../page.ts';
import { C, LAY } from '../settings.ts';
import { fill, TEXT } from '../text.ts';
import { ball, showLevel } from './ball.ts';
import { showCall } from './call.ts';
import { lights, speed } from './clock.ts';
import { hulls } from './hulls.ts';
import { home } from '../view/camera.ts';
import { flyOut, visit } from '../view/flight.ts';
import { cv } from '../view/stage.ts';
import { alive, G, moving, newWar, type Ship } from '../war/fleets.ts';
import { type Body, BODY, isStar, PLANETS, type Side } from '../war/galaxy.ts';
import { chosen, placeName, span, stamp, title } from '../war/names.ts';

const { selection, places, end } = TEXT;

// what is selected, bottom left
const doing = (l: Ship[]) => {
  const m = l.find(moving),
    { loc } = m ?? l[0],
    say = m ? selection.going : loc.b && G.fights[loc.b] ? selection.fighting : selection.at;
  return fill(say, { place: placeName(loc), time: m ? span(m.mv.t1 - G.t) : '' });
};

const holding = (b: Body) => {
  if (!isStar(b)) return { us: selection.yours, them: selection.enemy, '': selection.unclaimed }[G.own[b.id]];
  const w = PLANETS.filter((p) => p.star === b.star),
    n = (x: Side) => w.filter((p) => G.own[p.id] === x).length;
  return fill(selection.system, { total: w.length, yours: n('us'), enemy: n('them') });
};

export const panel = () => {
  const l = chosen(),
    b = G.look && BODY[G.look];
  $('sel').hidden = !b && !l.length;
  if ($('sel').hidden) return;
  $('sname').style.color = $('hulls').style.color = b ? C.names : C[l[0].side];
  put($('sname'), b ? b.name : title(l));
  put($('sline'), b ? holding(b) : doing(l));
  hulls($('hulls'), l);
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
  if (p) put($('c2'), '/ ' + p.short);
  if (id) put($('fight'), fill(places.battle, { place: BODY[id].name }));
  ['c0', 'c1', 'c2'].forEach((c, i) => $(c).classList.toggle('on', i === (p ? 2 : s ? 1 : 0)));
};

export const ended = () => {
  $('end').hidden = !G.over;
  if (!G.over) return;
  const won = G.over === 'won',
    left = G.ships.some((s) => s.side === (won ? 'them' : 'us') && alive(s));
  put($('eh'), won ? end.won : end.lost);
  const score = fill(end.score, {
    date: stamp(G.t),
    yours: PLANETS.filter((p) => G.own[p.id] === 'us').length,
    total: PLANETS.length,
  });
  put($('ep'), score + (left ? '' : ' ' + (won ? end.noEnemy : end.noneLeft)));
  $('again').focus();
};
$('again').onclick = () => {
  newWar();
  $('end').hidden = true;
  speed(G.sp);
  flyOut();
  cv.focus();
};
