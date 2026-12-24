// ---------- supply. Stars near each other are linked while the same side holds them, back to that side's home star. A fleet there,
// or one star further on, is in supply. Anywhere else it is cut off, and gets weaker by the day
import { len, sub } from '../maths.ts';
import { alive, G, type Ship } from './fleets.ts';
import { BODY, PLANETS, type Side, STARS } from './galaxy.ts';

export const HOME: Record<Side, number> = { us: 0, them: 11 };
export const other = (side: Side): Side => (side === 'us' ? 'them' : 'us');
export const starOf = (b: string) => BODY[b].star;
export const WORLDS = STARS.map(({ star }) => PLANETS.filter((p) => p.star === star));

const FAR = 14.5; // how long a link can be
// each link, and how long it is
export const LINKED = STARS.flatMap((a, i) =>
  STARS.slice(i + 1).map((b, k): [number, number, number] => [i, i + 1 + k, len(sub(a.at, b.at))]),
).filter(([, , d]) => d < FAR);
const NEXT = STARS.map((_, i) => LINKED.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : [])));

const count = (star: number, side: Side) => WORLDS[star].filter((p) => G.own[p.id] === side).length;
export const holder = (star: number): Side | '' => {
  const d = count(star, 'us') - count(star, 'them');
  return d > 0 ? 'us' : d < 0 ? 'them' : '';
};

// where each side has ships, not counting those under way
const manned = () => {
  const at: Record<Side, Set<number>> = { us: new Set(), them: new Set() };
  for (const s of G.ships) if (alive(s) && !s.mv && s.loc.b) at[s.side].add(starOf(s.loc.b));
  return at;
};

export type Lines = Set<number>;
// the stars a side is linked to. A star with the enemy's ships and none of its own passes nothing on, except home, which has to
// be taken. `lost` and `won` are stars to imagine it without, or with
export const linesOf = (side: Side, { lost, won }: { lost?: number; won?: number } = {}): Lines => {
  const at = manned(),
    foe = other(side),
    open = (i: number) =>
      i !== lost &&
      (i === won ||
        (i === HOME[side] ? holder(i) !== foe && count(i, side) > 0 : holder(i) === side && (at[side].has(i) || !at[foe].has(i)))),
    found: Lines = new Set(open(HOME[side]) ? [HOME[side]] : []);
  for (const i of found) for (const j of NEXT[i]) if (open(j)) found.add(j); // a set goes on to what is added meanwhile
  return found;
};
// next to its lines, or at home, where a side can always fight on
export const inReach = (side: Side, lines: Lines, star: number) =>
  star === HOME[side] || lines.has(star) || NEXT[star].some((i) => lines.has(i));

// a ship somewhere supply does not reach. Under way it lives on what it carries
export const cutOff = (s: Ship, lines = linesOf(s.side)) => !s.mv && !!s.loc.b && !inReach(s.side, lines, starOf(s.loc.b));
