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
  // where they start, but the last one is always near the gate that a side comes in by
  ANGLES = [2.6, 4.1, 2.2, 5.5, 0.1, 3.4, 1.4, 4.8, 2.9, 6, 4.4],
  MOONS = [[], [[9, 1]], [], [[7.5, 2], [11, 4]], [[8, 5]]],
  // the most that an orbit leans, in degrees, and how much of that each planet has
  SLANTS = [0, 2, 4],
  LEANS = [1, 0.5, 0.8, 0.6, 0.9, 0.7],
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
        return { name, node: last ? 0.8 : i * 2.4, lean: LEANS[i % LEANS.length], R: last ? LAST : out(times, i), a: last ? 0.55 : ANGLES[i], level: i ? (i % 4 === 3 && !last ? 2 : 1) : 0, moons: last ? [] : MOONS[i % 5], axis: tilted(1 + i * 1.6, 0.5 + ((i * 3) % 5) * 0.16) };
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
  // the ways a war can start: who holds each planet, and which one each fleet of a side is at. A side that has none
  // comes in by its gate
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
  // which system this is in the sector, and the one that each side comes from. A gate to each system next to it stands
  // still, right in the direction of that system. Sunlight on its sails holds it up
  HERE = 'H1',
  FROM = { us: 'B1', them: 'C1' },
  GATE = 550, // how far out they are
  // where each fleet is in its group, ahead and to the side
  GROUP = [[10, 0], [0, 10], [0, -10], [-10, 0]],
  gatesOf = (name, size) => {
    const at = (n) => SECTOR.stars[n].slice(0, 3);
    return SECTOR.links
      .split(' ')
      .map((l) => l.split('-'))
      .filter((l) => l.includes(name))
      .map(([a, b]) => {
        const to = a === name ? b : a,
          way = unit(sub(at(to), at(name)));
        // fleets fly through at the speed `out`
        return { gate: true, name: to, way, pos: mul(way, GATE * size.k), v: [0, 0, 0], out: mul(way, 4.5 * Math.sqrt(size.k)) };
      });
  };

const TEMPO = 6;
let SYS; // the space of the whole system. Its bodies are the planets, and any fight in the open

const openSystem = (size, { own, at }, count = 6, slant = 0) => {
  const { k } = size,
    { planets, reach } = layout(count),
    owners = planets.map((_, i) => own(i, count)),
    gates = gatesOf(HERE, size),
    door = (side) => gates.find((d) => d.name === FROM[side]),
    // the planets are all turned as far as it takes to have the last one near whoever comes in
    [x, y] = door(['us', 'them'].find((side) => !at[side]) ?? 'us').way,
    round = Math.atan2(y, x) - 1;
  // the innermost planet goes round in about 75 seconds with everything in view, whatever the size
  B = SYS = space({ star: true, size, pull: (0.084 / size.pace) ** 2 * (planets[0].R * k) ** 3, inner: 14 * k, outer: (RIM + 90) * k, lane: [22 * k, RIM * k], thrust: 0.47, gates, crews: [], puffs: [], away: new Set(), swoop: 4 * Math.sqrt(k), tick: 0.6 * Math.sqrt(k), room: 18, due: 0, turned: 0, own: owners, reach: reach * k, crew: (CREW * count) / 6 });
  planets.forEach((p, i) => {
    const R = p.R * k,
      planet = { name: p.name, body: true, a: p.a - p.node, on: orbit(p.node + round, (p.lean * slant * TAU) / 360), R, turn: spin(SYS.pull, R), pull: 0 };
    planet.pos = bodyAt(planet, 0);
    planet.field = battlefield({
      planet,
      core: { core: true, body: true, name: p.name, pos: [0, 0, 0], v: [0, 0, 0], own: owners[i], level: p.level, axis: p.axis, hp: owners[i] ? GUNS[p.level].hp : 0, hold: 0, cd: 0 },
      bodies: p.moons.map(([R, a]) => ({ body: true, moon: true, R, a, on: EVEN, turn: spin(14, R), pull: 1.5, pos: mul(flat(a), R) })),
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
      // they come out of the gate one after the other, slow down, and stop in a group
      const { way, pos, out } = door(side),
        [ahead, aside] = GROUP[i % 4];
      f.pos = add(pos, way, -6 * (4 - (i % 4)));
      f.v = mul(out, -1);
      f.axis = unit(f.v);
      stops.push([f, { pos: add(add(pos, way, -35 * k - ahead), square(way, [-y, x, 0]), aside), v: [0, 0, 0], stop: true }]);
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
// one that has left, or lost its lead, is out of this fight
const lost = (f) => f.lead.hp <= 0 || !f.in;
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
  f.stay = f.placed = false;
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
    if (lost(e)) circleRound(f);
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
const band = (f) => (f.team = f.team?.filter((g) => !lost(g))) ?? [f];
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
// goes through a gate, to another system
const jump = (f, { pos }) => {
  SYS.puffs.push({ side: f.side, pos, t: SYS.t });
  SYS.fleets.splice(SYS.fleets.indexOf(f), 1);
  f.in = null;
  SYS.away.add(f.side);
};
// a course across the system has ended
const landfall = (f, to, dir) => {
  if (to.field) enter(f, to);
  else if (to.gate) jump(f, to);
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
  if (lost(to)) return;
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

// ---------- several fleets at once
// how soon each of them can get somewhere, on its side of it
const waysTo = (list, to, dirs) => {
  B = SYS;
  return list.map((f, i) => ({ f, to, dir: dirs[i], n: course(outside(f), to, dirs[i])?.n ?? Infinity }));
};
// a course for each of them that gets there at tick n, or as soon after as they all can
const arriveAt = (ways, n) => {
  B = SYS;
  const go = (n) => ways.map(({ f, to, dir }) => course(outside(f), to, dir, { least: n })),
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
  if ((SYS.turned += dt) > 5) {
    SYS.turned = 0;
    for (const side of ['us', 'them']) besiege(side);
  }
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
  const none = (side) => !fleets().some((f) => f.side === side),
    beaten = (side) => (SYS.own.includes(side) && !worlds().some((b) => owner(b) === side)) || none(side);
  SYS.over = none('us') && SYS.away.has('us') ? 'left' : beaten('us') ? 'lost' : beaten('them') ? 'won' : undefined;
};
// time goes in small steps, however fast it goes
const passTime = (dt) => {
  for (let left = dt; left > 1e-6; left -= 0.05) pass(Math.min(0.05, left));
};
