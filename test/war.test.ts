// The war itself, run without a browser: flying, jump gates, battles, crews, taking planets, winning and saving
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { apart, len } from '../src/maths.ts';
import { overAt, playAhead } from '../src/war/ahead.ts';
import { CREATURES, linksOf, starsOf } from '../src/war/creatures.ts';
import { linked, senders } from '../src/war/crews.ts';
import { danger } from '../src/war/danger.ts';
import { GATE, outOf, PLANETS, STARS, type Side, wayTo } from '../src/war/galaxy.ts';
import { jumps, SECTORS } from '../src/war/milkyway.ts';
import { type Field, type Fleet, isField, lost, owner, type World } from '../src/war/space.ts';
import { dispatch, fought, passage, travel } from '../src/war/systems.ts';
import { step, TICK } from '../src/war/time.ts';
import { G, GOAL, held, living, newWar, pack, place, setWar, unpack } from '../src/war/war.ts';

// a new war with repeatable dice
const war = (seed = 1) => {
  let s = seed;
  Math.random = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  newWar();
};
const run = (hours: number, until: () => unknown = () => false) => {
  for (let h = 0; h < hours && !until(); h += 0.5) step(0.5);
};
const at = (f: Fleet) => place('f' + f.id)!;
const world = (star: number, i: number) => G.systems[star].worlds[i];

test('the war never reaches for the page', () => {
  for (const file of readdirSync('src/war')) assert.doesNotMatch(readFileSync('src/war/' + file, 'utf8'), /from '\.\.\/(view|ui|page)/, file);
});

test('the cluster is the same every time', () => {
  assert.equal(STARS.length, 14);
  assert.equal(PLANETS.length, 75);
  assert.equal(GOAL, 50);
  const many = STARS.map((s) => PLANETS.filter((p) => p.star === s.star).length);
  assert.ok(Math.min(...many) >= 3 && Math.max(...many) <= 12, String(many));
});

// how far round to the left of its heading something is, from the end where you start
const left = (from: number[], to: number[], [x, y]: number[]) => (to[0] - from[0]) * (y - from[1]) - (to[1] - from[1]) * (x - from[0]);
test('every creature follows the same rules, so a code says where a star is', () => {
  for (const c of CREATURES) {
    const { name, at } = c,
      codes = Object.keys(at),
      steps = new Map([[codes.indexOf('H1'), 0]]);
    for (const [i, n] of steps)
      for (const [a, b] of linksOf(c)) if ((a === i || b === i) && !steps.has(a + b - i)) steps.set(a + b - i, n + 1);
    assert.equal(codes.length, 14, name);
    assert.equal(steps.size, 14, name + ' is all joined up');
    for (const code of codes) {
      const part = code[0],
        n = Number(code.slice(1)),
        next = part + (n + 1);
      assert.ok('HABRTWCLPF'.includes(part), code);
      assert.ok(n === 1 || part + (n - 1) in at, `${name} has no ${part}${n - 1}`);
      if (!(next in at)) continue;
      if ('HBRT'.includes(part))
        assert.ok(steps.get(codes.indexOf(code))! <= steps.get(codes.indexOf(next))!, `${name} counts ${part} from the head`);
      else if (n % 2)
        assert.ok(left(at[codes[0]], at.H1, at[code]) > left(at[codes[0]], at.H1, at[next]), `${name} has ${code} on the left`);
    }
    assert.ok('TB'.includes(codes[0][0]) && codes.slice(-3).includes('H1'), `in ${name} you start at the tail and the enemy at the head`);
  }
});

test('the first creature is the sector you play in, and the sectors closest to it are the others', () => {
  const close = SECTORS.slice().sort((a, b) => len(a.at) - len(b.at));
  assert.equal(close[0], SECTORS[0]);
  CREATURES.forEach((c, i) => assert.deepEqual([close[i].name, close[i].stars], [c.name, starsOf(c)]));
  assert.deepEqual(
    STARS.map((s) => s.code),
    Object.keys(CREATURES[0].at),
  );
  assert.equal(new Set(SECTORS.map((s) => s.name)).size, SECTORS.length);
});

test('jump gates join every sector', () => {
  assert.equal(SECTORS.length, 170);
  assert.ok(jumps(0).every((n) => n < 40));
});

test('a war begins with four fleets a side, each at a planet of its own', () => {
  war();
  assert.deepEqual([living('us').length, living('them').length], [4, 4]);
  for (const f of living()) {
    assert.equal(f.ships.length, 9);
    assert.equal(owner((f.in as { world: World }).world), f.side);
  }
  const names = G.fleets.flatMap((f) => f.ships.map((s) => s.name));
  assert.equal(new Set(names).size, names.length);
});

test('a fleet gets to another planet when it said, without a jump on the way', () => {
  war();
  const [f] = G.fleets,
    to = world(1, 0),
    c = passage(f, to)!;
  assert.ok(dispatch(f, to, undefined, c));
  let was = at(f),
    most = 0;
  const from = G.t;
  run(c.T + 60, () => {
    const now = at(f);
    most = Math.max(most, apart(now, was));
    was = now;
    return isField(f.in) && f.in.world === to;
  });
  assert.ok(Math.abs(G.t - from - c.T) < 12, `it took ${G.t - from} hours and not ${c.T}`);
  assert.ok(most < 0.02, `it moved ${most} in half an hour`);
});

test('fleets leave a system only through its gates, one after the other', () => {
  war();
  const [f] = G.fleets,
    way = wayTo(1, 4),
    seen = [1];
  assert.equal(way.at(-1), 4);
  assert.ok(travel(f, way, null));
  run(24 * 90, () => {
    if (!isField(f.in)) assert.ok(len(f.pos) < GATE * 1.05, 'it is past the gates');
    if (f.in.of.star !== seen.at(-1)) seen.push(f.in.of.star);
    return !f.trip && f.in.of.star === 4;
  });
  assert.deepEqual(seen, [1, ...way]);
});

test('a fleet takes a planet that nobody holds', () => {
  war();
  const [f] = G.fleets,
    to = world(4, 1);
  assert.equal(owner(to), '');
  assert.ok(travel(f, wayTo(1, 4), to));
  run(24 * 150, () => owner(to));
  assert.equal(owner(to), 'us');
});

// puts an enemy next to a fleet of yours
const meet = () => {
  war();
  const [f] = G.fleets,
    foe = G.fleets[4],
    z = f.in;
  foe.in.fleets.splice(foe.in.fleets.indexOf(foe), 1);
  Object.assign(foe, { in: z, pos: f.pos.map((x) => -x), plan: null, with: null });
  z.fleets.push(foe);
  return { f, foe, z };
};
test('a fleet that goes after an enemy on its way fights it out in space, however time is cut up', () => {
  for (const moment of [0.25, 0.37, 0.11]) {
    war();
    const [f] = G.fleets,
      foe = G.fleets[4],
      sys = G.systems[1];
    foe.in.fleets.splice(foe.in.fleets.indexOf(foe), 1);
    sys.fleets.push(foe);
    Object.assign(foe, { in: sys, pos: [9000, 0, 0], v: [0, 0, 0], ring: null });
    assert.ok(dispatch(foe, sys.worlds[4]) && dispatch(f, foe));
    for (let i = 0; i < 9000 && f.plan; i++) step(moment);
    assert.equal(sys.clashes.length, 1, `at ${moment} hours a time`);
    assert.ok(fought(sys.clashes[0].field));
  }
});

test('a battle hurts both sides, and is over once one side is gone', () => {
  const { f, foe, z } = meet();
  assert.ok(isField(z) && fought(z));
  run(24 * 40, () => !fought(z));
  assert.ok(!fought(z));
  assert.ok(lost(f) || lost(foe) || foe.in !== z);
  assert.ok(G.fleets.every((o) => o.ships.every((s) => s.hp > 0 && s.hp <= s.max)));
});

test('danger rises before a fight between fleets, and a siege is none', () => {
  war();
  assert.deepEqual(danger(60), { near: 0, fights: [], siege: false });
  const [f] = G.fleets,
    [foe] = living('them');
  assert.ok(travel(foe, wayTo(foe.in.of.star, 1), f.in.world));
  let before = 0;
  run(5000, () => {
    if (!danger(60).fights.length) before = danger(60).near;
    return danger(60).fights.length > 0;
  });
  assert.ok(before > 0.9, `${before} just before the fight`);
  assert.deepEqual(danger(60).fights, [f.in.world]);
  assert.equal(danger(60).siege, false);
  // with yours gone, their fleet has only the planet left to fight
  const z = f.in;
  z.fleets = z.fleets.filter((g) => g.side === 'them');
  assert.deepEqual([danger(60).fights.length, danger(60).siege], [0, true]);
  G.over = 'won';
  assert.equal(danger(60).siege, false);
});

test('a fight can be played ahead to know when it is over, and that changes nothing', () => {
  war();
  const [f] = G.fleets,
    [foe] = living('them'),
    b = f.in.world!;
  foe.in.fleets.splice(foe.in.fleets.indexOf(foe), 1);
  foe.in = f.in;
  f.in.fleets.push(foe);
  const known = () => {
      while (overAt(b) === undefined) playAhead();
      return overAt(b)!;
    },
    before = JSON.stringify(pack(G)),
    first = known();
  assert.equal(JSON.stringify(pack(G)), before);
  run(4);
  assert.equal(known(), first);
  // a ship is lost that was not in the copy, so it is played again
  foe.ships.length = 2;
  run(1);
  const end = known();
  assert.notEqual(end, first);
  while (danger(60).fights.length) step(TICK);
  assert.equal(G.t, end);
});

test('a fleet ends with its lead ship, and its small ships join another that is there', () => {
  const { f, foe, z } = meet(),
    second = G.fleets[1];
  second.in.fleets.splice(second.in.fleets.indexOf(second), 1);
  Object.assign(second, { in: z, pos: [...f.pos], plan: null, with: null });
  z.fleets.push(second);
  const small = f.ships.slice(1);
  f.ships[0].hp = 0.1;
  for (const s of [...second.ships, ...small]) s.hp = 1e6;
  run(24 * 20, () => lost(f) || lost(foe));
  assert.ok(lost(f), 'the lead is still there');
  assert.equal(place('f' + f.id), null);
  assert.ok(small.every((s) => second.ships.includes(s)));
});

test('planets near each other send crews, and those make a worn fleet whole', () => {
  war();
  const sys = G.systems[1],
    joined = () => sys.pairs.find((l) => linked(sys, l) === 'us')!;
  run(24 * 60, joined);
  const l = joined(),
    f = G.fleets[0];
  assert.ok(senders(l.a, 'us').includes(l.b));
  f.ships.splice(3);
  assert.ok(dispatch(f, l.a));
  run(24 * 60, () => f.ships.length > 5);
  assert.ok(f.ships.length > 5, `${f.ships.length} ships`);
});

test('losing every fleet loses the war, and destroying every enemy wins it', () => {
  for (const [side, over] of [
    ['us', 'lost'],
    ['them', 'won'],
  ] as const) {
    war();
    for (const f of living(side)) {
      f.in.fleets.splice(f.in.fleets.indexOf(f), 1);
      f.ships = [];
    }
    step(0.5);
    assert.equal(G.over, over);
  }
});

test('holding two thirds of the planets ends the war', () => {
  const hold = (n: number, side: Side) =>
    G.systems.flatMap((s) => s.worlds).forEach((b, i) => (b.field.core!.own = i < n ? side : ''));
  for (const [side, over] of [
    ['them', 'lost'],
    ['us', 'won'],
  ] as const) {
    war();
    hold(GOAL - 1, side);
    step(0.01);
    assert.equal(G.over, undefined);
    hold(GOAL, side);
    step(0.01);
    assert.equal(G.over, over);
  }
});

test('planets go round in every system, also where nothing goes on', () => {
  war();
  run(24 * 5);
  for (const sys of G.systems)
    for (const b of sys.worlds) assert.ok(apart(outOf(STARS[sys.star], b.pos), place(b.id)!) < 1e-9, b.id);
});

test('every hour of the war is passed once', () => {
  war();
  const [sys] = G.systems,
    { due } = sys;
  run(24);
  assert.ok(Math.abs(sys.due - due - 24) < 1e-6, `${sys.due - due} hours`);
});

test('a battle, and the whole war around it, comes out the same at every speed', () => {
  const ends = [1 / 200, 1 / 21, 0.46].map((hours) => {
    const { foe } = meet(),
      z = foe.in as Field;
    // the hours until it is over, whatever the speed
    while (fought(z)) step(hours);
    const over = G.t;
    while (G.t < 24 * 18) step(Math.min(hours, 24 * 18 - G.t));
    return { over, war: JSON.stringify(pack({ ...G, due: 0 })) };
  });
  for (const { over, war } of ends.slice(1)) {
    assert.ok(Math.abs(over - ends[0].over) <= 0.47);
    assert.ok(war === ends[0].war);
  }
});

test('a copy of a war goes the same way as the war itself', () => {
  const { foe } = meet(),
    z = foe.in as Field;
  step(3);
  const real = G,
    copy = structuredClone(G);
  setWar(copy);
  run(24);
  setWar(real);
  assert.ok(fought(z));
  run(24);
  assert.equal(JSON.stringify(pack(G)), JSON.stringify(pack(copy)));
});

test('a war can be saved, and goes on the same way', () => {
  war();
  run(24 * 30);
  const saved = JSON.stringify(pack(G)),
    go = () => {
      let s = 7;
      Math.random = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
      setWar(unpack(JSON.parse(saved)));
      run(24 * 10);
      return living().map((f) => at(f).map((x) => x.toFixed(6)));
    };
  assert.deepEqual(go(), go());
});

test('if you never act, the enemy spreads', () => {
  for (const seed of [1, 2]) {
    war(seed);
    const start = held('them');
    run(24 * 120, () => G.over);
    assert.ok(held('them') > start + 5, `seed ${seed}: ${start} to ${held('them')}`);
    for (const f of living()) assert.ok(at(f).every(Number.isFinite));
  }
});
