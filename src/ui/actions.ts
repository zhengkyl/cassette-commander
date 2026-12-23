// ---------- what you can tell the selected ships to do. PROTOTYPE: three ways to show it, switched at the top right
import { $ } from '../page.ts';
import { gunners, setGunners } from './drag.ts';
import { onScreen, see, selected, spotOf } from '../view/camera.ts';
import { groups } from '../view/marks.ts';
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
const WAYS = { list: '[List]', line: '[Line]', ring: '[Ring]' };
type Way = keyof typeof WAYS;
let way: Way = 'list',
  ring = false,
  hot: Name | null = null,
  shown = '';

const box = $('acts');
const ours = () => (chosen()[0]?.side === 'us' ? chosen() : []);

export const act = (name: Name) => {
  const l = ours(),
    a: Action = ACTIONS[name];
  closeRing();
  if (!actionsFor(l).some(([n]) => n === name) || !a.can(l)) return;
  if (a.run) a.run(l);
  else setGunners(l.map((s) => s.id));
  redraw();
};

export const actKey = (key: string) => {
  const name = (Object.keys(TEXT) as Name[]).find((n) => TEXT[n][0] === key);
  if (name) act(name);
  return !!name;
};

// each action keeps its own place on the ring, so a flick in one direction always means the same thing
const RADIUS = 74,
  SLOTS: Name[] = ['stop', 'target', 'burn', 'gather', 'withdraw'];
const angle = (n: Name) => (SLOTS.indexOf(n) / SLOTS.length - 0.25) * Math.PI * 2;

export const ringMode = () => way === 'ring';
export const openRing = () => {
  ring = true;
  redraw();
};
export const closeRing = () => {
  ring = false;
  hot = null;
};

// where the last selected dot is
const spot = () => {
  const at = selected(),
    q = at && see(spotOf(at));
  return at?.ships && onScreen(q) ? groups.find((d) => d.ids.some((i) => at.ships!.includes(i))) : undefined;
};

// still pressing: the pointer's direction from the dot picks an action
export const heldRing = (x: number, y: number) => {
  const c = spot(),
    names = actionsFor(ours()).map(([n]) => n);
  if (!c) return;
  const a = Math.atan2(y - c.y, x - c.x),
    off = (n: Name) => Math.abs(Math.atan2(Math.sin(angle(n) - a), Math.cos(angle(n) - a)));
  const best = names.sort((p, q) => off(p) - off(q))[0];
  hot = Math.hypot(x - c.x, y - c.y) > 26 && off(best) < Math.PI / SLOTS.length ? best : null;
  redraw();
};

// letting go in the middle leaves the ring open to click on
export const releaseRing = () => {
  if (hot) act(hot);
};

export const showActions = () => {
  const l = ours(),
    at = way === 'list' ? null : spot(),
    list = actionsFor(l);
  box.hidden = !l.length || !!gunners || (way !== 'list' && !at) || (way === 'ring' && !ring);
  if (box.hidden) {
    if (!l.length) closeRing();
    return;
  }
  const key = way + list.map(([n]) => n);
  if (key !== shown) {
    box.className = way;
    box.innerHTML = list
      .map(([n]) => `<button type="button" data-a="${n}"><kbd>${TEXT[n][0].toUpperCase()}</kbd>${TEXT[n][1]}</button>`)
      .join('');
    shown = key;
  }
  for (const [n, a] of list) {
    const b = box.querySelector<HTMLButtonElement>(`[data-a=${n}]`)!;
    b.disabled = !a.can(l);
    if (a.on) b.setAttribute('aria-pressed', String(a.on(l)));
    b.classList.toggle('hot', hot === n);
    b.style.transform =
      way === 'ring' ? `translate(-50%, -50%) translate(${Math.cos(angle(n)) * RADIUS}px, ${Math.sin(angle(n)) * RADIUS}px)` : '';
  }
  box.style.transform = at ? `translate(${at.x}px, ${at.y}px)` : '';
};
box.addEventListener('click', (e) => {
  const b = (e.target as Element).closest('button');
  if (b) act(b.dataset.a as Name);
});

const ways = $('ways');
ways.innerHTML = Object.entries(WAYS)
  .map(([w, name]) => `<button type="button" data-w="${w}" aria-pressed="${w === way}">${name}</button>`)
  .join('');
ways.addEventListener('click', (e) => {
  const b = (e.target as Element).closest('button');
  if (!b) return;
  way = b.dataset.w as Way;
  closeRing();
  for (const x of ways.children) x.setAttribute('aria-pressed', String(x === b));
  $(way === 'list' ? 'sel' : 'over').append(box);
  redraw();
});
