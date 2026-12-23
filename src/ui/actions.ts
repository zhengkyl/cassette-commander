// ---------- what you can tell the selected ships to do, listed under their hulls. Each has a key
import { $ } from '../page.ts';
import { gunners, setGunners } from './drag.ts';
import { redraw } from '../view/stage.ts';
import { type Action, ACTIONS, actionsFor, type Name } from '../war/actions.ts';
import { chosen } from '../war/names.ts';

// PLACEHOLDER names, for the owner to write
const TEXT: Record<Name, [key: string, name: string]> = {
  stop: ['s', '[Stop]'],
  withdraw: ['w', '[Withdraw]'],
  gather: ['g', '[Gather]'],
  target: ['t', '[Target]'],
  burn: ['b', '[Burn]'],
};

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
  const name = (Object.keys(TEXT) as Name[]).find((n) => TEXT[n][0] === key);
  if (name) act(name);
};

let shown = '';
export const showActions = () => {
  const l = ours(),
    list = l.length ? actionsFor(l) : [],
    key = list.map(([n]) => n).join();
  box.hidden = !l.length || !!gunners;
  if (key !== shown)
    box.innerHTML = list
      .map(([n]) => `<button type="button" data-a="${n}"><kbd>${TEXT[n][0].toUpperCase()}</kbd>${TEXT[n][1]}</button>`)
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
