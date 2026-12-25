// ---------- a small war where you only command lead ships. No page needed, so it can be run by itself.
// Lengths are about 8 from star to star, and times are seconds of play
const SHIP = { hp: 10, dmg: 1, speed: 4.6 },
  LEAD = { hp: 60, dmg: 3, speed: 2.7 },
  // what a planet has at low, medium and high
  LEVEL = [
    { name: 'low', hp: 35, dmg: 1.2 },
    { name: 'medium', hp: 75, dmg: 2.2 },
    { name: 'high', hp: 140, dmg: 3.6 },
  ],
  ROOM = 14, // small ships that fit round one lead
  FED = 4, // small ships that one planet keeps going
  REACH = 2; // how near two fleets are when they meet on a road

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  sub = (a, b) => add(a, b, -1),
  mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len = (a) => Math.hypot(...a),
  unit = (a) => (len(a) > 1e-6 ? mul(a, 1 / len(a)) : [0, 0, 0]),
  pick = (l) => l[Math.floor(Math.random() * l.length)],
  other = (side) => (side === 'us' ? 'them' : 'us');

let W; // the war being played

// ---------- the map
const long = (a, b) => len(sub(W.stars[a].p, W.stars[b].p)),
  home = (side) => W.stars.find((s) => s.home === side),
  leads = (side) => W.fleets.filter((f) => f.side === side && f.lead);
// the shortest way between two stars, through stars that `ok` allows. The last one is always allowed
const path = (from, to, ok = () => true) => {
  const far = { [from]: 0 },
    back = {},
    open = new Set([from]);
  while (open.size) {
    const i = [...open].reduce((a, b) => (far[b] < far[a] ? b : a));
    if (i === to) break;
    open.delete(i);
    for (const j of W.stars[i].next) {
      const d = far[i] + long(i, j);
      if (d >= (far[j] ?? Infinity) || (j !== to && !ok(j))) continue;
      far[j] = d;
      back[j] = i;
      open.add(j);
    }
  }
  if (far[to] === undefined) return null;
  const way = [];
  for (let i = to; i !== from; i = back[i]) way.unshift(i);
  return { way, d: far[to] };
};

// ---------- fleets. One has a lead ship and the small ships round it, or it is a single small ship on its own
let ids = 0;
const small = (pos) => ({ hp: SHIP.hp, max: SHIP.hp, cd: Math.random(), pos }),
  place = (side, at, more) => {
    const f = { id: ids++, side, name: '', at, seg: null, s: 0, way: [], ships: [], from: null, came: W.t, pos: W.stars[at].p, pace: 1, ...more };
    W.fleets.push(f);
    return f;
  },
  muster = (side, name, at, n) => {
    const lead = { hp: LEAD.hp, max: LEAD.hp, cd: 0, pos: W.stars[at].p, lead: true };
    return place(side, at, { name, lead, ships: [lead, ...Array.from({ length: n }, () => small(W.stars[at].p))] });
  },
  loose = (side, at, s) => place(side, at, { ships: [s] }),
  might = (f) => f.ships.length + (f.lead ? 4 : 0);

const begin = (idea) => {
  const names = Object.keys(idea.stars),
    find = (n) => names.indexOf(n);
  W = { idea, t: 0, stars: [], links: [], fleets: [], shots: [], bursts: [], due: [] };
  W.stars = names.map((name, i) => {
    const [x, y, z, own = '', more = {}] = idea.stars[name];
    return { i, name, p: [x, y, z], own, next: [], hold: 0, make: Math.random(), cd: 0, hp: 0, ...more };
  });
  for (const l of idea.links.split(' ')) {
    const [a, b] = l.split('-').map(find).sort((x, y) => x - y);
    W.links.push([a, b, long(a, b)]);
    W.stars[a].next.push(b);
    W.stars[b].next.push(a);
  }
  for (const [side, name, at, n] of idea.leads) muster(side, name, find(at), n);
  supply();
  for (const s of W.stars) if (s.own) s.hp = strong(s).hp;
  return W;
};

// ---------- orders. A place to go is the number of a star, or a point on a link, {a, b, s}
const route = (f, to, ok) => {
  const link = typeof to === 'object' ? to : null;
  if (link && f.at === null && f.seg[0] === link.a && f.seg[1] === link.b) return { way: [link], d: Math.abs(f.s - link.s) };
  const starts = f.at !== null ? [[f.at, 0]] : [[f.seg[0], f.s], [f.seg[1], long(...f.seg) - f.s]],
    ends = link ? [[link.a, link.s], [link.b, long(link.a, link.b) - link.s]] : [[to, 0]];
  let best = null;
  for (const [i, d] of starts)
    for (const [j, e] of ends) {
      const p = path(i, j, ok);
      if (p && (link ? !ok || i === j || ok(j) : true) && d + p.d + e < (best?.d ?? Infinity)) best = { way: [...(f.at === null ? [i] : []), ...p.way, ...(link ? [link] : [])], d: d + p.d + e };
    }
  return best;
};
const go = (f, r) => {
  if (!r) return;
  f.way = r.way;
  f.pace = 1;
  if (f.way.length && foes(f).length + (against(f) ? 1 : 0)) f.leave = true; // it turns its back and takes fire on the way out
};
// several leads sent to one star come in by different roads where they can, and all arrive together
const send = (list, to) => {
  const used = new Set(),
    star = typeof to === 'object' ? null : W.stars[to],
    all = list.map((f) => {
      let r = route(f, to);
      if (star && list.length > 1 && f.at !== to) {
        const ways = star.next
          .filter((n) => !used.has(n))
          .map((n) => {
            const p = route(f, n, (i) => i !== to);
            return p && !(f.at === null && f.seg.includes(to)) ? { way: [...p.way, to], d: p.d + long(n, to) } : null;
          })
          .filter(Boolean)
          .sort((a, b) => a.d - b.d);
        if (ways[0] && ways[0].d < r.d * 1.8 + 6) r = ways[0];
        used.add(r.way.at(-2) ?? f.at);
      }
      return [f, r];
    }),
    last = Math.max(...all.map(([, r]) => r?.d ?? 0));
  for (const [f, r] of all) {
    go(f, r);
    if (r && last) f.pace = Math.max(0.35, r.d / last);
  }
};

// ---------- who can shoot at whom
const together = (f, g) => {
  if (f.at !== null && g.at !== null) return f.at === g.at;
  if (f.at !== null || g.at !== null) return false;
  return f.seg[0] === g.seg[0] && f.seg[1] === g.seg[1] && Math.abs(f.s - g.s) < REACH;
};
const foes = (f) => W.fleets.filter((g) => g.side !== f.side && g.ships.length && together(f, g));
// the planet a fleet is attacking, if it can still defend itself
const against = (f) => {
  const s = f.at !== null && W.stars[f.at];
  return s && s.own && s.own !== f.side && s.hp > 0 ? s : null;
};
// attacked by leads from two sides at once
const crossed = (g) => {
  const on = foes(g).filter((f) => f.lead && f.from);
  return on.some((a) => on.some((b) => a !== b && dot(a.from, b.from) < 0.25));
};

const lose = (s, f) => {
  f.ships.splice(f.ships.indexOf(s), 1);
  W.bursts.push({ p: s.pos ?? f.pos, t: 0, side: f.side, big: s.lead });
  if (!s.lead) return;
  // the small ships are on their own again, and home sends another lead
  if (!W.idea.fixed) W.due.push({ side: f.side, name: f.name, t: 18 });
  for (const x of f.ships) Object.assign(place(f.side, f.at ?? f.seg[0], { ships: [x], came: f.came }), f.at === null ? { at: null, seg: [...f.seg], s: f.s, pos: f.pos, way: [f.s < long(...f.seg) / 2 ? f.seg[0] : f.seg[1]] } : {});
  f.ships = [];
};
const hurt = (s, f, n) => {
  s.hp -= n;
  if (s.hp <= 0 && f.ships.includes(s)) lose(s, f);
};
const fire = (s, f, on, planet) => {
  const n = s.lead ? LEAD.dmg : SHIP.dmg;
  if (planet && (!on.length || Math.random() < 0.4)) {
    planet.hp -= n;
    W.shots.push({ a: s.pos, b: add(planet.p, [Math.random() - 0.5, 0, Math.random() - 0.5]), side: f.side, t: 0 });
    return;
  }
  if (!on.length) return;
  const g = pick(on),
    cross = crossed(g);
  // small ships screen their lead, unless it is caught from both sides
  let t = pick(g.ships);
  if (t.lead && g.ships.length > 3 && !cross) t = pick(g.ships.slice(1));
  W.shots.push({ a: s.pos, b: t.pos ?? g.pos, side: f.side, t: 0 });
  hurt(t, g, n * (cross ? 1.8 : 1));
};

// ---------- supply. A star is linked while stars of its side join it to home, with no enemy sitting on the way
const supply = () => {
  const sat = new Set(),
    shut = new Set();
  for (const f of W.fleets) if (f.lead) f.at !== null ? sat.add(f.side + f.at) : shut.add(f.side + f.seg);
  for (const s of W.stars) s.linked = false;
  for (const side of ['us', 'them']) {
    const h = home(side),
      foe = other(side);
    if (h?.own !== side) continue;
    const reach = new Set([h.i]);
    for (const i of reach) {
      if (sat.has(foe + i)) continue;
      for (const j of W.stars[i].next) if (W.stars[j].own === side && !shut.has(foe + [Math.min(i, j), Math.max(i, j)])) reach.add(j);
    }
    for (const i of reach) W.stars[i].linked = true;
  }
};
// a planet is as strong as its neighbours make it: low with one of its own beside it, medium with two, high with three
const level = (s) => (s.level !== undefined ? s.level : s.home === s.own ? 2 : Math.max(0, Math.min(2, s.next.filter((i) => W.stars[i].own === s.own).length - 1))),
  strong = (s) => LEVEL[level(s)],
  count = (side) => W.fleets.reduce((n, f) => n + (f.side === side ? f.ships.length - (f.lead ? 1 : 0) : 0), 0),
  room = (side) => Math.round((8 + FED * W.stars.filter((s) => s.own === side && s.linked).length) * (side === 'them' ? (W.idea.ease ?? 1) : 1));

const planets = (dt) => {
  for (const s of W.stars) {
    const here = W.fleets.filter((f) => f.at === s.i && f.lead && !f.leave),
      sides = new Set(here.map((f) => f.side)),
      taker = sides.size === 1 ? [...sides][0] : '',
      { hp, dmg } = strong(s);
    if (taker && taker !== s.own && !(s.own && s.hp > 0)) {
      s.hold += dt / 3;
      s.taker = taker;
      if (s.hold >= 1) Object.assign(s, { own: taker, hold: 0, make: 0, hp: 1 });
      continue;
    }
    s.hold = Math.max(0, s.hold - dt);
    if (!s.own) continue;
    s.hp = Math.max(0, Math.min(hp, s.hp + (s.linked ? hp / 25 : -hp / 22) * dt));
    const on = W.fleets.filter((f) => f.at === s.i && f.side !== s.own && f.ships.length);
    if (on.length && s.hp > 0 && (s.cd -= dt) <= 0) {
      const f = pick(on),
        t = f.ships.length > 3 ? pick(f.ships.slice(1)) : pick(f.ships);
      s.cd = 0.3;
      W.shots.push({ a: s.p, b: t.pos ?? f.pos, side: s.own, t: 0 });
      hurt(t, f, dmg);
    }
    if (W.idea.fixed || !s.linked || on.length || count(s.own) >= room(s.own)) continue;
    s.make += (dt / (s.home ? 4 : 10)) * (s.own === 'them' ? (W.idea.ease ?? 1) : 1);
    if (s.make < 1) continue;
    s.make = 0;
    loose(s.own, s.i, small(s.p));
  }
  for (const d of W.due) {
    const h = home(d.side);
    if ((d.t -= dt) > 0 || h.own !== d.side) continue;
    d.done = true;
    muster(d.side, d.name, h.i, 0);
  }
  W.due = W.due.filter((d) => !d.done);
};

// ---------- small ships find their own way. `W.flow` is how they choose: 'near', 'even' or 'fight'
const eager = (f) => {
  if (W.flow !== 'fight') return 1;
  const near = f.at === null ? f.seg : [f.at, ...W.stars[f.at].next];
  return foes(f).length || against(f) || near.some((i) => W.stars[i].own === other(f.side) || W.fleets.some((g) => g.lead && g.side !== f.side && g.at === i)) ? 4 : 1;
};
const spot = (f) => (f.at !== null ? f.at : { a: f.seg[0], b: f.seg[1], s: f.s });
const flow = () => {
  for (const side of ['us', 'them']) {
    const all = leads(side),
      safe = (i) => W.stars[i].own === side,
      coming = new Map(all.map((f) => [f, f.ships.length - 1])),
      free = W.fleets.filter((f) => f.side === side && !f.lead);
    for (const f of free) if (coming.has(f.to)) coming.set(f.to, coming.get(f.to) + 1);
    const full = (f) => coming.get(f) / eager(f);
    for (const f of free) {
      if (foes(f).length) continue;
      let r = coming.has(f.to) ? route(f, spot(f.to), safe) : null;
      if (!r) {
        if (coming.has(f.to)) coming.set(f.to, coming.get(f.to) - 1);
        f.to = null;
        const can = all
          .filter((g) => coming.get(g) < ROOM)
          .map((g) => [g, route(f, spot(g), safe)])
          .filter(([, r]) => r)
          .sort((a, b) => (W.flow === 'near' ? 0 : full(a[0]) - full(b[0])) || a[1].d - b[1].d)[0];
        if (can) {
          [f.to, r] = can;
          coming.set(f.to, coming.get(f.to) + 1);
        }
      }
      // with no lead to go to, it waits at the nearest planet of its own
      if (r) f.way = r.way;
      else if (f.at === null) f.way = [f.way[0] ?? f.seg[0]];
      else f.way = [];
    }
    if (W.flow === 'near' || W.idea.fixed) continue;
    // leads with ships to spare let one go at a time
    const from = all.filter((f) => f.at !== null && !f.way.length && f.ships.length > 2 && !foes(f).length && !against(f) && safe(f.at)).sort((a, b) => full(b) - full(a))[0],
      to = all.filter((f) => f !== from && coming.get(f) < ROOM).sort((a, b) => full(a) - full(b))[0];
    if (!from || !to || full(from) - full(to) < 2 / eager(from) || !route(from, spot(to), safe)) continue;
    const f = loose(side, from.at, from.ships.pop());
    f.to = to;
    f.came = from.came;
  }
};
const dock = () => {
  for (const f of W.fleets) {
    if (f.lead || !f.ships.length) continue;
    const g = leads(f.side).find((g) => g.ships.length <= ROOM && (g === f.to || f.at !== null) && len(sub(g.pos, f.pos)) < 1);
    if (!g || (f.to && g !== f.to && W.flow !== 'near')) continue;
    g.ships.push(...f.ships);
    f.ships = [];
  }
};

// ---------- moving
const travel = (f, dt) => {
  const to = f.way[0];
  if (to === undefined) return;
  if (f.at !== null) {
    const b = typeof to === 'object' ? (to.a === f.at ? to.b : to.a) : to;
    if (b === f.at) return void f.way.shift();
    f.seg = [Math.min(f.at, b), Math.max(f.at, b)];
    f.s = f.at < b ? 0 : long(f.at, b);
    f.at = null;
  }
  const L = long(...f.seg),
    goal = typeof to === 'object' ? to.s : to === f.seg[1] ? L : 0,
    step = (f.lead ? LEAD.speed * f.pace : SHIP.speed) * dt,
    gap = goal - f.s;
  f.s = Math.abs(gap) <= step ? goal : f.s + Math.sign(gap) * step;
  const [a, b] = f.seg.map((i) => W.stars[i].p);
  f.pos = add(a, sub(b, a), f.s / L);
  if (gap) f.from = mul(unit(sub(b, a)), -Math.sign(gap));
  if (f.s !== goal) return;
  f.way.shift();
  f.came = W.t;
  if (typeof to !== 'object') Object.assign(f, { at: to, seg: null, pos: W.stars[to].p });
};

// where each ship of a fleet flies: a loose ball, on the side it came from while it fights, with the lead at the back
const flock = (f, on, dt) => {
  let mid = f.pos;
  if (on.length || against(f)) {
    const first = on.length && on.every((g) => g.came > f.came),
      facing = first ? unit(on.reduce((v, g) => add(v, g.from ?? [0, 0, 0], -1), [0, 0, 0])) : (f.from ?? [0, 0, 1]);
    mid = add(mid, facing, 1.7);
  } else if (f.at !== null) {
    const a = (f.lead ? 0.9 + W.fleets.filter((g) => g.at === f.at && g.lead).indexOf(f) * 2.1 : f.id * 2.4 + W.t * 0.3) + (f.side === 'us' ? Math.PI : 0);
    mid = add(mid, [Math.cos(a) * 1.7, 0, Math.sin(a) * 1.7]);
  }
  f.mid = f.mid ? add(f.mid, sub(mid, f.mid), Math.min(1, dt * 5)) : mid;
  const n = f.ships.length,
    r = (on.length ? 0.5 : 0.36) * Math.cbrt(n);
  f.ships.forEach((s, k) => {
    const h = 1 - (2 * (k + 0.5)) / n,
      a = k * 2.4 + W.t * (on.length ? 0.9 : 0.25),
      w = Math.sqrt(1 - h * h),
      to = n === 1 ? f.mid : s.lead ? add(f.mid, f.from ?? [0, 0, 0], r + 0.4) : add(f.mid, [Math.cos(a) * w * r, Math.sin(a) * w * r, h * r]);
    s.pos = s.pos ? add(s.pos, sub(to, s.pos), Math.min(1, dt * 6)) : to;
  });
};

// ---------- what the enemy does with its leads
const think = (side = 'them') => {
  if (W.idea.ai !== undefined) return W.idea.ai?.();
  const foe = other(side),
    mine = leads(side),
    guard = (s) => W.fleets.filter((g) => g.side === foe && g.at === s.i).reduce((n, g) => n + might(g), 0) + (s.own === foe ? s.hp * 0.05 + strong(s).dmg * 1.2 : 0),
    // back to the nearest planet that small ships can reach
    back = (f) => {
      const s = W.stars.filter((s) => s.own === side && s.linked && s.i !== f.at && !guard(s)).sort((a, b) => (route(f, a.i)?.d ?? 99) - (route(f, b.i)?.d ?? 99))[0];
      if (s) send([f], s.i);
    };
  const ready = [];
  for (const f of mine) {
    if (f.at === null) continue;
    const here = W.stars[f.at],
      on = foes(f).length || against(f);
    if (on) {
      const us = W.fleets.filter((g) => g.side === side && g.at === f.at).reduce((n, g) => n + might(g), 0);
      if (guard(here) > us * 1.7 && !f.leave) back(f);
    } else if (!f.way.length) {
      if (here.own !== side) continue; // it is taking it
      if (f.ships.length < 6) here.linked ? null : back(f);
      else ready.push(f);
    }
  }
  const worth = (f, s) => (s.own === foe ? 5 : s.own === side ? 0 : 4) + (s.home === foe ? 3 : 0) - route(f, s.i).d * 0.22 + Math.random() * 1.5;
  while (ready.length) {
    const f = ready.shift(),
      to = W.stars
        .filter((s) => s.i !== f.at && (s.own !== side || guard(s)) && !mine.some((g) => g !== f && g.way.at(-1) === s.i))
        .sort((a, b) => worth(f, b) - worth(f, a))[0];
    if (!to) return;
    const need = guard(to) * 1.15,
      all = [f];
    while (ready.length && all.reduce((n, g) => n + might(g), 0) < need) all.push(ready.shift());
    if (all.reduce((n, g) => n + might(g), 0) >= need) send(all, to.i);
  }
};

let thought = 0,
  flowed = 0;
const step = (dt) => {
  W.t += dt;
  supply();
  if ((thought += dt) > 1.5) {
    thought = 0;
    if (!W.over) think();
  }
  if ((flowed += dt) > 0.6) {
    flowed = 0;
    flow();
  }
  for (const f of [...W.fleets]) {
    if (!f.ships.length) continue;
    const on = foes(f),
      planet = against(f),
      busy = on.length || planet;
    if (!busy) f.leave = false;
    if (!busy || f.leave) travel(f, dt);
    flock(f, on, dt);
    if (busy && !f.leave)
      for (const s of [...f.ships]) {
        if ((s.cd -= dt) > 0) continue;
        s.cd = 0.8 + Math.random() * 0.4;
        fire(s, f, on.filter((g) => g.ships.length), planet);
      }
    if (f.lead && !busy && f.at !== null && W.stars[f.at].own === f.side && W.stars[f.at].linked) for (const s of f.ships) s.hp = Math.min(s.max, s.hp + s.max * 0.06 * dt);
  }
  dock();
  planets(dt);
  for (const l of [W.shots, W.bursts]) for (const s of l) s.t += dt;
  W.shots = W.shots.filter((s) => s.t < 0.14);
  W.bursts = W.bursts.filter((s) => s.t < 0.6);
  W.fleets = W.fleets.filter((f) => f.ships.length);
  if (W.over) return;
  const lost = (side) => (home(side) ? home(side).own !== side : !leads(side).length) || (W.idea.fixed && !leads(side).length);
  W.over = W.idea.end?.() ?? (lost('us') ? 'lost' : lost('them') ? 'won' : undefined);
};
