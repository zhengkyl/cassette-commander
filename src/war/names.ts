// ---------- names for whatever a dot stands for
import { fill, TEXT } from '../text.ts';
import { alive, FLEETS, G, type Loc, moving, type Ship, SHIPS, SQUADS } from './fleets.ts';
import { BODY, nearest, STARS } from './galaxy.ts';

const { ships, time, places, selection } = TEXT;
export const title = (list: Ship[]) => {
  const fl = [...new Set(list.map((s) => s.fleet))];
  if (fl.length > 2) return fill(ships.fleets, { count: fl.length });
  if (fl.length === 2) return fill(ships.twoFleets, { first: FLEETS[fl[0]].name, second: FLEETS[fl[1]].name });
  const all = G.ships.filter((s) => s.fleet === fl[0] && alive(s));
  if (all.length === list.length && list.length) return FLEETS[fl[0]].name;
  if (list.length === 1) return SHIPS[list[0].id];
  const sq = [...new Set(list.map((s) => s.squad))];
  if (sq.length === 1 && G.ships.filter((s) => s.squad === sq[0] && alive(s)).length === list.length)
    return fill(ships.squadron, { name: SQUADS[sq[0]] });
  return fill(ships.some, { fleet: FLEETS[fl[0]].name, count: list.length });
};

export const chosen = () => G.sel.map((i) => G.ships[i]).filter(alive);
export const span = (h: number) => {
  h = Math.max(0, h);
  const d = Math.floor(h / 24),
    r = Math.floor(h % 24),
    m = Math.floor((h * 6) % 6) * 10;
  if (d) return fill(time.days, { d, h: r });
  if (r) return fill(h < 6 && m ? time.hoursMinutes : time.hours, { h: r, m });
  return fill(time.minutes, { m: Math.max(10, m) });
};

export const stamp = (t: number) =>
  fill(time.date, {
    day: 1 + Math.floor(t / 24),
    hour: String(Math.floor(t % 24)).padStart(2, '0'),
    minute: Math.floor((t * 6) % 6) + '0',
  });
export const placeName = (loc: Loc) => {
  if (loc.b) return BODY[loc.b].name;
  const [s, d] = nearest(STARS, loc.p, 0);
  return d < 2.5 ? fill(places.near, { star: s.name }) : places.deep;
};

// where they are, or are going
export const doing = (l: Ship[]) => {
  const m = l.find(moving),
    { loc } = m ?? l[0],
    say = m ? selection.going : loc.b && G.fights[loc.b] ? selection.fighting : selection.at;
  return fill(say, { place: placeName(loc), time: m ? span(m.mv.t1 - G.t) : '' });
};
