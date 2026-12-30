// ---------- how tense the war is for you right now. The music follows it
import { ramp } from '../maths.ts';
import { meeting } from './ahead.ts';
import { bodies, type Fleet, foesIn, isWorld, type System, type World } from './space.ts';
import { bound } from './systems.ts';
import { G } from './war.ts';

export interface Danger {
  near: number; // how near a fight between fleets is, from 0 to 1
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

// a fight is near when it starts in less than this many hours
export const danger = (soon: number): Danger => {
  if (G.over) return { near: 0, fights: [], siege: false };
  return {
    near: ramp(soon, soon / 2, Math.min(...G.systems.flatMap((sys) => sys.fleets.map((f) => meets(f, sys))))),
    fights: G.systems.flatMap((sys) => bodies(sys).filter((b) => meeting(b.field))),
    siege: G.systems.some((sys) => sys.worlds.some(besieged)),
  };
};
