import { len, sub } from '../maths.ts';
import { withdraw } from './actions.ts';
import { call } from './calls.ts';
import { alive, centre, FLEETS, G, GOAL, send, type Ship } from './fleets.ts';
import { BODY, isStar, type Planet, PLANETS, type Side, where } from './galaxy.ts';

type Sides = Record<Side, Ship[]>;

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
        }
    } else {
      const side: Side = us.length ? 'us' : 'them',
        l = us.length ? us : them;
      l.forEach((s) => {
        s.tg = -1;
        if (G.own[id] === side) s.hull = Math.min(100, s.hull + dt);
      });
      if (!isStar(b) && G.own[id] !== side) {
        const h = (G.hold[id] ??= { side, h: 0 });
        if (h.side !== side) Object.assign(h, { side, h: 0 });
        h.h += dt;
        if (h.h >= 12) {
          G.own[id] = side;
          delete G.hold[id];
          if (side === 'us') report(id);
        }
      }
    }
  }
  withdraw();
  for (const id in G.fights) {
    const h = here[id];
    if (h && h.us.length && h.them.length) continue;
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
  if (t > G.ai) {
    G.ai = t + 50 + Math.random() * 50;
    enemy(here);
  }
};

// one of your fleets that took a world with every ship it has left asks what is next
const report = (id: string) => {
  for (const f of FLEETS.filter((f) => f.side === 'us')) {
    const l = G.ships.filter((s) => s.fleet === f.id && alive(s));
    if (l.length && l.every((s) => !s.mv && s.loc.b === id)) call(f.id);
  }
};

// the enemy is deliberately simple: an idle fleet goes for the nearest world it does not hold and is not outnumbered at
const enemy = (here: Record<string, Sides>) => {
  const t = G.t,
    idle = FLEETS.filter((f) => f.side === 'them')
      .map((f) => G.ships.filter((s) => s.fleet === f.id && alive(s)))
      .filter((l) => l.length && l.every((s) => !s.mv && !(s.loc.b && G.fights[s.loc.b])));
  if (!idle.length) return;
  const l = idle[Math.floor(Math.random() * idle.length)],
    c = centre(l, t),
    pow = l.reduce((a, s) => a + s.hull, 0);
  if (pow < l.length * 60) return;
  const pick = PLANETS.filter((p) => G.own[p.id] !== 'them' && !G.ships.some((s) => s.side === 'them' && alive(s) && s.loc.b === p.id))
    .map((p): [Planet, number] => {
      const d = (here[p.id]?.us || []).reduce((a, s) => a + s.hull, 0);
      return [p, len(sub(where(p.id, t), c)) * (0.8 + Math.random() * 0.5) + (d > pow ? 99 : 0)];
    })
    .sort((a, b) => a[1] - b[1])[0];
  if (!pick || pick[1] > 90) return;
  send(l, { b: pick[0].id });
};
