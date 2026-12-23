// ---------- what you can tell the selected ships to do, listed under their hulls. Each has a key
import { $ } from '../page.ts';
import { safe, TEXT } from '../text.ts';
import { gunners, setGunners } from './drag.ts';
import { home } from '../view/camera.ts';
import { redraw } from '../view/stage.ts';
import { type Action, ACTIONS, actionsFor, type Name } from '../war/actions.ts';
import { chosen } from '../war/names.ts';

const KEYS: Record<Name, string> = { stop: 's', withdraw: 'w', gather: 'g', target: 't', burn: 'b' };

const box = $('acts');
const ours = () => (chosen()[0]?.side === 'us' ? chosen() : []);

const act = (name: Name) => {
  const l = ours(),
    a: Action = ACTIONS[name];
  if (!actionsFor(l).some(([n]) => n === name) || !a.can(l)) return;
  if (a.run) a.run(l);
  else setGunners(l.map((s) => s.id));
  redraw();
};

export const actKey = (key: string) => {
  const name = (Object.keys(KEYS) as Name[]).find((n) => KEYS[n] === key);
  if (name) act(name);
};

let shown = '';
export const showActions = () => {
  const l = ours(),
    list = l.length ? actionsFor(l) : [],
    key = list.map(([n]) => n).join();
  box.hidden = !l.length || !!gunners || !home().s; // out in the sector the keys still work
  if (key !== shown)
    box.innerHTML = list
      .map(([n]) => `<button type="button" data-a="${n}"><kbd>${KEYS[n].toUpperCase()}</kbd>${safe(TEXT.actions[n])}</button>`)
      .join('');
  shown = key;
  for (const [n, a] of list) {
    const b = box.querySelector<HTMLButtonElement>(`[data-a=${n}]`)!;
    b.disabled = !a.can(l);
    if (a.on) b.setAttribute('aria-pressed', String(a.on(l)));
  }
};
box.addEventListener('click', (e) => {
  const b = (e.target as Element).closest('button');
  if (b) act(b.dataset.a as Name);
});
