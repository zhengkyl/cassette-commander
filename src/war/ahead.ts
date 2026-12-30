// ---------- playing a fight ahead of time, on a copy of the war, to know when it will be over
import { type Field, fleetsIn, type World } from './space.ts';
import { pass } from './systems.ts';
import { TICK } from './time.ts';
import { G, setWar, type War, worldBy } from './war.ts';

// your ships and theirs are in one place
export const meeting = (z: Field) => fleetsIn(z, 'us').length > 0 && fleetsIn(z, 'them').length > 0;

const MOST = 200, // hours. It does not look further ahead than this
  SLICE = 3; // milliseconds. A whole fight takes too long for one picture, so it goes on for this long at each

// the fight that is played, in a copy of the war that is there until the end is known
let ahead: { war: War; id: string; from: number; copy?: War; dice: number[]; end?: number } | undefined;
const start = (b: World) => {
  ahead = { war: G, id: b.id, from: b.field.of.t, copy: structuredClone(G), dice: [b.field.dice] };
};
export const playAhead = () => {
  if (!ahead?.copy) return;
  const war = G,
    { copy, id, from, dice } = ahead;
  setWar(copy);
  try {
    const world = worldBy(id)!,
      z = world.field,
      sys = z.of;
    for (const stop = performance.now() + SLICE; performance.now() < stop; dice.push(z.dice)) {
      pass(sys, TICK);
      if (meeting(z) && sys.t < from + MOST) continue;
      ahead.end = sys.t;
      delete ahead.copy;
      return;
    }
  } finally {
    setWar(war);
  }
};
// when a fight will be over, as hours of the war, or nothing while that is not known yet. The dice of the copy fall like the real ones. Once
// they no longer do, something else has happened, such as an order or more ships, and it is played again
export const overAt = (b: World) => {
  const { t } = b.field.of,
    rolled = ahead?.dice[(t - ahead.from) / TICK];
  if (ahead?.war !== G || ahead.id !== b.id || (rolled === undefined ? !ahead.copy : rolled !== b.field.dice)) start(b);
  return ahead!.end;
};
