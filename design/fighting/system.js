// ---------- a whole system: planets far apart, each with a battlefield round it, and fleets that take time between them
const SIZES = [
  { name: 'Small', k: 1, pace: 2 },
  { name: 'Big', k: 5, pace: 5 },
  { name: 'Vast', k: 25, pace: 11 },
]; // `pace` is how fast time goes with the whole system in view, against a battle up close
const BATTLE = {
  id: 'system',
  name: 'Inside a system',
  idea: 'Zoom out to send fleets from planet to planet, and zoom in to fight. Time runs faster the further out you are.',
  try: 'Select a fleet and time stops. Click a planet or an enemy, and the way there is worked out for you. The ring on an enemy\'s way is the soonest you can meet it. Anywhere on the dots after that, you get there first and wait for it. In the window, drag the mark round the ball to choose the side to come in from. Orange is where it is weak, and past the edge is the far side. Click the same place again to send, or press Enter.',
};
const ORBITS = [
    { name: 'I', R: 62, a: 2.6, own: 'us', level: 0, moons: [], axis: tilted(1, 0.5) },
    { name: 'II', R: 98, a: 4.1, own: 'us', level: 1, moons: [[9, 1]], axis: tilted(2.6, 1.1) },
    { name: 'III', R: 140, a: 0.9, own: '', level: 1, moons: [], axis: tilted(4.4, 1.2) },
    { name: 'IV', R: 185, a: 5.5, own: '', level: 2, moons: [[7.5, 2], [11, 4]], axis: tilted(0.4, 0.8) },
    { name: 'V', R: 236, a: 0.1, own: 'them', level: 1, moons: [[8, 5]], axis: tilted(3.2, 0.7) },
    { name: 'VI', R: 290, a: 3.3, own: 'them', level: 1, moons: [], axis: tilted(5.5, 1) },
  ],
  // the planet each starts at, and how far up or down it comes in from
  FORCES = [
    ['us', 'First', 9, 0, 0.2],
    ['us', 'Second', 8, 0, 1],
    ['us', 'Third', 8, 1, -0.9],
    ['us', 'Fourth', 6, 1, 0.5],
    ['them', 'Hammer', 9, 4, -0.2, 'cone'],
    ['them', 'Anvil', 8, 4, -1, 'cylinder'],
    ['them', 'Tongs', 8, 5, 0.9],
    ['them', 'Bellows', 6, 5, -0.5, 'cone'],
  ];

let SYS; // the space of the whole system. Its bodies are the planets, and any fight in the open

const openSystem = (size) => {
  const { k } = size;
  // the innermost planet goes round in about 75 seconds with everything in view, whatever the size
  B = SYS = space({ star: true, size, pull: (0.084 / size.pace) ** 2 * (62 * k) ** 3, inner: 20 * k, outer: 420 * k, lane: [32 * k, 330 * k], thrust: 0.47, swoop: 4 * Math.sqrt(k), tick: 0.6 * Math.sqrt(k), room: 18, due: 0, bare: { us: 0, them: 0 } });
  for (const p of ORBITS) {
    const R = p.R * k,
      planet = { name: p.name, body: true, a: p.a, R, turn: spin(SYS.pull, R), pull: 0 };
    planet.pos = bodyAt(planet, 0);
    planet.field = battlefield({
      planet,
      core: { core: true, body: true, name: p.name, pos: [0, 0, 0], v: [0, 0, 0], own: p.own, level: p.level, axis: p.axis, hp: p.own ? GUNS[p.level].hp : 0, hold: 0, cd: 0 },
      bodies: p.moons.map(([R, a]) => ({ body: true, moon: true, R, a, turn: spin(14, R), pull: 1.5, pos: mul(flat(a), R) })),
      due: 0,
    });
    SYS.bodies.push(planet);
  }
  for (const [side, name, n, at, lift, shape] of FORCES) {
    const f = raise(side, name, n, shape),
      { field } = SYS.bodies[at],
      a = fleets().length * 2.1;
    f.lift = lift;
    f.pos = mul(unit([...flat(a).slice(0, 2), lift]), 7);
    f.v = mul(square(unit(f.pos), [Math.sin(a), Math.cos(a), 0.4]), 1.4);
    f.in = field;
    field.fleets.push(f);
    B = field;
    circleRound(f);
    settleShips(f, 99);
  }
  settleFields();
};
const fields = () => SYS.bodies.map((b) => b.field),
  fleets = () => [...SYS.fleets, ...fields().flatMap((z) => z.fleets)],
  whole = (f) => (f.in === SYS ? f.pos : add(f.in.pos, f.pos)), // where a fleet is in the system
  foesIn = (z, side) => z.fleets.filter((f) => f.side !== side),
  fought = (z) => new Set(z.fleets.map((f) => f.side)).size === 2 || (!!z.core?.own && z.core.hp > 0 && foesIn(z, z.core.own).length > 0),
  weight = (list) => list.reduce((n, f) => n + f.ships.length + 4, 0);

// ---------- from one space to another. Where a fleet is and how fast it goes stay the same
const shift = (f, to) => {
  const from = f.in,
    k = to === SYS ? 1 : -1,
    z = to === SYS ? from : to;
  from.fleets.splice(from.fleets.indexOf(f), 1);
  f.pos = add(f.pos, z.pos, k);
  f.v = add(f.v, z.v, k);
  f.in = to;
  to.fleets.push(f);
  B = to;
  circleRound(f);
};
const enter = (f, body) => {
  const next = f.next;
  f.next = null;
  f.stay = false;
  shift(f, body.field);
  // whatever speed it came with, it pulls up for the fight
  if (len(f.v) > 3) f.v = mul(unit(f.v), 3);
  circleRound(f);
  if (body.field.pull) f.ring.R = 7;
  if (next && (next.to.core || body.field.fleets.includes(next.to))) order(f, next.to, next.dir);
  B = SYS;
};
// a place on an enemy's way to wait for it, where it will be at a time
const ambush = (e, at) => {
  const on = (at - e.plan.since) / SYS.tick;
  return { pos: onCourse(e.plan, on).p, v: [0, 0, 0], wait: { e, plan: e.plan, on, at } };
};
// the enemy that a fleet is after, whether it goes to meet it or waits for it
const prey = (to) => to?.wait?.e ?? (to?.ships ? to : null);
// whoever waits for an enemy, or is about to, keeps to its way, and fights once it comes
const lurk = () => {
  for (const f of [...SYS.fleets]) {
    const to = f.in === SYS && (f.with ?? f.plan)?.to;
    if (!to?.wait) continue;
    const { e, plan, on, at } = to.wait,
      dir = f.with?.d ?? f.plan.dir;
    if (e.lead.hp <= 0) circleRound(f);
    // it was stopped or sent elsewhere, so they go after it
    else if (e.in !== SYS || e.plan !== plan || (f.plan && SYS.t > at + SYS.tick * 2)) dispatch(f, e.in === SYS ? e : e.in.planet) || circleRound(f);
    else {
      to.pos = onCourse(plan, on).p;
      if (f.with && SYS.t >= at) landfall(f, e, dir);
    }
  }
};
// a course across the system has ended
const landfall = (f, to, dir) => {
  if (to.field) enter(f, to);
  else if (to.wait) hold(f, to, dir);
  else if (fleetTo(to) && to.in === SYS && apart(to.pos, f.pos) < 12) {
    // it caught another, so they fight where they are
    const body = { name: '', body: true, adrift: true, pos: to.pos, v: to.v, pull: 0 };
    body.field = battlefield({ planet: body, pull: 0, inner: 0, lane: [3, 9], pos: to.pos, v: to.v });
    SYS.bodies.push(body);
    // whoever flies close by is caught in it too
    const near = SYS.fleets.filter((g) => g !== f && g !== to && apart(g.pos, to.pos) < EDGE * 2);
    enter(to, body);
    f.next = { to, dir };
    for (const g of [f, ...near]) enter(g, body);
  } else circleRound(f);
};
// what it was going to has gone somewhere else
const follow = (f) => {
  const { to, dir } = f.plan;
  circleRound(f);
  if (to.lead.hp <= 0) return;
  if (to.in.planet) dispatch(f, to.in.planet, null, undefined, { to, dir });
};
// the side of a battlefield that a fleet comes in from: the way it came, but from above or below
const entry = (f, body) => unit(add(unit(sub(f.pos, body.pos)), [0, 0, f.lift]));
// a fleet as it would be if it left its battlefield now, to try courses with
const outside = (f) => (f.in === SYS ? f : { ...f, pos: whole(f), v: add(f.v, f.in.v), with: null, plan: null });
// a course across the system. If what it is after would be somewhere else by then, it goes there instead
const passage = (f, to, dir, more) => {
  B = SYS;
  const g = outside(f),
    c = course(g, to, dir ?? entry(g, to), more);
  return c ?? (fleetTo(to) && to.plan?.to.field ? passage(f, to.plan.to, null, more) : null);
};
// send one across the system, and say what it should do when it gets there
const dispatch = (f, to, dir, planned = passage(f, to, dir), next = null) => {
  if (!planned) return false;
  if (f.in !== SYS) shift(f, SYS);
  B = SYS;
  f.next = planned.to === to ? next : { to, dir: planned.dir };
  return order(f, planned.to, planned.dir, planned);
};

// ---------- swinging past a planet. Its pull turns a fleet without costing any push, less the faster it goes by, and
// throws it on harder than its engines could. That is more than a real planet would do, so that it is worth planning
const FLING = 2.5; // how hard the throw is, against the engines
// going by a planet: how fast the planet goes there, how the fleet goes `by` as the planet sees it, and the `most` it can turn
const passing = (body, pos, speed) => {
  const v = mul(cross([0, 0, 1], pos), body.turn),
    by = sub(speed, v),
    gentle = 2 * Math.sqrt(SYS.thrust * 62 * SYS.size.k);
  return { body, pos, v, by, most: 2 * Math.asin(1 / (1 + (len(by) / gentle) ** 2)) };
};
// how a fleet comes to a planet it swings past, `at` ticks from now or as soon after as it can. `aside` is where it goes by
const approach = (f, body, at = 0, aside = [0, 0, 0]) => {
  B = SYS;
  const c = course(outside(f), { ...body, field: null, past: body }, aside, { least: at, plain: true, hard: 1 });
  if (!c) return null;
  return { ...c, pass: { n: c.n, ...passing(body, c.path[c.n], c.vel[c.n]) } };
};
// the speed it leaves with that is best for getting to a place with a speed, or with any if that is null
const leaving = ({ pos, v, by, most }, end, T) => {
  const d = sub(end.p, pos),
    want = end.v ? sub(mul(d, 2 / T), end.v) : mul(d, 1 / T);
  return add(v, towards(unit(by), unit(sub(want, v)), most), len(by));
};
// the hardest push on the way from one place and speed to another
const effort = (p, v, end, T) => {
  const D = sub(sub(end.p, p), mul(v, T));
  if (!end.v) return (3 * len(D)) / T ** 2;
  const E = sub(end.v, v),
    b = mul(sub(mul(E, T / 2), D), 12 / T ** 3),
    a = add(mul(E, 1 / T), b, -T / 2);
  return Math.max(len(a), len(add(a, b, T)));
};
// a course past a planet to something else, that takes at least so many ticks
const swing = (f, body, to, dir, { at = 0, least = 0, firm } = {}) => {
  let first = approach(f, body, at);
  if (!first) return null;
  const { n, pass } = first,
    there = track(to, LONGEST + 1).slice(n),
    way = unit(sub(there[0], pass.pos));
  for (let m = Math.max(5, least - n); n + m <= LONGEST; m += m < 20 ? 1 : 3) {
    const T = m * SYS.tick,
      side = to.field && !firm ? unit(add(unit(sub(pass.pos, there[m])), [0, 0, f.lift])) : dir,
      end = meet(null, to, side, way, there, m, firm),
      v = leaving(pass, end, T);
    if (effort(pass.pos, v, end, T) > SYS.thrust * FLING) continue;
    // it goes by on the far side from where it turns to
    const past = approach(f, body, n, mul(unit(sub(first.vel[n], v)), EDGE));
    if (past?.n === n) first = past;
    const next = solve({ p: first.path[n], v }, end, m, [0, 0, 0]);
    if (!next || !clear(next.path, to, n)) continue;
    const vel = [...first.vel, ...next.vel.slice(1)];
    vel[n] = mul(add(first.vel[n], v), 0.5);
    return { ...first, path: [...first.path, ...next.path.slice(1)], vel, n: n + m, T: (n + m) * SYS.tick, to, dir: side, way, firm };
  }
  return null;
};
// about how soon a fleet could be somewhere by swinging past a planet, without working out the whole course
const guess = (f, body, to, dir, firm, most) => {
  const g = outside(f),
    { tick, thrust } = SYS,
    past = track(body, most),
    there = track(to, LONGEST + 1);
  let best = null;
  // passing it later can be better, since it is somewhere else by then and a slower fleet turns more
  for (let n = 20; n < (best?.n ?? most) - 5; n += 5) {
    const T = n * tick,
      p = past[n];
    if (effort(g.pos, g.v, { p, v: null }, T) > thrust) continue;
    const pass = passing(body, p, add(mul(sub(p, g.pos), 1.5 / T), g.v, -0.5));
    for (let m = 5; n + m < (best?.n ?? most); m += 3) {
      const end = meet(null, to, dir, unit(sub(there[n + m], p)), there, n + m, firm);
      if (effort(p, leaving(pass, end, m * tick), end, m * tick) > thrust * FLING) continue;
      best = { body, at: n, n: n + m };
      break;
    }
  }
  return best;
};
// the soonest each of several fleets can get to its side of something: straight there, or past a planet if that saves
// enough time. A side is a `dir`, and whether you are `firm` about it. `was` is how they went a moment ago, which they
// keep to unless another way is clearly better, so that it does not swap about while you turn a side
const waysTo = (list, to, sides, was = []) => {
  B = SYS;
  return list.map((f, i) => {
    const { dir, firm } = sides[i],
      straight = course(outside(f), to, dir, { firm }),
      via = was.find((w) => w.f === f)?.past?.body,
      limit = (b) => (straight ? Math.min(LONGEST, Math.floor(straight.n * (b === via ? 1.07 : 0.93)) - 2) : LONGEST),
      best = (l) => l.sort((a, b) => a.n * (a.body === via ? 0.93 : 1) - b.n * (b.body === via ? 0.93 : 1)),
      tries = best(
        best(
          SYS.bodies
            .filter((b) => !b.adrift && b !== to && b !== to.plan?.to && b.field !== f.in)
            .map((b) => guess(f, b, to, dir, firm, limit(b)))
            .filter(Boolean),
        )
          .slice(0, 2)
          .map(({ body, at }) => ({ body, at, n: swing(f, body, to, dir, { at, firm })?.n }))
          .filter(({ body, n }) => n < limit(body)),
      );
    return { f, to, dir, firm, straight: straight?.n ?? Infinity, past: tries[0], n: tries[0]?.n ?? straight?.n ?? Infinity };
  });
};
// a course for each of them that gets there at tick n, or as soon after as they all can. With time to spare they go straight
const arriveAt = (ways, n) => {
  B = SYS;
  const go = (n) =>
      ways.map(({ f, to, dir, firm, straight, past }) => (past && n < straight && swing(f, past.body, to, dir, { at: past.at, least: n, firm })) || course(outside(f), to, dir, { least: n, firm })),
    last = (cs) => Math.max(...cs.map((c) => c?.n ?? 0)),
    cs = go(n);
  return last(cs) > n && ways.length > 1 ? go(last(cs)) : cs;
};

// the battles that are coming: where, in how many seconds, how strong each side will be, and what an order to join is about
const coming = () => {
  const found = [];
  const goal = (f) => prey((f.with ?? f.plan)?.to) ?? f.plan?.to;
  for (const f of SYS.fleets) {
    const order = f.with ?? f.plan;
    if (!order || order.alone) continue;
    const to = goal(f),
      { wait } = order.to,
      { field } = to,
      left = (wait ? wait.at : f.plan.since + (f.plan.path.length - 1) * SYS.tick) - SYS.t,
      pos = wait ? order.to.pos : f.plan.path.at(-1),
      also = (side) => SYS.fleets.filter((g) => g.side === side && goal(g) === to),
      foes = field ? [...foesIn(field, f.side), ...also(other(f.side))] : fleetTo(to) ? [to] : [],
      guns = field?.core?.own === other(f.side) ? 6 : 0;
    if (!foes.length && !guns) continue;
    const old = found.find((b) => b.to === to),
      sides = { [f.side]: weight(also(f.side)) + (field ? weight(fleetsIn(field, f.side)) : 0), [other(f.side)]: weight(foes) + guns };
    // several on their way to one place make one battle, from when the first gets there
    if (!old) found.push({ to, left, pos, at: wait?.at, sides });
    else if (left < old.left) Object.assign(old, { left, pos, at: wait?.at });
  }
  return found.filter((b) => !b.to.field || !fought(b.to.field));
};

const settleFields = () => {
  for (const b of SYS.bodies) Object.assign(b.field, { pos: b.pos, v: b.adrift ? b.v : bodySpeed(b) });
};

// ---------- where the enemy sends its fleets. It picks a place, and sends as many as that needs, to arrive together
const command = () => {
  const mine = fleets().filter((f) => f.side === 'them'),
    coming = (b) => weight(mine.filter((f) => f.in === SYS && f.plan?.to === b)),
    free = mine.filter((f) => {
      if (f.in === SYS) return !f.plan;
      const foes = weight(foesIn(f.in, 'them'));
      // it leaves a battle that is lost, and stays in any other
      return foes ? foes > weight(fleetsIn(f.in, 'them')) * 2.2 : !f.in.core || f.in.core.own === 'them';
    });
  if (!free.length) return;
  const worth = (b) => {
    const z = b.field,
      foes = weight(foesIn(z, 'them')),
      ours = z.core?.own === 'them',
      help = coming(b) + weight(fleetsIn(z, 'them')),
      near = free.filter((f) => f.in !== z).sort((f, h) => apart(whole(f), b.pos) - apart(whole(h), b.pos)),
      go = [];
    // nothing to do there, or enough are on their way
    if (!near.length || (ours && !foes) || help > foes * 1.2 + 4) return null;
    while (near.length && help + weight(go) < foes * 1.2 + 6) go.push(near.shift());
    if (help + weight(go) < foes * 1.05) return null;
    return { b, go, good: (ours ? 16 : z.core ? 10 : 6) - foes * 0.15 - (apart(whole(go[0]), b.pos) / (100 * SYS.size.k)) * 3 + Math.random() * 3 };
  };
  const best = SYS.bodies.map(worth).filter(Boolean).sort((a, b) => b.good - a.good)[0];
  if (!best) return;
  B = SYS;
  const ghosts = best.go.map(outside),
    dirs = ghosts.map((f) => entry(f, best.b)),
    cs = courses(ghosts, best.b, dirs);
  best.go.forEach((f, i) => cs[i] && dispatch(f, best.b, dirs[i], cs[i]));
};
const fleetsIn = (z, side) => z.fleets.filter((f) => f.side === side);

// ---------- a moment of the whole system
const pass = (dt) => {
  B = SYS;
  for (const b of SYS.bodies) {
    if (!b.adrift) continue;
    // a fight in the open slows down until it circles the star like everything else
    const R = len(b.pos),
      round = mul(square(unit(b.pos), b.v), spin(SYS.pull, R) * R);
    b.v = add(b.v, sub(round, b.v), Math.min(1, dt * 0.4));
    b.pos = add(b.pos, b.v, dt);
  }
  fight(dt);
  lurk();
  settleFields();
  for (const z of fields()) {
    B = z;
    fight(dt);
    // planets make small ships, which join whichever fleet there has the fewest
    if (z.core?.own && (z.due += dt) > 9) {
      z.due = 0;
      const f = fleetsIn(z, z.core.own).sort((a, b) => a.ships.length - b.ships.length)[0];
      if (f && f.ships.length < 12) f.ships.push({ ...recruit(mul(f.pos, -1)), pos: [0, 0, 0] });
    }
  }
  // a fight in the open is over once one side is gone
  for (const b of SYS.bodies.filter((b) => b.adrift && !fought(b.field))) {
    for (const f of [...b.field.fleets]) shift(f, SYS);
    b.ended = true;
  }
  SYS.bodies = SYS.bodies.filter((b) => !b.ended);
  if ((SYS.due += dt) > 5) {
    SYS.due = 0;
    if (SYS.t > 12 && !SYS.over) command();
  }
  if (SYS.over) return;
  // with no planets left there is a while to win one back
  const beaten = (side) => {
    SYS.bare[side] = fields().some((z) => z.core?.own === side) ? 0 : SYS.bare[side] + dt;
    return SYS.bare[side] > LONGEST * SYS.tick || !fleets().some((f) => f.side === side);
  };
  SYS.over = beaten('us') ? 'lost' : beaten('them') ? 'won' : undefined;
};
// time goes in small steps, however fast it goes
const passTime = (dt) => {
  for (let left = dt; left > 1e-6; left -= 0.05) pass(Math.min(0.05, left));
};
