// ---------- time passing, in every system at once
import { settle } from './space.ts';
import { quiet, pass } from './systems.ts';
import { living, G, GOAL, held } from './war.ts';

// Time goes in ticks of this many hours, however fast it runs, and all systems go through each tick together. So a war comes out the same at
// every speed. It is as coarse as it can be before you see ships jump, and a power of two, so that it adds up exactly
export const TICK = 1 / 128;
// lets some hours pass, and keeps what is left of a tick for the next time. Says whether anything moved
export const step = (hours: number) => {
  const was = G.t;
  for (G.due += hours; G.due >= TICK; G.due -= TICK) {
    G.t += TICK;
    for (const sys of G.systems) {
      if (quiet(sys)) sys.t = G.t;
      else pass(sys, TICK);
    }
    finish();
  }
  if (G.t === was) return false;
  for (const sys of G.systems) if (quiet(sys)) settle(sys);
  return true;
};
const finish = () => {
  if (G.over) return;
  const beaten = (side: 'us' | 'them', foe: 'us' | 'them') => !living(side).length || held(foe) >= GOAL;
  if (beaten('them', 'us')) G.over = 'won';
  else if (beaten('us', 'them')) G.over = 'lost';
};
