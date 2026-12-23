import { setGunners } from './drag.ts';
import { panel } from './hud.ts';
import { cam, detach, home } from '../view/camera.ts';
import { flyBody, flyOut, flyShips, visit } from '../view/flight.ts';
import { redraw } from '../view/stage.ts';
import { alive, FLEETS, G } from '../war/fleets.ts';
import { chosen } from '../war/names.ts';

// the view only follows what is selected, and only what is selected can be choosing a target
const letGo = () => {
  setGunners(null);
  const { b, ships, fix } = cam.at;
  if (fix && !(ships ? ships.some((i) => G.sel.includes(i)) : b === G.look)) detach();
};

export const pick = (ids: number[], more?: boolean) => {
  const side = (i: number) => G.ships[i].side,
    kept = G.sel.filter((i) => side(i) === side(ids[0]));
  G.sel = !more ? ids : ids.every((i) => kept.includes(i)) ? kept.filter((i) => !ids.includes(i)) : [...new Set([...kept, ...ids])];
  G.look = null;
  letGo();
  panel();
  redraw();
};

export const look = (id: string | null) => {
  G.sel = [];
  G.look = id;
  letGo();
  panel();
  redraw();
};

export const nextFleet = () => {
  const list = FLEETS.filter((f) => f.side === 'us')
    .map((f) => G.ships.filter((s) => s.fleet === f.id && alive(s)))
    .filter((l) => l.length);
  if (!list.length) return;
  const now = list.findIndex((l) => l.some((s) => G.sel.includes(s.id))),
    l = list[(now + 1) % list.length];
  pick(l.map((s) => s.id));
  flyShips(l);
};

// with nothing selected, back to the middle of the planet, system, sector or galaxy you are in
export const flyChosen = () => {
  const { g, s, p } = home(),
    here = p || s || g;
  if (G.look) flyBody(G.look);
  else if (chosen().length) flyShips(chosen());
  else if (here) visit(here.id);
  else flyOut();
};
