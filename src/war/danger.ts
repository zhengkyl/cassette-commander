// ---------- how tense the war is for you right now, from 0 for calm to 1 for about to lose a lead ship. The music follows it
import { ramp } from '../maths.ts';
import { type Field, type Fleet, fleetsIn, foesIn, isWorld, type System } from './space.ts';
import { strength } from './systems.ts';
import { battles, G } from './war.ts';

const SOON = 60; // hours before a fight that it starts to be tense
export const THREAT = 0.3, // a fight is near, or one of your planets fights alone
  BATTLE = 0.6; // a battle of yours, that you are winning

// how soon a fleet meets the other side, in hours
const meets = (f: Fleet, sys: System) => {
  const { plan } = f,
    to = plan?.to;
  if (!plan || !to) return Infinity;
  const hostile =
    to.kind === 'fleet'
      ? to.side !== f.side
      : isWorld(to) && (foesIn(to.field, f.side).length > 0 || (!!to.field.core?.own && to.field.core.own !== f.side));
  return hostile ? plan.since + plan.n * plan.tick - sys.t : Infinity;
};
const threat = (sys: System) => {
  if (sys.worlds.some(({ field: z }) => z.core?.own === 'us' && z.core.hp > 0 && foesIn(z, 'us').length)) return THREAT;
  const soonest = Math.min(...sys.fleets.map((f) => meets(f, sys)));
  return THREAT * ramp(SOON, SOON / 2, soonest);
};
// a battle is worse the more you are outnumbered, and the closer one of your lead ships is to its end
const peril = (z: Field) => {
  const us = strength(z, 'us'),
    them = strength(z, 'them'),
    lead = Math.min(...fleetsIn(z, 'us').map((f) => f.ships[0].hp / f.ships[0].max));
  return Math.max(ramp(0.5, 0.8, them / (us + them)), ramp(0.8, 0.3, lead));
};
export const danger = () => {
  if (G.over) return 0;
  const fights = battles();
  if (fights.length) return BATTLE + (1 - BATTLE) * Math.max(...fights.map((b) => peril(b.field)));
  return Math.max(...G.systems.filter((sys) => sys.fleets.length || sys.worlds.some((b) => b.field.fleets.length)).map(threat), 0);
};
