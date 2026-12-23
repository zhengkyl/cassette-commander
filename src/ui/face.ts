// ---------- a commander on camera, from three drawings the same width: base, blink and open. The eyes and the mouth are shown
// through two windows, so they can blink and talk at the same time
import { $, still } from '../page.ts';

const FILES = import.meta.glob<string>('../../faces/*.svg', { eager: true, query: '?inline', import: 'default' }),
  file = (who: string, k: string) => FILES[`../../faces/${who}-${k}.svg`],
  img = (id: string) => $<HTMLImageElement>(id);

// each step is one turn of the interface, about a sixth of a second
const MOUTH = [1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 0],
  NODS = [1, 2, 8, 9],
  TALK = 24,
  BLINK = 31; // steps between blinks

export const cast = (who: string) => {
  img('up').src = img('up2').src = file(who, 'base');
  img('shut').src = file(who, 'blink');
  img('open').src = file(who, 'open');
};

export const act = (step: number, talking: boolean) => {
  const n = still.matches ? 0 : step,
    says = talking && n > 0 && n < TALK,
    shut = n % BLINK === BLINK - 1,
    open = says && !!MOUTH[n % MOUTH.length];
  img('up').hidden = shut;
  img('shut').hidden = !shut;
  img('up2').hidden = open;
  img('open').hidden = !open;
  $('head').classList.toggle('nod', says && NODS.includes(n % MOUTH.length));
};
