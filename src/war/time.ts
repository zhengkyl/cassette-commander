// ---------- time passing, in every system at once
import { settle } from './space.ts';
import { quiet, pass } from './systems.ts';
import { living, G, GOAL, held } from './war.ts';

const STEP = 0.25; // hours. A system goes at the same small steps however fast time does
export const step = (dt: number) => {
  G.t += dt;
  for (const sys of G.systems) {
    if (quiet(sys)) {
      sys.t = G.t;
      settle(sys);
    }
    while (G.t - sys.t > 1e-9) pass(sys, Math.min(STEP, G.t - sys.t));
  }
  if (G.over) return;
  const beaten = (side: 'us' | 'them', foe: 'us' | 'them') => !living(side).length || held(foe) >= GOAL;
  if (beaten('them', 'us')) G.over = 'won';
  else if (beaten('us', 'them')) G.over = 'lost';
};
