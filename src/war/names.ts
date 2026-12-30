// ---------- names and times, in words
import { fill, TEXT } from '../text.ts';
import { type Side } from './galaxy.ts';
import { G, living } from './war.ts';

// a new ship gets a name that no ship of its side has now
export const shipName = (side: Side): string => {
  const used = new Set(living(side).flatMap((f) => f.ships.map((s) => s.name))),
    all = TEXT.ships[side];
  for (let n = 1; ; n++)
    for (let i = 0; i < all.length; i++) {
      const name = all[G.names[side]++ % all.length] + (n > 1 ? ' ' + n : '');
      if (!used.has(name)) return name;
    }
};

export const span = (h: number) => {
  const d = Math.floor(Math.max(0, h) / 24),
    r = Math.floor(Math.max(0, h) % 24),
    m = Math.max(d || r ? 0 : 10, Math.floor((h * 6) % 6) * 10);
  return d ? fill(TEXT.time.days, { d, h: r }) : r ? fill(h < 6 && m ? TEXT.time.hoursMinutes : TEXT.time.hours, { h: r, m }) : fill(TEXT.time.minutes, { m });
};
const two = (n: number) => String(Math.floor(n)).padStart(2, '0');
export const stamp = (t: number) => fill(TEXT.time.date, { day: 1 + Math.floor(t / 24), hour: two(t % 24), minute: Math.floor((t * 6) % 6) + '0' });
