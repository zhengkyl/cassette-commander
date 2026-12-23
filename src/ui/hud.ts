import { $, put } from '../page.ts';
import { C, LAY } from '../settings.ts';
import { fill, TEXT } from '../text.ts';
import { ball, showLevel } from './ball.ts';
import { showFleets } from './windows.ts';
import { lights, speed } from './clock.ts';
import { hulls } from './hulls.ts';
import { home } from '../view/camera.ts';
import { flyOut, visit } from '../view/flight.ts';
import { cv } from '../view/stage.ts';
import { alive, G, newWar } from '../war/fleets.ts';
import { type Body, BODY, isStar, PLANETS, type Side } from '../war/galaxy.ts';
import { contested, holds } from '../war/front.ts';
import { type Sector, sectorOf, SECTORS } from '../war/milkyway.ts';
import { chosen, doing, stamp, title } from '../war/names.ts';

const { selection, places, end, galaxy } = TEXT;

// what is selected, bottom left
const holding = (b: Body) => {
  if (!isStar(b)) return { us: selection.yours, them: selection.enemy, '': selection.unclaimed }[G.own[b.id]];
  const w = PLANETS.filter((p) => p.star === b.star),
    n = (x: Side) => w.filter((p) => G.own[p.id] === x).length;
  return fill(selection.system, { total: w.length, yours: n('us'), enemy: n('them') });
};

const held = ({ i }: Sector) => {
  const p = G.front.posts[i],
    who = holds(p);
  return who === 'mixed' ? fill(galaxy.mixed, { share: Math.round(p.ours * 100) }) : galaxy[who || 'free'];
};

// how the fleets there stand
const standing = ({ i }: Sector) => {
  const p = G.front.posts[i],
    count = fill(galaxy.fleets, { yours: p.us, enemy: p.them });
  return p.us && p.them && contested(p) ? count + ' ' + galaxy.edge[String(p.edge) as keyof typeof galaxy.edge] : count;
};

export const panel = () => {
  const l = chosen(),
    sector = sectorOf(G.look),
    b = sector ?? (G.look && BODY[G.look]);
  $('sel').hidden = !b && !l.length;
  if ($('sel').hidden) return;
  $('sname').style.color = $('hulls').style.color = b ? C.names : C[l[0].side];
  put($('sname'), b ? b.name : title(l));
  put($('sline'), sector ? held(sector) : b ? holding(b as Body) : doing(l));
  hulls($('hulls'), l);
  // what an enemy fleet is up to, so that you can answer it
  const spied = l.length > 0 && l.every((s) => s.side === 'them' && s.fleet === l[0].fleet);
  $('splan').hidden = !spied && !sector;
  if (sector) put($('splan'), standing(sector));
  if (spied) put($('splan'), TEXT.strategies[G.plans[l[0].fleet].kind]);
};
$('cg').onclick = flyOut;
$('c0').onclick = () => {
  const { g } = home();
  if (g) visit(g.id);
};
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
  const { g, s, p } = home(),
    id = Object.keys(G.fights)[0];
  put($('time'), stamp(G.t));
  lights();
  showLevel();
  showFleets();
  panel();
  $('views').hidden = !!g;
  $('c0').hidden = !g;
  $('c1').hidden = !s;
  $('c2').hidden = !p;
  $('fight').hidden = !id;
  ball.hidden = !LAY.horizon;
  if (g) put($('c0'), '/ ' + g.name);
  if (s) put($('c1'), '/ ' + s.name);
  if (p) put($('c2'), '/ ' + p.short);
  if (id) put($('fight'), fill(places.battle, { place: BODY[id].name }));
  ['cg', 'c0', 'c1', 'c2'].forEach((c, i) => $(c).classList.toggle('on', i === (p ? 3 : s ? 2 : g ? 1 : 0)));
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
  visit(SECTORS[0].id);
  cv.focus();
};
