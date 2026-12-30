// ---------- how tense the war is for you right now. The music follows it
import { clamp, ramp } from '../maths.ts';
import { GUNS } from './fleets.ts';
import type { Side } from './galaxy.ts';
import { type Field, type Fleet, fleetsIn, foesIn, isWorld, type System } from './space.ts';
import { battles, G } from './war.ts';

export interface Danger {
  near: number; // how near a fight is, from 0 to 1, which is also when one of your planets fights alone
  fight: boolean; // whether you are in one
  end: number; // and how close that is to being decided, whoever wins, from 0 to 1
}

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
const threat = (sys: System, soon: number) =>
  sys.worlds.some(({ field: z }) => z.core?.own === 'us' && z.core.hp > 0 && foesIn(z, 'us').length)
    ? 1
    : ramp(soon, soon / 2, Math.min(...sys.fleets.map((f) => meets(f, sys))));

// what a side has left to lose. A fleet ends with its lead ship, and yours have to break an enemy planet too. Without any of your fleets it
// is no fight of yours, even if your planet still stands
const leads = (z: Field, side: Side) => fleetsIn(z, side).reduce((n, { ships: [lead] }) => n + lead.hp / lead.max, 0),
  planet = ({ core }: Field) => (core?.own === 'them' ? Math.max(0, core.hp) / GUNS[core.level].hp : 0),
  decided = (z: Field) => clamp((0.85 - Math.min(leads(z, 'us'), leads(z, 'them') + planet(z))) / 0.8, 0, 1);

// a fight is near when it starts in less than this many hours
export const danger = (soon: number): Danger => {
  if (G.over) return { near: 0, fight: false, end: 0 };
  const fights = battles();
  return {
    near: Math.max(
      ...G.systems.filter((sys) => sys.fleets.length || sys.worlds.some((b) => b.field.fleets.length)).map((sys) => threat(sys, soon)),
      0,
    ),
    fight: fights.length > 0,
    end: Math.max(...fights.map((b) => decided(b.field)), 0),
  };
};
