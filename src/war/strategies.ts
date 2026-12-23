// ---------- what a fleet does by itself until it is told otherwise. It calls in when there is nothing left to do, or when a
// battle goes badly. Yours ask you, and the enemy's decide for themselves. How its commander is, and the fleet's morale, decide which strategies are open to it
import { clamp, len, sub } from '../maths.ts';
import { alive, centre, FLEETS, G, hours, type Nature, type Reason, send, type Ship, type Strategy } from './fleets.ts';
import { BODY, isStar, type Planet, PLANETS, type Side, where } from './galaxy.ts';

export const crew = (fleet: number) => G.ships.filter((s) => s.fleet === fleet && alive(s));

// the morale each sort of commander needs for some strategies. Victories open one of them, and defeats close the other
const NEEDS: Record<Nature, Partial<Record<Strategy, number>>> = {
  bold: { guard: 60, support: 30 },
  careful: { rush: 70, expand: 25 },
  loyal: { rush: 60, expand: 30 },
};

const WON = 15,
  TOOK = 3,
  LOST = -3; // for each ship
const cheer = (fleet: number, by: number) => {
  G.plans[fleet].morale = clamp(G.plans[fleet].morale + by, 0, 100);
};

export const call = (fleet: number, why: Reason) => {
  if (FLEETS[fleet].side === 'them') return decide(fleet, why);
  if (G.calls.includes(fleet)) return;
  delete G.skip['f' + fleet];
  G.plans[fleet].why = why;
  G.calls.push(fleet);
};

// ---------- where each strategy leads
const bound = (b: string, side: Side) => G.ships.filter((s) => alive(s) && s.side === side && s.loc.b === b);
const foes = (b: string, fleet: number) => bound(b, FLEETS[fleet].side === 'us' ? 'them' : 'us');
const mine = (b: string, fleet: number) => G.own[b] === FLEETS[fleet].side;

// the others on its side that lead rather than follow. Only these count when a fleet picks where to go: if a fleet minded the
// one supporting it, the two would chase each other for ever
const leaders = (fleet: number) =>
  FLEETS.map((f) => f.id).filter(
    (f) => f !== fleet && FLEETS[f].side === FLEETS[fleet].side && G.plans[f].kind !== 'support' && crew(f).length,
  );
const goingTo = (b: string, fleets: number[]) => fleets.find((f) => crew(f).some((s) => s.loc.b === b));

// the ones it could support: the one it chose, for as long as that one can be followed
const friends = (fleet: number) => {
  const { kind, friend } = G.plans[fleet],
    all = leaders(fleet);
  return kind === 'support' && friend !== undefined && all.includes(friend) ? [friend] : all;
};

type Active = Exclude<Strategy, 'stay'>;
const FITS: Record<Active, (b: string, fleet: number) => boolean> = {
  // an unclaimed world, with no enemy there and no other fleet taking it
  expand: (b, fleet) => !G.own[b] && !foes(b, fleet).length && goingTo(b, leaders(fleet)) === undefined,
  // wherever enemy ships are, or are going, or an enemy world no other fleet is taking
  rush: (b, fleet) => foes(b, fleet).length > 0 || (!!G.own[b] && !mine(b, fleet) && goingTo(b, leaders(fleet)) === undefined),
  // a world its side holds that the enemy is at, or is going to
  guard: (b, fleet) => mine(b, fleet) && foes(b, fleet).length > 0,
  // wherever another fleet on its side is, or is going
  support: (b, fleet) => goingTo(b, friends(fleet)) !== undefined,
};

const goal = (kind: Active, fleet: number): Planet | undefined => {
  const c = centre(crew(fleet), G.t),
    far = (p: Planet) => len(sub(where(p.id, G.t), c));
  return PLANETS.filter((p) => FITS[kind](p.id, fleet)).sort((a, b) => far(a) - far(b))[0];
};

// whether it is where it should be, or on its way there. Under way a fleet does not think again until it arrives, whatever the
// other side does meanwhile, or two fleets could keep changing their minds because of each other. Only a supporting fleet
// turns with the one it follows, which never minds it
const settled = (kind: Active, b: string, fleet: number, underway: boolean) => {
  if (kind === 'support') return FITS.support(b, fleet);
  if (kind === 'expand') return !G.own[b];
  return underway || FITS[kind](b, fleet);
};

// Rush beats Expand by taking its worlds, Expand beats Guard by claiming the most, and this is how Guard beats Rush: ships on
// guard, or supporting a fleet that is, hit harder at a world they hold
const DUG_IN = 1.25;
export const might = ({ fleet, loc }: Ship) => {
  const { kind, friend } = G.plans[fleet],
    way = kind === 'support' && friend !== undefined ? G.plans[friend].kind : kind;
  return way === 'guard' && loc.b && mine(loc.b, fleet) ? DUG_IN : 1;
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
    need = NEEDS[FLEETS[fleet].nature];
  return [
    ...(['expand', 'rush', 'guard', 'support'] as const).map((kind): Choice => {
      const p = goal(kind, fleet),
        least = need[kind] ?? 0,
        lock = G.plans[fleet].morale < least ? 'morale' : p || kind === 'guard' ? undefined : 'nothing';
      return {
        kind,
        b: p?.id ?? null,
        h: p ? hours(len(sub(where(p.id, G.t), c))) : 0,
        foes: p ? foes(p.id, fleet).length : 0,
        friend: kind === 'support' && p ? goingTo(p.id, friends(fleet)) : undefined,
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
  const hull = (l: Ship[]) => l.reduce((a, s) => a + (s.mv ? 0 : s.hull), 0),
    plan = G.plans[fleet];
  if (plan.warned === b || hull(bound(b, FLEETS[fleet].side)) > hull(foes(b, fleet)) * BAD) return;
  plan.warned = b;
  call(fleet, 'trouble');
};

export const follow = () => {
  for (const { id: fleet } of FLEETS) {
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
    const at = ready[0].loc.b,
      underway = ready.some((s) => s.mv),
      fine = at && !isStar(BODY[at]) && settled(plan.kind, at, fleet, underway),
      b = fine ? at : goal(plan.kind, fleet)?.id;
    if (b) {
      if (plan.kind === 'support') plan.friend = goingTo(b, friends(fleet));
      go(fleet, b, ready);
    } else if (plan.kind === 'support' ? !friends(fleet).length : plan.kind !== 'guard') call(fleet, 'stuck');
  }
};

// ---------- what happens to fleets, and what they make of it
const there = (b: string, side: Side) => FLEETS.filter((f) => f.side === side && crew(f.id).some((s) => !s.mv && s.loc.b === b));
export const won = (b: string, side: Side) => {
  for (const f of there(b, side)) cheer(f.id, WON);
};
export const lost = (fleet: number) => cheer(fleet, LOST);

// a fleet without a strategy that took a world with every ship it has left asks what is next
export const took = (b: string, side: Side) => {
  for (const { id } of there(b, side)) {
    cheer(id, TOOK);
    if (G.plans[id].kind === 'stay' && crew(id).every((s) => !s.mv && s.loc.b === b)) call(id, 'done');
  }
};

// ---------- the enemy's commanders choose among what is open to them. Each has a taste of their own, and leans towards what beats
// the strategies your fleets follow now
const BEATS: Partial<Record<Strategy, Strategy>> = { rush: 'expand', expand: 'guard', guard: 'rush' };
const TASTE: Record<Nature, Record<Active, number>> = {
  bold: { expand: 2, rush: 4, guard: 1, support: 1 },
  careful: { expand: 4, rush: 1, guard: 3, support: 1 },
  loyal: { expand: 3, rush: 1, guard: 1, support: 3 },
};
const LEAN = 2;
const decide = (fleet: number, why?: Reason) => {
  const here = crew(fleet)[0].loc.b,
    open = choices(fleet).filter((o) => o.kind !== 'stay' && !o.lock && !(why === 'trouble' && (o.b ?? here) === here)),
    beaten = (kind: Strategy) => FLEETS.filter((f) => f.side === 'us' && crew(f.id).length && G.plans[f.id].kind === BEATS[kind]).length,
    taste = ({ kind }: Choice) => (kind === 'stay' ? 0 : TASTE[FLEETS[fleet].nature][kind] * (1 + LEAN * beaten(kind)));
  let dice = Math.random() * open.reduce((a, o) => a + taste(o), 0);
  const pick = open.find((o) => (dice -= taste(o)) < 0);
  if (pick) answer(fleet, pick);
};

// every week or two one of them thinks again, and so does any that has no strategy
export const think = () => {
  const all = FLEETS.filter((f) => f.side === 'them' && crew(f.id).length).map((f) => f.id),
    one = all[Math.floor(Math.random() * all.length)];
  for (const f of all) if (f === one || G.plans[f].kind === 'stay') decide(f);
};
