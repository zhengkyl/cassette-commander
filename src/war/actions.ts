// ---------- what ships can be told to do besides going somewhere
import { alive, G, moving, nearby, posOf, send, type Ship } from './fleets.ts';
import { nearest, PLANETS } from './galaxy.ts';

export type Unit = 'ship' | 'squad' | 'fleet';
export interface Action {
  units: Unit[];
  can: (l: Ship[]) => boolean;
  run?: (l: Ship[]) => void; // without this it needs a target first
  on?: (l: Ship[]) => boolean; // a standing order, and whether it is given
}

const BURN = 25; // the hull it costs
const fighting = (s: Ship) => !s.mv && !!s.loc.b && !!G.fights[s.loc.b];

// where most of a ship's fleet is, or is going
const body = (s: Ship) => {
  const all = G.ships.filter((x) => x.fleet === s.fleet && alive(x)),
    spot = (x: Ship) => x.loc.b || 'space',
    many = (x: Ship) => all.filter((y) => spot(y) === spot(x)).length,
    lead = all.reduce((a, b) => (many(b) > many(a) ? b : a));
  return { lead, strays: all.filter((x) => spot(x) !== spot(lead)) };
};
const strays = (l: Ship[]) => l.filter((s) => body(s).strays.includes(s));
const unique = (l: Ship[]) => [...new Set(l.map((s) => s.fleet))].map((f) => l.filter((s) => s.fleet === f));

export const ACTIONS = {
  // hold still, wherever you are
  stop: {
    units: ['ship', 'squad', 'fleet'],
    can: (l) => l.some(moving),
    run: (l) => {
      for (const s of l.filter(moving) as Ship[]) {
        s.loc = nearby(posOf(s, G.t), G.t);
        s.mv = null;
      }
    },
  },
  // leave a battle when badly hit
  withdraw: {
    units: ['ship', 'squad', 'fleet'],
    can: () => true,
    on: (l) => l.every((s) => s.flee),
    run: (l) => {
      const flee = !l.every((s) => s.flee);
      for (const s of l) s.flee = flee;
    },
  },
  // ships apart from the rest of their fleet go to it
  gather: {
    units: ['ship', 'squad', 'fleet'],
    can: (l) => strays(l).length > 0,
    run: (l) => {
      for (const lost of unique(strays(l))) {
        const { loc } = body(lost[0]).lead;
        send(lost, loc.b ? { b: loc.b } : { b: null, p: loc.p });
      }
    },
  },
  // all fire on one enemy
  target: { units: ['ship', 'squad', 'fleet'], can: (l) => l.some(fighting) },
  // arrive in half the time that is left, at a cost to the hull
  burn: {
    units: ['ship', 'squad'],
    can: (l) => l.some((s) => moving(s) && !s.mv.fast && s.hull > BURN),
    run: (l) => {
      const t = G.t;
      for (const s of l.filter(moving)) {
        if (s.mv.fast || s.hull <= BURN) continue;
        s.hull -= BURN;
        s.mv = { ...s.mv, from: nearby(posOf(s, t), t), t0: t, t1: t + (s.mv.t1 - t) / 2, o: G.oid++, fast: true };
      }
    },
  },
} satisfies Record<string, Action>;
export type Name = keyof typeof ACTIONS;

export const unitOf = (l: Ship[]): Unit => (l.length === 1 ? 'ship' : new Set(l.map((s) => s.squad)).size === 1 ? 'squad' : 'fleet');
export const actionsFor = (l: Ship[]) => {
  const all = Object.entries(ACTIONS) as [Name, Action][];
  return all.filter(([, a]) => a.units.includes(unitOf(l)));
};

export const fireOn = (l: Ship[], foes: number[]) => {
  for (const s of l) s.aim = foes;
};

// badly hit ships that were told to withdraw make for the nearest world of theirs that is clear of the enemy
const LOW = 40;
export const withdraw = () => {
  const out = G.ships.filter((s) => s.flee && alive(s) && s.hull < LOW && fighting(s));
  for (const id of new Set(out.map((s) => s.loc.b)))
    for (const side of ['us', 'them'] as const) {
      const l = out.filter((s) => s.loc.b === id && s.side === side),
        safe = PLANETS.filter((p) => G.own[p.id] === side && !G.ships.some((s) => s.side !== side && alive(s) && s.loc.b === p.id));
      if (l.length && safe.length) send(l, { b: nearest(safe, posOf(l[0], G.t), G.t)[0].id });
    }
};
