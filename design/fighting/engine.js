// ---------- a small war where every idea about fighting is a rule that can be on or off. No page needed, so it can be run by itself.
// Lengths are about 8 from star to star, and times are seconds of play
const KIND = {
  small: { hp: 5, dmg: 0.6, speed: 4.6, size: 1.7, cost: 5 },
  line: { hp: 10, dmg: 1, speed: 3, size: 2.6, cost: 10 },
  big: { hp: 36, dmg: 3, speed: 1.8, size: 4.8, cost: 30 },
  cargo: { hp: 6, dmg: 0, speed: 2.2, size: 2.4, cost: 0 },
};
// how much more or less a size hurts another, once sizes matter
const BEATS = { small: { big: 1.9, line: 0.65 }, line: { small: 1.9, big: 0.65 }, big: { line: 1.9, small: 0.65 } };
const FORT = {
  guns: { hp: 70, cost: 25, hurts: { small: 0.25, line: 1, big: 1.6 }, takes: { small: 1.6, line: 0.8, big: 0.5 } },
  mines: { hp: 24, cost: 15, hurts: { small: 6, line: 1.2, big: 10 } },
  shield: { hp: 60, cost: 25, takes: { small: 0.12, line: 0.2, big: 1.4 } },
};

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  sub = (a, b) => add(a, b, -1),
  mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len = (a) => Math.hypot(...a),
  unit = (a) => (len(a) > 1e-6 ? mul(a, 1 / len(a)) : [0, 0, 0]),
  pick = (l) => l[Math.floor(Math.random() * l.length)],
  other = (side) => (side === 'us' ? 'them' : 'us');

let W; // the war being played

const ship = (kind, more = {}) => ({ kind, hp: KIND[kind].hp, max: KIND[kind].hp, cd: Math.random(), pos: null, ...more });
const ships = (mix) => Object.entries(mix).flatMap(([kind, n]) => Array.from({ length: n }, () => ship(kind)));
let ids = 0;
const muster = (side, name, at, mix, more = {}) => {
  const f = { id: ids++, side, name, at, seg: null, s: 0, way: [], ships: ships(mix), from: null, came: W.t, run: 0, charge: 0 };
  Object.assign(f, { nerve: 1, tired: 0, salvos: 3, aim: false, ...more });
  f.full = f.ships.length;
  f.pos = W.stars[at].p;
  W.fleets.push(f);
  if (W.rules.lead && !f.cargo && !f.spare) crown(f);
  return f;
};
const crown = (f) => {
  const s = f.ships.find((s) => !s.fake);
  if (s) Object.assign(s, { lead: true, hp: s.max * 1.5 });
};

const begin = (idea, rules = idea.rules) => {
  const names = Object.keys(idea.stars),
    find = (n) => names.indexOf(n);
  W = { idea, t: 0, stars: [], links: [], fleets: [], shots: [], bursts: [], hulks: [], salvos: [], sting: { us: 6, them: 14 } };
  W.rules = Object.fromEntries(rules.map((r) => [r, true]));
  W.ore = { us: 20, them: 20 };
  W.lost = { us: 0, them: 0 };
  W.stars = names.map((name, i) => {
    const [x, y, z, own = '', more = {}] = idea.stars[name];
    return { i, name, p: [x, y, z], own, hold: 0, make: Math.random() * 0.4, ship: Math.random() * 4, ...more };
  });
  for (const s of W.stars) if (s.fort) s.fort = { kind: s.fort, hp: s.strong ?? FORT[s.fort].hp, max: s.strong ?? FORT[s.fort].hp, cd: 0, side: s.own };
  const n = names.length;
  W.far = names.map((_, i) => names.map((_, j) => (i === j ? 0 : Infinity)));
  W.next = names.map((_, i) => names.map((_, j) => j));
  for (const l of idea.links.split(' ')) {
    const [a, b] = l.split('-').map(find).sort((x, y) => x - y),
      d = len(sub(W.stars[a].p, W.stars[b].p));
    W.links.push([a, b, d]);
    W.far[a][b] = W.far[b][a] = d;
  }
  for (let k = 0; k < n; k++)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        if (W.far[i][k] + W.far[k][j] < W.far[i][j] - 1e-9) {
          W.far[i][j] = W.far[i][k] + W.far[k][j];
          W.next[i][j] = W.next[i][k];
        }
  for (const [side, name, at, mix, more] of idea.fleets) muster(side, name, find(at), mix, more);
  return W;
};
const home = (side) => W.stars.find((s) => s.home === side);
const linked = (a, b) => W.links.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
const next = (i) => W.links.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : []));
const long = (a, b) => len(sub(W.stars[a].p, W.stars[b].p));

// ---------- orders. A place to go is the number of a star, or a point on a link
const road = (from, to) => {
  const way = [];
  for (let i = from; i !== to; ) way.push((i = W.next[i][to]));
  return way;
};
const send = (f, to) => {
  const link = typeof to === 'object' ? to : null,
    starts = f.at !== null ? [[f.at, 0]] : [[f.seg[0], f.s], [f.seg[1], long(...f.seg) - f.s]],
    ends = link ? [[link.a, link.s], [link.b, long(link.a, link.b) - link.s]] : [[to, 0]];
  if (link && f.at === null && f.seg[0] === link.a && f.seg[1] === link.b) f.way = [link];
  else {
    let best = Infinity;
    for (const [i, d] of starts)
      for (const [j, e] of ends)
        if (d + W.far[i][j] + e < best) {
          best = d + W.far[i][j] + e;
          f.way = [...(f.at === null ? [i] : []), ...road(i, j), ...(link ? [link] : [])];
        }
  }
  if (!f.way.length) return;
  if (foes(f).length || besieged(f)) f.leave = true; // it turns its back and takes fire on the way out
};

// ---------- who can shoot at whom
const together = (f, g) => {
  if (f.at !== null && g.at !== null) return f.at === g.at;
  if (!(W.rules.meet || f.cargo || g.cargo)) return false;
  if (f.at !== null || g.at !== null) return (f.cargo || g.cargo) && len(sub(f.pos, g.pos)) < 1.6;
  return f.seg[0] === g.seg[0] && f.seg[1] === g.seg[1] && len(sub(f.pos, g.pos)) < 2;
};
const foes = (f) => W.fleets.filter((g) => g.side !== f.side && g.ships.length && together(f, g));
const fortAt = (f) => {
  const s = f.at !== null && W.stars[f.at];
  return s && s.fort && s.fort.side !== f.side && s.fort.hp > 0 ? s.fort : null;
};
const besieged = (f) => fortAt(f);
// hit from two sides at once
const crossed = (g) => {
  if (!W.rules.cross) return false;
  const on = foes(g).filter((f) => f.from && !f.rout && !f.cargo);
  return on.some((a) => on.some((b) => a !== b && dot(a.from, b.from) < 0.1));
};
const might = (f) => f.ships.reduce((n, s) => n + (KIND[s.kind].cost * (0.4 + 0.6 * s.hp)) / s.max, 0);
// the star or stars a letter stands for, once one side holds them all
const holds = (side, letter) => {
  if (!W.rules.parts) return false;
  const l = W.stars.filter((s) => s.name[0] === letter);
  return l.length > 0 && l.every((s) => s.own === side);
};

// ---------- losing ships and nerve
const flee = (f) => {
  if (f.rout || f.cargo) return;
  f.rout = true;
  f.calm = 0;
  f.leave = true;
  const from = f.at ?? (f.s < long(...f.seg) / 2 ? f.seg[0] : f.seg[1]),
    safe = W.stars.filter((s) => s.i !== from && s.own === f.side && !W.fleets.some((g) => g.side !== f.side && g.at === s.i && !g.cargo)),
    any = next(from).map((i) => W.stars[i]),
    to = (safe.length ? safe : any).reduce((a, b) => (W.far[from][b.i] < W.far[from][a.i] ? b : a));
  send(f, to.i);
  W.bursts.push({ p: f.pos, t: 0, big: true, side: f.side });
  if (W.rules.nerve)
    for (const g of W.fleets) if (g !== f && g.side === f.side && !g.cargo && len(sub(g.pos, f.pos)) < 12) shake(g, 0.35);
};
const shake = (f, by) => {
  f.nerve -= by;
  if (W.rules.nerve && f.nerve <= 0) flee(f);
};
const sink = (s, f) => {
  f.ships.splice(f.ships.indexOf(s), 1);
  if (!f.cargo && !s.fake) W.lost[f.side]++;
  W.bursts.push({ p: s.pos ?? f.pos, t: 0, side: f.side });
  if (f.cargo) W.ore[other(f.side)] += 8;
  if (W.rules.salvage && !f.cargo && Math.random() < 0.6) W.hulks.push({ p: s.pos ?? f.pos, kind: s.kind, h: 0 });
  if (!f.ships.length) return;
  if (s.lead) {
    // half of them scatter for good
    for (const x of f.ships.filter((_, i) => i % 2)) W.bursts.push({ p: x.pos ?? f.pos, t: 0, side: f.side });
    W.lost[f.side] += Math.floor(f.ships.length / 2);
    f.ships = f.ships.filter((_, i) => !(i % 2));
    flee(f);
  } else shake(f, 1.2 / Math.max(6, f.full));
};
const hurt = (s, f, n) => {
  s.hp -= n;
  if (s.hp <= 0 && f.ships.includes(s)) sink(s, f);
};

const fire = (s, f, on, fort) => {
  const own = KIND[s.kind],
    star = f.at !== null ? W.stars[f.at] : null;
  let n = own.dmg;
  if (f.charge > 0) n *= 1 + 2.2 * f.charge;
  if (W.rules.tired) n *= 1.5 - 1.1 * f.tired;
  if (holds(f.side, 'C')) n *= 1.4;
  // a shield takes everything until it is down
  if (fort && (fort.kind === 'shield' || (fort.kind === 'guns' && Math.random() < (on.length ? 0.4 : 1)))) {
    fort.hp -= n * FORT[fort.kind].takes[s.kind];
    W.shots.push({ a: s.pos, b: add(star.p, [Math.random() - 0.5, 0, Math.random() - 0.5]), side: f.side, t: 0 });
    return;
  }
  if (!on.length) return;
  const g = pick(on);
  let t = pick(g.ships);
  if (W.rules.lead) {
    // the others screen the lead ship, unless you come at it from two sides
    const lead = g.ships.find((x) => x.lead);
    if (t === lead && g.ships.length > 3) t = pick(g.ships.filter((x) => x !== lead));
    if (lead && f.aim && Math.random() < (crossed(g) ? 0.8 : 0.3)) t = lead;
    else if (f.aim) n *= 0.6;
  }
  if (W.rules.sizes) n *= BEATS[s.kind]?.[t.kind] ?? 1;
  if (crossed(g)) n *= 1.8;
  W.shots.push({ a: s.pos, b: t.pos ?? g.pos, side: f.side, t: 0 });
  hurt(t, g, n);
};

// ---------- worlds
const steps = (i, side) => {
  const h = home(side);
  return h ? W.far[h.i][i] / 8 : 0;
};
const join = (star, side, s) => {
  const f = W.fleets.find((f) => f.side === side && f.at === star.i && !f.way.length && !f.cargo && !f.rout && !f.fake);
  if (f) {
    f.ships.push(s);
    f.full = Math.max(f.full, f.ships.length);
  } else muster(side, 'New ships', star.i, {}, { spare: true }).ships.push(s);
};
const PRICE = { small: 5, line: 10, big: 30, guns: 25, mines: 15, shield: 25 };
const build = (star, what) => {
  const side = star.own;
  if (!side || !(W.ore[side] >= PRICE[what]) || (FORT[what] && star.fort?.hp > 0)) return false;
  W.ore[side] -= PRICE[what];
  if (FORT[what]) star.fort = { kind: what, hp: FORT[what].hp, max: FORT[what].hp, cd: 0, side };
  else join(star, side, ship(what));
  return true;
};
// joined to its home through its own stars, with no enemy sitting on one of them
const fed = (star) => {
  const side = star.own,
    h = home(side),
    ok = (i) => W.stars[i].own === side && !W.fleets.some((f) => f.side !== side && f.at === i && !f.cargo),
    seen = new Set(h && ok(h.i) ? [h.i] : []);
  for (const i of seen) for (const j of next(i)) if (ok(j) || j === star.i) seen.add(j);
  return seen.has(star.i);
};

const worlds = (dt) => {
  for (const s of W.stars) {
    const here = W.fleets.filter((f) => f.at === s.i && !f.cargo && !f.rout && !f.fake && f.ships.length),
      sides = new Set(here.map((f) => f.side)),
      taker = sides.size === 1 ? [...sides][0] : '';
    if (s.fort && s.fort.hp <= 0) s.fort = null;
    if (taker && taker !== s.own && !s.fort) {
      s.hold += dt / (W.idea.take ?? 3);
      s.taker = taker;
      if (s.hold >= 1) Object.assign(s, { own: taker, hold: 0, make: 0 });
    } else s.hold = Math.max(0, s.hold - dt);
    if (W.rules.siege && s.fort) {
      s.fed = fed(s);
      s.fort.hp = Math.min(s.fort.max, s.fort.hp + (s.fed ? 9 : -s.fort.max / 26) * dt);
    }
    if (!s.own || sides.has(other(s.own))) continue;
    if (W.rules.grow) {
      s.make += dt / ((7 + 4 * steps(s.i, s.own)) / (holds(s.own, 'H') ? 2 : 1));
      if (s.make >= 1) {
        s.make = 0;
        join(s, s.own, ship('line'));
      }
    }
    if (W.rules.spend) W.ore[s.own] += dt * 0.7;
    if (W.rules.convoys && !s.home) {
      s.ship += dt;
      const h = home(s.own);
      if (s.ship > 6 && h?.own === s.own && road(s.i, h.i).every((i) => W.stars[i].own === s.own)) {
        s.ship = 0;
        send(muster(s.own, '', s.i, { cargo: 1 }, { cargo: true }), h.i);
      }
    }
    if (holds(s.own, 'B')) for (const f of here) for (const x of f.ships) x.hp = Math.min(x.max, x.hp + x.max * 0.05 * dt);
  }
};

const forts = (dt) => {
  for (const s of W.stars) {
    if (!s.fort) continue;
    const on = W.fleets.filter((f) => f.at === s.i && f.side !== s.fort.side && !f.cargo && f.ships.length);
    if (!on.length || (s.fort.cd -= dt) > 0) continue;
    const f = pick(on),
      t = pick(f.ships),
      { kind } = s.fort;
    if (kind === 'guns') {
      s.fort.cd = 0.22 / (W.rules.siege ? s.fort.max / 120 : 1);
      W.shots.push({ a: s.p, b: t.pos ?? f.pos, side: s.fort.side, t: 0 });
      hurt(t, f, 1.5 * FORT.guns.hurts[t.kind]);
    } else if (kind === 'mines') {
      s.fort.cd = 0.16;
      s.fort.hp--;
      W.bursts.push({ p: t.pos ?? f.pos, t: 0, side: s.fort.side });
      hurt(t, f, FORT.mines.hurts[t.kind]);
    }
  }
};

// ---------- moving
const speedOf = (f) => {
  let v = Math.min(...f.ships.map((s) => KIND[s.kind].speed));
  if (f.rout) v *= 1.6;
  if (holds(f.side, 'L')) v *= 1.5;
  if (f.slow) v *= f.slow;
  return v;
};
const travel = (f, dt) => {
  const to = f.way[0];
  if (to === undefined) return;
  if (f.at !== null) {
    const b = typeof to === 'object' ? (to.a === f.at ? to.b : to.a) : to;
    f.seg = [Math.min(f.at, b), Math.max(f.at, b)];
    f.s = f.at < b ? 0 : long(f.at, b);
    f.left = f.at;
    f.at = null;
  }
  const L = long(...f.seg),
    goal = typeof to === 'object' ? to.s : to === f.seg[1] ? L : 0,
    go = speedOf(f) * dt,
    gap = goal - f.s;
  f.run += Math.min(go, Math.abs(gap));
  f.s = Math.abs(gap) <= go ? goal : f.s + Math.sign(gap) * go;
  const [a, b] = f.seg.map((i) => W.stars[i].p);
  f.pos = add(a, sub(b, a), f.s / L);
  f.from = mul(unit(sub(b, a)), -Math.sign(gap) || -1);
  if (f.s !== goal) return;
  f.way.shift();
  f.came = W.t;
  if (typeof to !== 'object') {
    f.at = to;
    f.seg = null;
    f.pos = W.stars[to].p;
  }
};

// where each ship of a fleet flies: a loose ball, on the side it came from while it fights
const flock = (f, on, dt) => {
  let mid = f.pos;
  const first = on.length && on.every((g) => g.came > f.came),
    fort = fortAt(f);
  if (on.length || fort) {
    const facing = first ? unit(on.reduce((v, g) => add(v, g.from ?? [0, 0, 0], -1), [0, 0, 0])) : (f.from ?? [0, 0, 1]);
    mid = add(mid, facing, 1.7);
  } else if (f.at !== null) {
    const mates = W.fleets.filter((g) => g.at === f.at && !g.cargo),
      a = 0.9 + mates.indexOf(f) * 2.1 + (f.side === 'us' ? Math.PI : 0);
    mid = add(mid, [Math.cos(a) * 1.7, 0, Math.sin(a) * 1.7]);
  }
  f.mid = f.mid ? add(f.mid, sub(mid, f.mid), Math.min(1, dt * 5)) : mid;
  const wide = on.length ? 0.5 : 0.36;
  f.ships.forEach((s, k) => {
    const h = 1 - (2 * (k + 0.5)) / Math.max(1, f.ships.length),
      r = wide * Math.cbrt(f.ships.length) * (s.kind === 'big' ? 1.1 : 1),
      a = k * 2.4 + W.t * (on.length ? 0.9 : 0.25),
      w = Math.sqrt(1 - h * h),
      to = s.lead && f.from ? add(f.mid, f.from, r + 0.5) : add(f.mid, [Math.cos(a) * w * r, Math.sin(a) * w * r, h * r]);
    s.pos = s.pos ? add(s.pos, sub(to, s.pos), Math.min(1, dt * 6)) : to;
  });
};

// ---------- what the enemy does: goes for the nearest thing it can beat
const think = () => {
  const { ai } = W.idea;
  if (ai === false) return;
  if (typeof ai === 'function') return ai();
  for (const f of W.fleets) {
    if (f.side !== 'them' || f.cargo || f.rout || f.at === null || !f.ships.length) continue;
    const on = foes(f);
    if (W.rules.tired && on.length && f.tired > 0.75) {
      const back = next(f.at).filter((i) => W.stars[i].own === 'them');
      if (back.length) send(f, pick(back));
      continue;
    }
    if (W.rules.lead) f.aim = f.id % 2 === 0;
    if (f.way.length || on.length || fortAt(f) || (W.rules.tired && f.tired > 0.2)) continue;
    if (W.rules.missiles && f.salvos >= 1 && Math.random() < 0.35) {
      const to = next(f.at).find((i) => W.fleets.some((g) => g.side === 'us' && g.at === i && !g.cargo));
      if (to !== undefined) {
        launch(f, to);
        continue;
      }
    }
    const mine = might(f);
    let best = 0,
      to = null;
    for (const s of W.stars) {
      if (s.i === f.at) continue;
      const against = W.fleets.filter((g) => g.side === 'us' && g.at === s.i && !g.cargo).reduce((n, g) => n + (g.fake ? 120 : might(g)), 0),
        walls = s.fort && s.fort.side === 'us' ? 50 : 0,
        near = W.fleets.some((g) => g.side === 'us' && !g.cargo && len(sub(g.pos, s.p)) < 8);
      if (against + walls > mine * 1.15) continue;
      if (!against && W.fleets.some((g) => g !== f && g.side === 'them' && g.way.at(-1) === s.i)) continue;
      const v = (s.own === 'them' ? (near ? 1.5 : -9) : s.own === 'us' ? 5 : 4) + (s.home === 'us' ? 2 : 0) - W.far[f.at][s.i] * 0.16 + Math.random();
      if (v > best) [best, to] = [v, s.i];
    }
    if (to !== null) send(f, to);
  }
  if (W.rules.spend) {
    const s = pick(W.stars.filter((s) => s.own === 'them'));
    if (s) build(s, W.ore.them > 45 ? pick(['big', 'guns', 'shield']) : pick(['small', 'line', 'line', 'mines', 'wait', 'wait']));
  }
  if (holds('them', 'T') && W.sting.them <= 0) {
    const t = W.fleets.filter((f) => f.side === 'us' && f.at !== null && !f.cargo).sort((a, b) => might(b) - might(a))[0];
    if (t) sting('them', t.at);
  }
};

// ---------- things you set off yourself
const launch = (f, to) => {
  if (f.at === null || f.salvos < 1 || !linked(f.at, to)) return false;
  f.salvos--;
  W.salvos.push({ side: f.side, a: f.at, b: to, s: 0, n: 10 });
  return true;
};
const sting = (side, i) => {
  if (!holds(side, 'T') || W.sting[side] > 0) return false;
  W.sting[side] = 25;
  W.bursts.push({ p: W.stars[i].p, t: 0, side: other(side), huge: true });
  for (const f of W.fleets.filter((f) => f.side !== side && f.at === i)) for (const s of [...f.ships]) hurt(s, f, s.max * 0.45);
  return true;
};
const decoy = (f) => {
  if (f.at === null || f.fake || W.fleets.some((g) => g.side === f.side && g.fake)) return null;
  const g = muster(f.side, 'Decoy', f.at, { line: 10 }, { fake: true });
  for (const s of g.ships) s.fake = true;
  return g;
};
const halve = (f) => {
  if (f.at === null || f.ships.length < 2 || foes(f).length) return null;
  const g = muster(f.side, f.name.replace(/ B?$/, '') + ' B', f.at, {});
  g.ships = f.ships.filter((_, i) => i % 2);
  f.ships = f.ships.filter((_, i) => !(i % 2));
  g.full = g.ships.length;
  f.full = f.ships.length;
  if (W.rules.lead) crown(g.ships.some((s) => s.lead) ? f : g);
  return g;
};

const missiles = (dt) => {
  for (const m of W.salvos) {
    const L = long(m.a, m.b);
    m.s += dt * 6;
    m.p = add(W.stars[m.a].p, sub(W.stars[m.b].p, W.stars[m.a].p), Math.min(1, m.s / L));
    if (m.s < L) continue;
    m.done = true;
    const on = () => W.fleets.filter((f) => f.side !== m.side && f.at === m.b && f.ships.length),
      guard = on().reduce((n, f) => n + f.ships.filter((s) => s.kind === 'small').length, 0),
      star = W.stars[m.b];
    for (let i = 0; i < m.n - guard * 1.2; i++) {
      const f = pick(on());
      if (f) hurt(pick(f.ships), f, 6);
      else if (star.fort && star.fort.side !== m.side) star.fort.hp -= 4;
    }
    W.bursts.push({ p: star.p, t: 0, side: other(m.side), big: true });
  }
  W.salvos = W.salvos.filter((m) => !m.done);
};
const wrecks = (dt) => {
  for (const h of W.hulks) {
    const near = W.fleets.filter((f) => !f.cargo && !f.rout && !f.fake && len(sub(f.pos, h.p)) < 3.2),
      sides = new Set(near.map((f) => f.side));
    if (sides.size !== 1) continue;
    h.side = near[0].side;
    h.h += dt / 2.5;
    if (h.h < 1) continue;
    h.done = true;
    near[0].ships.push(ship(h.kind, { hp: KIND[h.kind].hp / 2, pos: h.p }));
    near[0].full = Math.max(near[0].full, near[0].ships.length);
  }
  W.hulks = W.hulks.filter((h) => !h.done);
};

let thought = 0;
const step = (dt) => {
  W.t += dt;
  if ((thought += dt) > 1.2) {
    thought = 0;
    if (!W.over) think();
  }
  for (const f of [...W.fleets]) {
    if (!f.ships.length) continue;
    const on = foes(f),
      fort = fortAt(f),
      real = on.filter((g) => !g.cargo),
      busy = real.length > 0 || !!fort;
    if (f.fake && busy) {
      f.ships = [];
      W.bursts.push({ p: f.pos, t: 0, big: true, side: f.side });
      continue;
    }
    if (!busy) f.leave = f.rout;
    if (busy && !f.fighting) f.charge = W.rules.run ? Math.min(1.6, f.run / 14) : 0;
    f.fighting = busy;
    f.charge = Math.max(0, f.charge - (busy ? dt / 3.5 : 0));
    if (!f.way.length || busy) f.run = 0;
    if (f.cargo || !busy || f.leave) travel(f, dt);
    flock(f, on, dt);
    if (!f.cargo && !f.rout && !f.leave && (on.length || fort))
      for (const s of [...f.ships]) {
        if ((s.cd -= dt) > 0) continue;
        s.cd = 0.8 + Math.random() * 0.4;
        fire(s, f, on.filter((g) => g.ships.length), fort);
      }
    f.tired = Math.min(1, Math.max(0, f.tired + (busy ? dt / 9 : -dt / 7)));
    if (crossed(f)) shake(f, 0.07 * dt);
    if (!busy && !f.rout) f.nerve = Math.min(1, f.nerve + 0.04 * dt);
    if (f.rout && !f.way.length && f.at !== null && (f.calm += dt) > 7) {
      Object.assign(f, { rout: false, leave: false, nerve: 0.7 });
      if (W.rules.lead && !f.ships.some((s) => s.lead)) crown(f);
    }
    if (f.at !== null && W.stars[f.at].own === f.side) f.salvos = Math.min(3, f.salvos + dt / 9);
    if (f.cargo && !f.way.length) {
      W.ore[f.side] += 8;
      f.ships = [];
      if (!W.rules.spend && W.ore[f.side] >= 10) {
        W.ore[f.side] -= 10;
        join(home(f.side), f.side, ship('line'));
      }
    }
  }
  // spare ships fall in with a fleet that is there
  for (const f of W.fleets.filter((f) => f.spare && f.at !== null && !f.way.length)) {
    const g = W.fleets.find((g) => g !== f && g.side === f.side && g.at === f.at && !g.way.length && !g.cargo && !g.fake && !g.rout && g.ships.length);
    if (!g || g.ships.length > 30) continue;
    g.ships.push(...f.ships);
    g.full = Math.max(g.full, g.ships.length);
    f.ships = [];
  }
  worlds(dt);
  forts(dt);
  missiles(dt);
  wrecks(dt);
  W.sting.us -= dt;
  W.sting.them -= dt;
  for (const l of [W.shots, W.bursts]) for (const s of l) s.t += dt;
  W.shots = W.shots.filter((s) => s.t < 0.14);
  W.bursts = W.bursts.filter((s) => s.t < (s.huge ? 1.2 : 0.5));
  W.fleets = W.fleets.filter((f) => f.ships.length);
  if (W.rules.fog)
    for (const f of W.fleets)
      f.seen = f.side === 'us' || W.fleets.some((g) => g.side === 'us' && len(sub(g.pos, f.pos)) < 6.5) || W.stars.some((s) => s.own === 'us' && len(sub(s.p, f.pos)) < 5);
  if (W.over) return;
  const alive = (side) => W.fleets.some((f) => f.side === side && !f.cargo && !f.fake),
    makes = (side) => (W.rules.grow || W.rules.spend || W.rules.convoys) && W.stars.some((s) => s.own === side);
  if (W.idea.goal)
    for (const side of ['us', 'them']) if (W.stars.filter((s) => s.own === side).length >= W.idea.goal) return void (W.over = side === 'us' ? 'won' : 'lost');
  W.over = W.idea.end?.() ?? (!alive('us') && !makes('us') ? 'lost' : !alive('them') && !makes('them') && !W.stars.some((s) => s.fort?.side === 'them') ? 'won' : undefined);
};
