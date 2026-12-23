// ---------- a fleet that has done what it was sent to do calls in, and waits to be told what is next
import { len, sub } from '../maths.ts';
import { alive, centre, G, hours, send } from './fleets.ts';
import { type Planet, PLANETS, where } from './galaxy.ts';

export const call = (fleet: number) => {
  if (G.calls.includes(fleet)) return;
  delete G.skip['f' + fleet];
  G.calls.push(fleet);
};

export type Kind = 'claim' | 'attack' | 'defend' | 'stay';
export interface Choice {
  kind: Kind;
  b: string | null; // the world, or null where the fleet is in open space
  h: number; // how long it takes to get there
  foes: number; // enemy ships there, or on their way
}

// the nearest world of each sort, and staying put
export const choices = (fleet: number): Choice[] => {
  const l = G.ships.filter((s) => s.fleet === fleet && alive(s)),
    t = G.t,
    c = centre(l, t),
    at = l[0].loc.b,
    side = l[0].side,
    bound = (b: string | null, ours: boolean) => G.ships.filter((s) => alive(s) && b && s.loc.b === b && (s.side === side) === ours).length,
    far = (p: Planet) => len(sub(where(p.id, t), c)),
    near = (kind: Kind, fits: (p: Planet) => boolean): Choice[] => {
      const all = PLANETS.filter((p) => p.id !== at && fits(p));
      if (!all.length) return [];
      const p = all.reduce((a, b) => (far(b) < far(a) ? b : a));
      return [{ kind, b: p.id, h: hours(far(p)), foes: bound(p.id, false) }];
    };
  return [
    ...near('claim', (p) => !G.own[p.id] && !bound(p.id, true)),
    ...near('attack', (p) => !!G.own[p.id] && G.own[p.id] !== side && !bound(p.id, true)),
    ...near('defend', (p) => G.own[p.id] === side && bound(p.id, false) > 0),
    { kind: 'stay', b: at, h: 0, foes: bound(at, false) },
  ];
};

export const answer = (fleet: number, { kind, b }: Choice) => {
  if (kind !== 'stay' && b)
    send(
      G.ships.filter((s) => s.fleet === fleet && alive(s)),
      { b },
    );
  G.calls = G.calls.filter((f) => f !== fleet);
};
