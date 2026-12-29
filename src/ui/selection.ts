import { hud } from './hud.ts';
import { cam, detach, home, host } from '../view/camera.ts';
import { flyOut, flyTo, visit } from '../view/flight.ts';
import { redraw } from '../view/stage.ts';
import { type Fleet } from '../war/space.ts';
import { band } from '../war/systems.ts';
import { chosen, G, living } from '../war/war.ts';

const changed = () => {
  // the view only follows what is selected
  const { b, fix } = cam.at;
  if (fix && b !== G.look && !G.sel.some((i) => host('f' + i) === b)) detach();
  hud();
  redraw();
};
// fleets that stay together are picked together. A click on one that is selected alone lets go of it
export const pick = (f: Fleet, more?: boolean) => {
  const ids = band(f).map((o) => o.id),
    on = ids.every((i) => G.sel.includes(i));
  if (more) G.sel = on ? G.sel.filter((i) => !ids.includes(i)) : [...new Set([...G.sel, ...ids])];
  else G.sel = on && G.sel.length === ids.length ? [] : ids;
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
  flyTo('f' + f.id);
};

// with nothing selected, back to the middle of the planet, system, cluster or galaxy you are in
export const flyChosen = () => {
  const { g, s, p } = home(),
    here = p || s || g,
    [f] = chosen();
  if (G.look) flyTo(G.look);
  else if (f) flyTo('f' + f.id);
  else if (here) visit(here.id);
  else flyOut();
};
