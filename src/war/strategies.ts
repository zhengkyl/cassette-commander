// ---------- what a fleet of yours does by itself until it is told otherwise. It calls in when there is nothing left to do, or
// when a battle goes badly. How its commander is, and the fleet's morale, decide which strategies are open to it
import { clamp, len, sub } from '../maths.ts';
import { TEXT } from '../text.ts';
import { alive, centre, FLEETS, G, hours, type Reason, send, type Strategy } from './fleets.ts';
import { BODY, isStar, type Planet, PLANETS, where } from './galaxy.ts';

export const OURS = FLEETS.filter((f) => f.side === 'us').map((f) => f.id);
export const crew = (fleet: number) => G.ships.filter((s) => s.fleet === fleet && alive(s));

// the morale each sort of commander needs for some strategies. Victories open one of them, and defeats close the other
export type Nature = 'bold' | 'careful' | 'loyal';
const NEEDS: Record<Nature, Partial<Record<Strategy, number>>> = {
  bold: { guard: 60, support: 30 },
  careful: { rush: 70, expand: 25 },
  loyal: { rush: 60, expand: 30 },
};
export const natureOf = (fleet: number) => TEXT.fleets.yours[fleet].nature as Nature;

const WON = 15,
  TOOK = 3,
  LOST = -3; // for each ship
const cheer = (fleet: number, by: number) => {
  const p = G.plans[fleet];
  if (p) p.morale = clamp(p.morale + by, 0, 100);
};

export const call = (fleet: number, why: Reason) => {
  if (G.calls.includes(fleet)) return;
  delete G.skip['f' + fleet];
  G.plans[fleet].why = why;
  G.calls.push(fleet);
};

// ---------- where each strategy leads
const bound = (b: string, side: 'us' | 'them') => G.ships.filter((s) => alive(s) && s.side === side && s.loc.b === b);
// the fleets it could support: the one it chose, for as long as that one can be followed
const friends = (fleet: number) => {
  const all = OURS.filter((f) => f !== fleet && G.plans[f].kind !== 'support' && crew(f).length),
    { kind, friend } = G.plans[fleet];
  return kind === 'support' && friend !== undefined && all.includes(friend) ? [friend] : all;
};
const friendAt = (b: string, fleet: number) => friends(fleet).find((f) => crew(f).some((s) => s.loc.b === b));

type Active = Exclude<Strategy, 'stay'>;
const FITS: Record<Active, (p: Planet, fleet: number) => boolean> = {
  // a world that is not yours, with no enemy there and no other fleet of yours on it
  expand: ({ id }, fleet) => G.own[id] !== 'us' && !bound(id, 'them').length && bound(id, 'us').every((s) => s.fleet === fleet),
  // wherever enemy ships are, or are going
  rush: ({ id }) => bound(id, 'them').length > 0,
  // a world of yours the enemy is at, or is going to
  guard: ({ id }) => G.own[id] === 'us' && bound(id, 'them').length > 0,
  // wherever another fleet of yours is, or is going
  support: ({ id }, fleet) => friendAt(id, fleet) !== undefined,
};

const goal = (kind: Active, fleet: number): Planet | undefined => {
  const all = PLANETS.filter((p) => FITS[kind](p, fleet)),
    free = kind === 'expand' ? all.filter((p) => !G.own[p.id]) : [], // the enemy's only once nothing is unclaimed
    c = centre(crew(fleet), G.t),
    far = (p: Planet) => len(sub(where(p.id, G.t), c));
  return (free.length ? free : all).sort((a, b) => far(a) - far(b))[0];
};

export interface Choice {
  kind: Strategy;
  b: string | null; // the world it leads to now
  h: number; // how long it takes to get there
  foes: number; // enemy ships there, or on their way
  friend?: number; // the fleet it would support
  lock?: 'morale' | 'nothing'; // why it cannot be chosen
  need?: number; // the morale it takes
}

export const choices = (fleet: number): Choice[] => {
  const c = centre(crew(fleet), G.t),
    need = NEEDS[natureOf(fleet)];
  return [
    ...(['expand', 'rush', 'guard', 'support'] as const).map((kind): Choice => {
      const p = goal(kind, fleet),
        least = need[kind] ?? 0,
        lock = G.plans[fleet].morale < least ? 'morale' : p || kind === 'guard' ? undefined : 'nothing';
      return {
        kind,
        b: p?.id ?? null,
        h: p ? hours(len(sub(where(p.id, G.t), c))) : 0,
        foes: p ? bound(p.id, 'them').length : 0,
        friend: kind === 'support' && p ? friendAt(p.id, fleet) : undefined,
        lock,
        need: lock === 'morale' ? least : undefined,
      };
    }),
    { kind: 'stay', b: null, h: 0, foes: 0 },
  ];
};

const go = (fleet: number, b: string, ships = crew(fleet)) => {
  const l = ships.filter((s) => s.loc.b !== b);
  if (l.length) send(l, { b });
  G.plans[fleet].to = b;
};

// it acts on the answer at once, even in the middle of a battle
export const answer = (fleet: number, { kind, b, friend, lock }: Choice) => {
  if (lock) return;
  Object.assign(G.plans[fleet], { kind, friend, to: null });
  if (b) go(fleet, b);
  G.calls = G.calls.filter((f) => f !== fleet);
};

// ---------- carrying them out
// a battle it is badly losing is worth a call, once
const BAD = 0.6;
const losing = (fleet: number, b: string) => {
  const hull = (side: 'us' | 'them') => bound(b, side).reduce((a, s) => a + (s.mv ? 0 : s.hull), 0),
    plan = G.plans[fleet];
  if (plan.warned === b || hull('us') > hull('them') * BAD) return;
  plan.warned = b;
  call(fleet, 'trouble');
};

export const follow = () => {
  for (const fleet of OURS) {
    const plan = G.plans[fleet],
      l = crew(fleet),
      battle = l.find((s) => !s.mv && s.loc.b && G.fights[s.loc.b]);
    if (battle) {
      losing(fleet, battle.loc.b!);
      continue;
    }
    plan.warned = null;
    // ships you sent somewhere yourself get there first, and ships that withdrew are repaired first
    const ready = l.filter((s) => !(s.mv && s.loc.b !== plan.to) && !(s.flee && s.hull < 90));
    if (plan.kind === 'stay' || G.calls.includes(fleet) || !ready.length) continue;
    const at = ready[0].loc.b && BODY[ready[0].loc.b],
      b = at && !isStar(at) && FITS[plan.kind](at, fleet) ? at.id : goal(plan.kind, fleet)?.id;
    if (b) {
      if (plan.kind === 'support') plan.friend = friendAt(b, fleet);
      go(fleet, b, ready);
    } else if (plan.kind === 'support' ? !friends(fleet).length : plan.kind !== 'guard') call(fleet, 'stuck');
  }
};

// ---------- what happens to your fleets, and what they make of it
export const won = (b: string) => {
  for (const f of OURS) if (bound(b, 'us').some((s) => s.fleet === f && !s.mv)) cheer(f, WON);
};
export const lost = (fleet: number) => cheer(fleet, LOST);

// a fleet without a strategy that took a world with every ship it has left asks what is next
export const took = (b: string) => {
  for (const f of OURS) {
    const l = crew(f);
    if (l.some((s) => !s.mv && s.loc.b === b)) cheer(f, TOOK);
    if (G.plans[f].kind === 'stay' && l.length && l.every((s) => !s.mv && s.loc.b === b)) call(f, 'done');
  }
};
