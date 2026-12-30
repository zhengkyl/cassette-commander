import { store, stored } from '../page.ts';
import { hud } from './hud.ts';
import { home, inMiddle, selected } from '../view/camera.ts';
import { bring, center, flyOut, upTo, visit } from '../view/flight.ts';
import { redraw } from '../view/stage.ts';
import { type Fleet } from '../war/space.ts';
import { band } from '../war/systems.ts';
import { G, living } from '../war/war.ts';

// switched on, whatever you select comes to the middle, as near as you are now
export let centering = stored('fleet-centering').on === true;
export const switchCentering = () => {
  centering = !centering;
  store('fleet-centering', { on: centering });
  hud();
};
const changed = () => {
  const id = selected()?.b;
  if (centering && id) bring(id);
  hud();
  redraw();
};
const alone = (f: Fleet) => {
  const ids = band(f).map((o) => o.id);
  return G.sel.length === ids.length && ids.every((i) => G.sel.includes(i));
};
// fleets that stay together are picked together. A click on one that is selected alone lets go of it
export const pick = (f: Fleet, more?: boolean) => {
  const ids = band(f).map((o) => o.id);
  if (more) G.sel = ids.every((i) => G.sel.includes(i)) ? G.sel.filter((i) => !ids.includes(i)) : [...new Set([...G.sel, ...ids])];
  else G.sel = alone(f) ? [] : ids;
  G.look = null;
  changed();
};
export const look = (id: string | null) => {
  G.sel = [];
  G.look = id;
  changed();
};

// your fleets, with those that stay together as one
export const groups = () => living('us').filter((f) => band(f)[0] === f);
export const nextFleet = () => {
  const list = groups(),
    f = list[(list.findIndex((f) => G.sel.includes(f.id)) + 1) % list.length];
  if (!f) return;
  G.sel = band(f).map((o) => o.id);
  G.look = null;
  changed();
  visit('f' + f.id);
};

// what is selected, or else the planet, system or cluster you are in
const there = () => {
  const { g, s, p } = home();
  return selected()?.b ?? (p || s || g)?.id;
};
const goThere = () => {
  const id = there();
  if (id) visit(id);
  else flyOut();
};
// It only ever goes in: first the selection comes to the middle, and then the view goes up to it. So twice ends up there wherever you were
export const focus = () => {
  const id = there();
  if (selected() && !inMiddle(id!)) center(id!);
  else if (!id || !inMiddle(id) || !upTo(id)) goThere();
};
// the same number again goes there
export const nthFleet = (n: number, more: boolean) => {
  const f = groups()[n - 1];
  if (!f) return;
  if (alone(f) && !more) goThere();
  else pick(f, more);
};
