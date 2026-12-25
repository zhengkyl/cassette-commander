import { $, put } from '../page.ts';
import { C, LAY } from '../settings.ts';
import { fill, TEXT } from '../text.ts';
import { ball, showLevel } from './ball.ts';
import { planName, showFleets, talking, talkTo } from './windows.ts';
import { lights, speed } from './clock.ts';
import { hulls } from './hulls.ts';
import { home, mapped } from '../view/camera.ts';
import { flyMap, flyOut, visit } from '../view/flight.ts';
import { gateName } from '../view/milkyway.ts';
import { cv, redraw } from '../view/stage.ts';
import { alive, G, newWar } from '../war/fleets.ts';
import { type Body, BODY, isStar, PLANETS, type Side } from '../war/galaxy.ts';
import { canDo, contested, crewAt, holds, orderGate, toGo } from '../war/front.ts';
import { linkOf, type Sector, sectorOf, SECTORS } from '../war/milkyway.ts';
import { chosen, doing, span, stamp, title } from '../war/names.ts';
import { holder, HOLDS_OUT } from '../war/groups.ts';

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

// whether a star someone holds is joined to their home, and how long it lasts if not
const supplyLine = (star: number) => {
  const who = holder(star);
  $('splan').hidden = !who;
  const cut = G.cut[star];
  if (who) put($('splan'), cut ? fill(TEXT.supply.cut, { time: span(HOLDS_OUT - (G.t - cut.t0)) }) : TEXT.supply.fed);
};

// how the fleets there stand
const standing = ({ i }: Sector) => {
  const p = G.front.posts[i],
    count = fill(galaxy.fleets, { yours: p.us, enemy: p.them });
  return p.us && p.them && contested(p) ? count + ' ' + galaxy.edge[String(p.edge) as keyof typeof galaxy.edge] : count;
};

// a gate: how it is, and what a fleet of yours could do to it
const gateLine = (link: number) => {
  const gate = G.front.gates[link],
    { gates } = galaxy;
  if (!gate.job) return gate.down ? gates.down : gates.working;
  const h = toGo(G.front, link);
  return h === Infinity ? gates.waiting : fill(gates[gate.job.kind], { time: span(h) });
};
const showGate = (link: number) => {
  const b = $<HTMLButtonElement>('gate');
  b.hidden = link < 0;
  if (link < 0) return;
  const act = canDo(G.front.gates[link]),
    near = crewAt(G.front, link, 'us') > 0;
  b.disabled = act !== 'stop' && !near;
  put(
    b.querySelector('span')!,
    b.disabled ? galaxy.away : fill(galaxy.work[act], { time: act === 'stop' ? '' : span(toGo(G.front, link, act)) }),
  );
};
export const workGate = () => {
  const link = linkOf(G.look);
  if (link < 0) return;
  orderGate(G.front, link, 'us');
  panel();
  redraw();
};
$('gate').onclick = workGate;

// the whole fleet of yours that is selected, or -1
const fleetChosen = () => {
  const l = chosen(),
    f = l[0]?.fleet;
  return l.length && l[0].side === 'us' && l.length === G.ships.filter((s) => s.fleet === f && alive(s)).length ? f : -1;
};
export const meet = () => {
  const f = fleetChosen();
  if (f >= 0) talkTo(f);
};
$('meet').onclick = meet;

export const panel = () => {
  const l = chosen(),
    sector = sectorOf(G.look),
    link = linkOf(G.look),
    b = sector ?? (G.look && BODY[G.look]);
  $('sel').hidden = !b && !l.length && link < 0;
  if ($('sel').hidden) return;
  $('sname').style.color = $('hulls').style.color = l.length ? C[l[0].side] : C.names;
  put($('sname'), link >= 0 ? gateName(link) : b ? b.name : title(l));
  put($('sline'), link >= 0 ? gateLine(link) : sector ? held(sector) : b ? holding(b as Body) : doing(l));
  showGate(link);
  const fleet = fleetChosen();
  $('meet').hidden = fleet < 0;
  hulls($('hulls'), l);
  $('hulls').hidden = !home().s || (fleet >= 0 && fleet === talking()); // out in the sector a fleet is one thing
  // what an enemy fleet is up to, so that you can answer it
  const spied = l.length > 0 && l.every((s) => s.side === 'them' && s.fleet === l[0].fleet);
  $('splan').hidden = !spied && !sector;
  if (sector) put($('splan'), standing(sector));
  if (spied) put($('splan'), planName(G.plans[l[0].fleet]));
  if (b && !sector) supplyLine((b as Body).star);
};
$('cg').onclick = flyOut;
$('flat').onclick = flyMap;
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
  $('c0').hidden = !g;
  $('c1').hidden = !s;
  $('c2').hidden = !p;
  $('fight').hidden = !id;
  $('flat').hidden = !!g;
  $('flat').setAttribute('aria-pressed', String(mapped() > 0.5));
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
