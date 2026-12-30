import { hud } from './hud.ts';
import { cam, home, selected } from '../view/camera.ts';
import { flyOut, goTo, visit } from '../view/flight.ts';
import { redraw } from '../view/stage.ts';
import { type Fleet } from '../war/space.ts';
import { band } from '../war/systems.ts';
import { G, living } from '../war/war.ts';

// switched on, whatever is selected stays in the middle of the screen, as near as you are now
export const center = (on: boolean) => {
  const pick = selected();
  cam.centered = on && !!pick;
  if (pick && on) goTo(pick, cam.d);
};
export const switchCenter = () => {
  center(!cam.centered);
  hud();
};
const changed = () => {
  if (cam.centered) center(true);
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

// go to the selection, or else to the middle of the planet, system, cluster or galaxy you are in
export const goThere = () => {
  const { g, s, p } = home(),
    there = selected()?.b ?? (p || s || g)?.id;
  if (there) visit(there);
  else flyOut();
};
// the same number again goes there
export const nthFleet = (n: number, more: boolean) => {
  const f = groups()[n - 1];
  if (!f) return;
  if (alone(f) && !more) goThere();
  else pick(f, more);
};
