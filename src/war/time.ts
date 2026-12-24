import { withdraw } from './actions.ts';
import { alive, G, GOAL, type Ship } from './fleets.ts';
import { passed } from './front.ts';
import { BODY, isStar, PLANETS, type Side } from './galaxy.ts';
import { follow, lost, think, took, won } from './pitches.ts';
import { HOME, inReach, linesOf, starOf } from './supply.ts';

type Sides = Record<Side, Ship[]>;
const TAKE = 12, // hours to take a world, and one at the other side's home
  SIEGE = 48,
  DRAIN = 4 / 24, // the hull a ship that is cut off loses in an hour
  SPENT = 10; // and how much it is left with

// ---------- time passing
export const step = (dt: number) => {
  G.t += dt;
  const t = G.t,
    here: Record<string, Sides> = {};
  for (const s of G.ships) {
    if (!alive(s)) continue;
    if (s.mv && t >= s.mv.t1) s.mv = null;
    if (!s.mv && s.loc.b) (here[s.loc.b] ??= { us: [], them: [] })[s.side].push(s);
  }
  const lines = { us: linesOf('us'), them: linesOf('them') };
  for (const id in here) {
    const { us, them } = here[id],
      b = BODY[id];
    if (us.length && them.length) {
      if (!G.fights[id]) G.fights[id] = { t0: t };
      for (const [a, o] of [
        [us, them],
        [them, us],
      ])
        for (const s of a) {
          const told = o.filter((x) => s.aim?.includes(x.id) && alive(x)),
            from = told.length ? told : o;
          let q = G.ships[s.tg];
          if (!q || !alive(q) || !from.includes(q)) {
            q = from[Math.floor(Math.random() * from.length)];
            s.tg = q.id;
          }
          q.hull -= dt * (1 + Math.random() * 4);
        }
      for (const s of [...us, ...them])
        if (s.hull <= 0) {
          s.hull = 0;
          s.mv = null;
          lost(s.fleet);
        }
    } else {
      const side: Side = us.length ? 'us' : 'them',
        l = us.length ? us : them;
      const fed = inReach(side, lines[side], starOf(id));
      l.forEach((s) => {
        s.tg = -1;
        if (!fed) s.hull = Math.min(s.hull, Math.max(SPENT, s.hull - DRAIN * dt));
        else if (G.own[id] === side) s.hull = Math.min(100, s.hull + dt);
      });
      if (!isStar(b) && fed && G.own[id] !== side) {
        const h = (G.hold[id] ??= { side, h: 0 });
        if (h.side !== side) Object.assign(h, { side, h: 0 });
        h.h += dt;
        if (h.h >= (starOf(id) === HOME[side === 'us' ? 'them' : 'us'] ? SIEGE : TAKE)) {
          G.own[id] = side;
          delete G.hold[id];
          took(id, side);
        }
      }
    }
  }
  withdraw();
  for (const id in G.fights) {
    const h = here[id];
    if (h && h.us.length && h.them.length) continue;
    for (const side of ['us', 'them'] as const) if (h?.[side].length) won(id, side);
    delete G.fights[id];
    delete G.skip[id];
    for (const s of G.ships) s.tg = -1;
  }
  if (!G.over) {
    const n = (x: Side) => G.ships.some((s) => s.side === x && alive(s)),
      held = (x: Side) => PLANETS.filter((p) => G.own[p.id] === x).length >= GOAL,
      a = n('us'),
      o = n('them');
    if (!a || !o || held('us') || held('them')) G.over = !o || held('us') ? 'won' : 'lost';
  }
  if (Math.floor(t / 2) > Math.floor((t - dt) / 2)) follow(); // every other hour is enough
  passed(G.front, t);
  if (t > G.ai) {
    G.ai = t + 24 * (2 + Math.random() * 3);
    think();
  }
};
