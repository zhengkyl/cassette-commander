// ---------- names for whatever a dot stands for
import { alive, FLEETS, G, type Loc, type Ship, SQUADS } from './fleets.ts';
import { BODY, nearest, STARS } from './galaxy.ts';

export const title = (list: Ship[]) => {
  const fl = [...new Set(list.map((s) => s.fleet))];
  if (fl.length > 2) return fl.length + ' fleets';
  if (fl.length === 2) return fl.map((f) => FLEETS[f].name.replace(' Fleet', '')).join(' and ') + (list[0].side === 'us' ? ' Fleets' : '');
  const all = G.ships.filter((s) => s.fleet === fl[0] && alive(s));
  if (all.length === list.length && list.length) return FLEETS[fl[0]].name;
  if (list.length === 1) return list[0].name;
  const sq = [...new Set(list.map((s) => s.squad))];
  if (sq.length === 1 && G.ships.filter((s) => s.squad === sq[0] && alive(s)).length === list.length) return SQUADS[sq[0]] + ' Squadron';
  return FLEETS[fl[0]].name + ', ' + list.length + ' ships';
};

export const chosen = () => G.sel.map((i) => G.ships[i]).filter(alive);
export const span = (h: number) => {
  h = Math.max(0, h);
  const d = Math.floor(h / 24),
    r = Math.floor(h % 24),
    m = Math.floor((h * 6) % 6) * 10;
  return d ? d + ' d ' + r + ' h' : r ? r + ' h' + (h < 6 && m ? ' ' + m + ' m' : '') : Math.max(10, m) + ' m';
};

export const stamp = (t: number) =>
  'Day ' + (1 + Math.floor(t / 24)) + ', ' + String(Math.floor(t % 24)).padStart(2, '0') + ':' + Math.floor((t * 6) % 6) + '0';
export const placeName = (loc: Loc) => {
  if (loc.b) return BODY[loc.b].name;
  const [s, d] = nearest(STARS, loc.p, 0);
  return d < 2.5 ? 'space near ' + s.name : 'deep space';
};
