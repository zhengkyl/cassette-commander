// ---------- how tense the war is for you right now. The music follows it
import { meeting } from './ahead.ts';
import { bodies, type Fleet, foesIn, isWorld, type System, type World } from './space.ts';
import { bound } from './systems.ts';
import { G } from './war.ts';

export interface Danger {
  until: number; // how many hours there are until fleets meet for a fight
  fights: World[]; // where your ships fight theirs
  siege: boolean; // whether a planet has only its own guns against the fleets round it
}

// how soon a fleet meets one of the other side, in hours
const meets = (f: Fleet, sys: System) => {
  const { plan } = f,
    to = bound(f);
  if (to?.kind === 'place' && to.wait) return to.wait.at - sys.t;
  const hostile = !!to && (to.kind === 'fleet' ? to.side !== f.side : isWorld(to) && foesIn(to.field, f.side).length > 0);
  return plan && hostile ? plan.since + plan.n * plan.tick - sys.t : Infinity;
};
const besieged = ({ field: z }: World) => !!z.core?.own && foesIn(z, z.core.own).length > 0 && !meeting(z);

export const danger = (): Danger => {
  if (G.over) return { until: Infinity, fights: [], siege: false };
  return {
    until: Math.min(...G.systems.flatMap((sys) => sys.fleets.map((f) => meets(f, sys)))),
    fights: G.systems.flatMap((sys) => bodies(sys).filter((b) => meeting(b.field))),
    siege: G.systems.some((sys) => sys.worlds.some(besieged)),
  };
};
