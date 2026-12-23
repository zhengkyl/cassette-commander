import { panel } from './hud.ts';
import { cam } from '../view/camera.ts';
import { flyBody, flyShips } from '../view/flight.ts';
import { redraw } from '../view/stage.ts';
import { alive, FLEETS, G } from '../war/fleets.ts';
import { chosen } from '../war/names.ts';

export const pick = (ids: number[], more?: boolean) => {
  const side = (i: number) => G.ships[i].side,
    kept = G.sel.filter((i) => side(i) === side(ids[0]));
  G.sel = !more ? ids : ids.every((i) => kept.includes(i)) ? kept.filter((i) => !ids.includes(i)) : [...new Set([...kept, ...ids])];
  G.look = null;
  panel();
  redraw();
};

export const look = (id: string | null) => {
  G.sel = [];
  G.look = id;
  panel();
  redraw();
};

export const nextFleet = () => {
  const list = FLEETS.filter((f) => f.side === 'us')
    .map((f) => G.ships.filter((s) => s.fleet === f.id && alive(s)))
    .filter((l) => l.length);
  if (!list.length) return;
  const { ships } = cam.at,
    now = ships ? list.findIndex((l) => l.some((s) => ships.includes(s.id))) : -1,
    l = list[(now + 1) % list.length];
  pick(l.map((s) => s.id));
  flyShips(l);
};

export const flyChosen = () => {
  if (G.look) flyBody(G.look);
  else if (chosen().length) flyShips(chosen());
};
