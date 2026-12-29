// ---------- a whole system: planets far apart, each with a battlefield round it, and fleets that take time between them
const SIZES = [
  { name: 'Small', k: 1, pace: 2 },
  { name: 'Big', k: 20, pace: 7 },
  { name: 'Vast', k: 25, pace: 11 },
]; // still to be picked from. `pace` is how fast time goes with the whole system in view, against a battle up close
const RIM = 620, // how far out the map goes
  LAST = 500, // and the last planet
  NAMES = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'],
  FEWEST = 3,
  // where they start, but the last one is always near where a fleet comes in
  ANGLES = [2.6, 4.1, 2.2, 5.5, 0.1, 3.4, 1.4, 4.8, 2.9, 6, 4.4],
  MOONS = [[], [[9, 1]], [], [[7.5, 2], [11, 4]], [[8, 5]]],
  // the planets of a system. Each is so many times as far out as the one before, with a wide gap in the middle if there
  // are enough of them. Crews get a bit further than the first two are ever apart, and the last planet is just too far out for them
  layout = (count) => {
    const first = 55 - Math.max(0, count - 6) * 2.9,
      gap = count > 4 ? Math.ceil((count - 1) / 2) : count,
      out = (times, i) => first * times ** (i < gap ? i : i + 1),
      reach = (times) => 1.2 * (first + out(times, 1));
    let times = 1;
    while (out(times, count - 2) + reach(times) * 1.02 < LAST) times += 0.001;
    return {
      reach: reach(times),
      planets: NAMES.slice(0, count).map((name, i) => {
        const last = i === count - 1;
        return { name, R: last ? LAST : out(times, i), a: last ? 0.55 : ANGLES[i], level: i ? (i % 4 === 3 && !last ? 2 : 1) : 0, moons: last ? [] : MOONS[i % 5], axis: tilted(1 + i * 1.6, 0.5 + ((i * 3) % 5) * 0.16) };
      }),
    };
  },
  // how many ships each has, and how far up or down it comes in from
  FORCES = [
    ['us', 'Alpha', 9, 0.2],
    ['us', 'Bravo', 8, 1],
    ['us', 'Charlie', 8, -0.9],
    ['us', 'Delta', 6, 0.5],
    ['them', 'Hammer', 9, -0.2, 'cone'],
    ['them', 'Anvil', 8, -1, 'cylinder'],
    ['them', 'Tongs', 8, 0.9],
    ['them', 'Bellows', 6, -0.5, 'cone'],
  ],
  // the ways a war can start: who holds each planet, and which one each fleet of a side is at. One that has none there
  // has just come to the edge
  garrison = (i, count) => Math.round((count - 2) * (1 - i / 4)),
  third = (count) => Math.floor(count / 3),
  STARTS = [
    { id: 'system', name: 'Attacking a system', own: () => 'them', at: { them: garrison } },
    { id: 'defend', name: 'Defending a system', own: () => 'us', at: { us: garrison } },
    {
      id: 'midway',
      name: 'Midway through an attack',
      own: (i, count) => (i < third(count) ? 'us' : i < count - third(count) ? '' : 'them'),
      at: { us: (i, count) => Math.min(i >> 1, third(count) - 1), them: (i, count) => Math.max(count - 2 + (i >> 1), count - third(count)) },
    },
  ],
  // the angle they come in at, and where each is in the group, ahead and to the side
  ARRIVE = 1,
  GROUP = [[10, 0], [0, 10], [0, -10], [-10, 0]];

const TEMPO = 6;
let SYS; // the space of the whole system. Its bodies are the planets, and any fight in the open

const openSystem = (size, { own, at }, count = 6) => {
  const { k } = size,
    { planets, reach } = layout(count),
    owners = planets.map((_, i) => own(i, count));
  // the innermost planet goes round in about 75 seconds with everything in view, whatever the size
  B = SYS = space({ star: true, size, pull: (0.084 / size.pace) ** 2 * (planets[0].R * k) ** 3, inner: 14 * k, outer: (RIM + 90) * k, lane: [22 * k, RIM * k], thrust: 0.47, crews: [], lost: [], swoop: 4 * Math.sqrt(k), tick: 0.6 * Math.sqrt(k), room: 18, due: 0, own: owners, reach: reach * k, crew: (CREW * count) / 6 });
  planets.forEach((p, i) => {
    const R = p.R * k,
      planet = { name: p.name, body: true, a: p.a, R, turn: spin(SYS.pull, R), pull: 0 };
    planet.pos = bodyAt(planet, 0);
    planet.field = battlefield({
      planet,
      core: { core: true, body: true, name: p.name, pos: [0, 0, 0], v: [0, 0, 0], own: owners[i], level: p.level, axis: p.axis, hp: owners[i] ? GUNS[p.level].hp : 0, hold: 0, cd: 0 },
      bodies: p.moons.map(([R, a]) => ({ body: true, moon: true, R, a, turn: spin(14, R), pull: 1.5, pos: mul(flat(a), R) })),
      due: 0,
      turn: 0,
    });
    SYS.bodies.push(planet);
  });
  const stops = [];
  FORCES.forEach(([side, name, n, lift, shape], i) => {
    const f = raise(side, name, n, shape),
      z = at[side] ? SYS.bodies[at[side](i % 4, count)].field : SYS;
    f.lift = lift;
    if (z === SYS) {
      // they fly in from outside the map, slowing down all the way
      const at = (R) => add(add(mul(flat(ARRIVE), R * k), flat(ARRIVE), -GROUP[i % 4][0]), flat(ARRIVE + TAU / 4), GROUP[i % 4][1]);
      f.pos = at(RIM + 15);
      f.v = mul(flat(ARRIVE), -4.5 * Math.sqrt(k));
      f.axis = unit(f.v);
      stops.push([f, { pos: at(RIM - 40), v: [0, 0, 0], stop: true }]);
    } else {
      const a = i * 2.1;
      f.pos = mul(unit([...flat(a).slice(0, 2), lift]), 7);
      f.v = mul(square(unit(f.pos), [Math.sin(a), Math.cos(a), 0.4]), 1.4);
    }
    f.in = z;
    z.fleets.push(f);
    B = z;
    circleRound(f);
    settleShips(f, 99);
  });
  SYS.pairs = pairs();
  settleFields();
  settleLinks();
  B = SYS;
  for (const [f, to] of stops) setOff(f, course(f, to, [0, 0, 0], { least: Math.round((2 * apart(f.pos, to.pos)) / len(f.v) / SYS.tick) }));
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
  f.next = f.clash = null;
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
const prey = (to) => to?.wait?.e ?? (to?.side === 'them' ? to : null);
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
// where to go to be with a fleet: where it is, or where it is going
const besides = (f) => {
  if (f.in !== SYS) return { to: f.in.planet };
  const to = (f.plan ?? f.with)?.to;
  return !to || to.stop ? { to: f } : to.wait ? { to: to.wait.e, at: to.wait.at } : { to };
};
// fleets that were told to stay together are picked and sent as one
const band = (f) => (f.team = f.team?.filter((g) => g.lead.hp > 0)) ?? [f];
const combine = (list) => {
  const all = [...new Set(list.flatMap(band))];
  for (const f of all) f.team = all;
};
// A clash is a battle away from any planet. It is there from when one fleet sets out to meet another, and gone once one
// side is. Until they meet it goes along with the fleet that is being met, and then it is a body that is adrift
const chasers = (f) => SYS.fleets.filter((g) => g.side !== f.side && [g.plan?.to, (g.plan ?? g.with)?.to?.wait?.e].includes(f)),
  clash = (f) => {
    // two that go to meet each other are one clash
    const g = f.plan?.to;
    if (f.side === 'us' && g?.ships && chasers(f).includes(g)) return clash(g);
    const used = [...SYS.fleets.map((f) => f.clash), ...SYS.bodies.filter((b) => b.adrift).map((b) => b.name)];
    return (f.clash ??= Array.from({ length: 26 }, (_, i) => `Clash ${String.fromCharCode(65 + i)}`).find((n) => !used.includes(n)));
  },
  // all of them: what to go to, and who is in it
  clashes = () => [
    ...SYS.bodies.filter((b) => b.adrift).map((b) => ({ to: b, name: b.name, who: b.field.fleets })),
    ...SYS.fleets.filter((f) => chasers(f).length && !(f.side === 'us' && chasers(f).includes(f.plan?.to))).map((f) => ({ to: f, name: clash(f), who: [f, ...chasers(f)] })),
  ];
// stays right at a place, facing the way it came
const stand = (f, to) => {
  hold(f, to, [0, 0, 0]);
  f.with.d = [0, 0, 0];
};
// a course across the system has ended
const landfall = (f, to, dir) => {
  if (to.field) enter(f, to);
  else if (to.stop) stand(f, to);
  else if (to.wait || to.link) hold(f, to, dir);
  else if (fleetTo(to) && to.side !== f.side && to.in === SYS && apart(to.pos, f.pos) < 12) {
    // it caught another, so they fight where they are
    const name = clash(to),
      body = { name, body: true, adrift: true, pos: to.pos, v: to.v, pull: 0 };
    body.field = battlefield({ planet: body, pull: 0, inner: 0, lane: [3, 9], pos: to.pos, v: to.v });
    SYS.bodies.push(body);
    // whoever flies close by is caught in it too
    const near = SYS.fleets.filter((g) => g !== f && g !== to && apart(g.pos, to.pos) < EDGE * 2);
    // it takes the name along from a fleet that it was after itself
    for (const g of SYS.fleets) if (g.clash === name) g.clash = null;
    enter(to, body);
    f.next = { to, dir };
    for (const g of [f, ...near]) enter(g, body);
  } else {
    circleRound(f);
    // one that stands still there, or is about to, is joined by doing the same next to it
    const spot = fleetTo(to) && (to.with ?? to.plan)?.to;
    if (spot?.stop) {
      const next = { ...spot, pos: add(spot.pos, sub(f.pos, to.pos)) },
        c = to.plan && course(f, next, [0, 0, 0]);
      return c ? setOff(f, c) : stand(f, next);
    }
    // those that meet out in the open go round the star together from then on
    const mate = SYS.fleets.find((g) => g !== f && g.side === f.side && g.ring && apart(g.pos, f.pos) < EDGE * 3);
    if (mate) f.ring = { ...mate.ring };
  }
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
  f.post = to.link ? to : null; // it goes back to its link after a fight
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
      end = meet(f, to, side, way, there, m, firm),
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
      const end = meet(f, to, dir, unit(sub(there[n + m], p)), there, n + m, firm);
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
            .filter((b) => !b.adrift && b !== to && b !== to.a && b !== to.b && b !== to.plan?.to && b.field !== f.in)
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

const settleFields = () => {
  for (const b of SYS.bodies) Object.assign(b.field, { pos: b.pos, v: b.adrift ? b.v : bodySpeed(b) });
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
  settleLinks();
  lurk();
  guard();
  for (const f of SYS.fleets) if (f.clash && !chasers(f).length) f.clash = null;
  settleFields();
  for (const z of fields()) {
    B = z;
    fight(dt);
  }
  sendCrews(dt);
  // a fight in the open is over once one side is gone
  for (const b of SYS.bodies.filter((b) => b.adrift && !fought(b.field))) {
    const left = [];
    for (const f of [...b.field.fleets]) {
      shift(f, SYS);
      if (f.post) dispatch(f, f.post);
      left.push(f);
    }
    b.ended = true;
    // whoever was still on the way there goes after an enemy that is left, or else to a friend
    for (const f of SYS.fleets.filter((f) => f.plan?.to === b)) {
      const to = left.find((g) => g.side !== f.side) ?? left[0];
      (to && dispatch(f, to)) || circleRound(f);
    }
  }
  SYS.bodies = SYS.bodies.filter((b) => !b.ended);
  // it gives an order every few seconds with everything in view, about as often as you can
  if ((SYS.due += dt) > TEMPO * SYS.size.pace) {
    SYS.due = 0;
    if (!SYS.over) command('them');
  }
  if (SYS.over) return;
  // one that had planets needs to keep one. One that came with none only has its fleets to lose
  const beaten = (side) => (SYS.own.includes(side) && !worlds().some((b) => owner(b) === side)) || !fleets().some((f) => f.side === side);
  SYS.over = beaten('us') ? 'lost' : beaten('them') ? 'won' : undefined;
};
// time goes in small steps, however fast it goes
const passTime = (dt) => {
  for (let left = dt; left > 1e-6; left -= 0.05) pass(Math.min(0.05, left));
};
