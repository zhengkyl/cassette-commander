// ---------- how badly hit ships are, as bars. A fleet lists its squadrons, a squadron its ships
import { safe, TEXT } from '../text.ts';
import { type Ship, SHIPS, SQUADS } from '../war/fleets.ts';

type Row = [name: string, ships: Ship[]];

export const hulls = (box: HTMLElement, l: Ship[]) => {
  const squads = [...new Set(l.map((s) => s.squad))],
    rows =
      squads.length > 1
        ? squads.map((q): Row => [SQUADS[q], l.filter((s) => s.squad === q)])
        : l.map((s): Row => [l.length > 1 ? SHIPS[s.id] : TEXT.ships.hull, [s]]);
  const key = l.map((s) => s.id).join();
  if (key !== box.dataset.key) box.innerHTML = rows.map(([n, m]) => `<span>${safe(n)}</span><i>${'<b></b>'.repeat(m.length)}</i>`).join('');
  box.dataset.key = key;
  const bars = box.querySelectorAll('b');
  rows.flatMap((x) => x[1]).forEach((s, i) => bars[i].style.setProperty('--h', Math.round(s.hull) + '%'));
};
