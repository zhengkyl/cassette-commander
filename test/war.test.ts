// The war itself, run without a browser: orders, orbits, battles, capturing and winning
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { len, sub } from '../src/maths.ts';
import { fill, TEXT } from '../src/text.ts';
import { ACTIONS, actionsFor, fireOn, type Name } from '../src/war/actions.ts';
import { FLEETS, fresh, G, GOAL, newWar, posOf, send, setWar, SQUADS } from '../src/war/fleets.ts';
import { dispatch, freshFront, orderGate, passed, toGo, travel, wayFor } from '../src/war/front.ts';
import { type Side, PLANETS, STARS, where } from '../src/war/galaxy.ts';
import { LINKS, NEXT, SECTORS } from '../src/war/milkyway.ts';
import { SHAPES } from '../src/war/shapes.ts';
import { title } from '../src/war/names.ts';
import { answer, choices, might } from '../src/war/strategies.ts';
import { step } from '../src/war/time.ts';

// a new war with repeatable dice, and no fleet under way yet
const war = (seed = 1) => {
  let s = seed;
  Math.random = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  setWar(fresh());
};
const fleet = (id: number) => G.ships.filter((x) => x.fleet === id);
const run = (hours: number, until: () => unknown = () => false) => {
  for (let h = 0; h < hours && !until(); h += 0.5) step(0.5);
};
// the enemy stays put
const calm = () => {
  G.ai = Infinity;
};

test('text.json names every star, fleet, squadron and ship once', () => {
  const { stars, planets, fleets } = TEXT,
    all = [...fleets.yours, ...fleets.enemy];
  assert.deepEqual([stars.yours.length, stars.unclaimed.length, stars.enemy.length, planets.length], [3, 8, 3, 5]);
  assert.deepEqual([fleets.yours.length, fleets.enemy.length], [3, 3]);
  for (const f of all)
    assert.deepEqual(
      Object.values(f.squadrons).map((l) => l.length),
      [4, 4, 4],
      f.name,
    );
  for (const f of fleets.yours)
    for (const k of ['base', 'blink', 'open'])
      assert.ok(existsSync(new URL(`../faces/${f.face}-${k}.svg`, import.meta.url)), `${f.face}-${k}`);
  const names = [
    ...Object.values(stars).flat(),
    ...all.flatMap((f) => [f.name, ...Object.keys(f.squadrons), ...Object.values(f.squadrons).flat()]),
  ];
  assert.deepEqual(
    names.filter((n, i) => !n || names.indexOf(n) !== i),
    [],
    'missing or used twice',
  );
});

test('every slot in text.json is one the game fills', () => {
  const FILLED: Record<string, string> = {
      'time.date': 'day hour minute',
      'time.days': 'd h',
      'time.hours': 'h',
      'time.hoursMinutes': 'h m',
      'time.minutes': 'm',
      'places.near': 'star',
      'places.battle': 'place',
      'ships.fleets': 'count',
      'ships.twoFleets': 'first second',
      'ships.squadron': 'name',
      'ships.some': 'fleet count',
      'selection.going': 'place time',
      'selection.fighting': 'place',
      'selection.at': 'place',
      'selection.system': 'total yours enemy',
      'galaxy.sector': 'n',
      'galaxy.gate': 'a b',
      'galaxy.gates.wreck': 'time',
      'galaxy.gates.mend': 'time',
      'galaxy.work.wreck': 'time',
      'galaxy.work.mend': 'time',
      'galaxy.mixed': 'share',
      'galaxy.fleets': 'yours enemy',
      'order.world': 'place time',
      'order.orbit': 'time',
      'horizon.hint': 'name does',
      'horizon.spoken': 'name does',
      'end.score': 'date yours total',
    },
    check = (at: unknown, path: string) => {
      if (typeof at !== 'string') return Object.entries(at as object).forEach(([k, v]) => check(v, path ? path + '.' + k : k));
      assert.ok(at, path + ' is empty');
      const slots = Object.fromEntries((FILLED[path] ?? '').split(' ').map((s) => [s, '']));
      assert.doesNotMatch(fill(at, slots), /[{}]/, path);
    };
  check(TEXT, '');
});

test('the cluster is the same every time', () => {
  assert.equal(STARS.length, 14);
  assert.equal(PLANETS.length, 58);
  assert.equal(GOAL, 39);
  assert.deepEqual(
    where('p0-0', 0).map((x) => x.toFixed(4)),
    ['-7.9085', '7.2548', '-11.5515'],
  );
});

test('a war begins with one fleet a side under way', () => {
  newWar();
  assert.equal(G.ships.length, 72);
  assert.deepEqual([...new Set(G.ships.filter((s) => s.mv).map((s) => s.fleet))], [2, 4]);
});

test('ordered ships leave from where they are and arrive on time', () => {
  war();
  calm();
  const list = fleet(0),
    before = list.map((s) => posOf(s, G.t)),
    takes = send(list, { b: 'p4-1' })!;
  list.forEach((s, i) => assert.ok(len(sub(posOf(s, G.t), before[i])) < 1e-9, s.id + ' jumped'));
  run(takes + 1);
  for (const s of list) {
    assert.equal(s.mv, null);
    assert.equal(s.loc.b, 'p4-1');
  }
});

test('a squadron can be sent off alone, and redirected on the way', () => {
  war();
  calm();
  const squad = fleet(0).slice(0, 4),
    rest = fleet(0).slice(4);
  send(squad, { b: 'p4-1' });
  assert.equal(title(squad), SQUADS[0] + ' Squadron');
  run(20);
  const before = posOf(squad[0], G.t);
  send(squad, { b: 'p5-0' });
  assert.ok(len(sub(posOf(squad[0], G.t), before)) < 1e-9);
  assert.ok(rest.every((s) => !s.mv && s.loc.b === 'p0-1'));
});

test('ships at a planet stay on their ring as it turns', () => {
  war();
  for (const s of G.ships) {
    const far = (t: number) => len(sub(posOf(s, t), where(s.loc.b!, t))),
      r = far(G.t);
    for (const later of [7, 100, 5000]) assert.ok(Math.abs(far(G.t + later) - r) < 1e-9, s.id + ' left its ring');
  }
});

test('holding an empty world for 12 hours takes it', () => {
  war();
  calm();
  assert.equal(G.own['p4-1'], '');
  run(send(fleet(0), { b: 'p4-1' })! + 6);
  assert.equal(G.own['p4-1'], '');
  run(8);
  assert.equal(G.own['p4-1'], 'us');
});

test('a battle hurts both sides, ends, and is cleared away', () => {
  war();
  calm();
  const both = [...fleet(0), ...fleet(3)],
    fighting = () => G.fights['p11-1'];
  run(send(fleet(0), { b: 'p11-1' })! + 2);
  assert.ok(fighting());
  run(10);
  assert.ok(
    both.every((s) => s.hull <= 100) &&
      both.some((s) => s.side === 'us' && s.hull < 100) &&
      both.some((s) => s.side === 'them' && s.hull < 100),
  );
  run(2000, () => !fighting());
  assert.ok(!fighting());
  assert.ok(G.ships.every((s) => s.hull >= 0 && s.tg === -1));
});

test('losing every ship loses the war, and destroying every enemy wins it', () => {
  for (const [side, over] of [
    ['us', 'lost'],
    ['them', 'won'],
  ] as const) {
    war();
    for (const s of G.ships) if (s.side === side) s.hull = 0;
    step(0.5);
    assert.equal(G.over, over);
  }
});

const own = (n: number, side: Side) => PLANETS.forEach((p, i) => (G.own[p.id] = i < n ? side : ''));
test('holding two thirds of the worlds ends the war', () => {
  for (const [side, over] of [
    ['them', 'lost'],
    ['us', 'won'],
  ] as const) {
    war();
    calm();
    own(GOAL - 1, side);
    step(0.5);
    assert.equal(G.over, undefined);
    own(GOAL, side);
    step(0.5);
    assert.equal(G.over, over);
  }
});

test('if you never act, the enemy spreads', () => {
  for (const seed of [1, 2, 3]) {
    war(seed);
    const held = () => PLANETS.filter((p) => G.own[p.id] === 'them').length,
      start = held();
    run(24 * 400, () => G.over);
    assert.ok(held() > start + 5, `seed ${seed}: ${start} to ${held()}`);
    for (const s of G.ships) assert.ok(posOf(s, G.t).every(Number.isFinite));
  }
});

const names = (l: typeof G.ships) => actionsFor(l).map(([n]) => n);
test('only squadrons and ships can burn', () => {
  war();
  const all: Name[] = ['stop', 'withdraw', 'gather', 'target'];
  assert.deepEqual(names(fleet(0)), all);
  assert.deepEqual(names(fleet(0).slice(0, 4)), [...all, 'burn']);
  assert.deepEqual(names(fleet(0).slice(0, 1)), [...all, 'burn']);
});

test('stopping holds ships where they are, and gathering brings a squadron back to its fleet', () => {
  war();
  calm();
  const squad = fleet(0).slice(0, 4);
  assert.ok(!ACTIONS.stop.can(squad) && !ACTIONS.gather.can(squad));
  send(squad, { b: 'p4-1' });
  run(20);
  const at = posOf(squad[0], G.t);
  ACTIONS.stop.run(squad);
  run(20);
  assert.ok(len(sub(posOf(squad[0], G.t), at)) < 1e-9);
  assert.ok(ACTIONS.gather.can(squad) && ACTIONS.gather.can(fleet(0)));
  ACTIONS.gather.run(fleet(0));
  run(500, () => squad.every((s) => !s.mv));
  assert.ok(squad.every((s) => s.loc.b === 'p0-1' && !s.mv));
  assert.ok(!ACTIONS.gather.can(fleet(0)));
});

test('burning halves the time left once, without a jump, and costs hull', () => {
  war();
  calm();
  const [ship] = fleet(0),
    takes = send([ship], { b: 'p4-1' })!;
  run(20);
  const at = posOf(ship, G.t),
    left = ship.mv!.t1 - G.t;
  assert.ok(ACTIONS.burn.can([ship]) && left < takes);
  ACTIONS.burn.run([ship]);
  assert.ok(len(sub(posOf(ship, G.t), at)) < 1e-9);
  assert.ok(Math.abs(ship.mv!.t1 - G.t - left / 2) < 1e-9);
  assert.equal(ship.hull, 75);
  assert.ok(!ACTIONS.burn.can([ship]));
});

test('ships fire on the enemy they are told to, and withdraw when badly hit', () => {
  war();
  calm();
  const l = fleet(0),
    foe = fleet(3)[5];
  send(l, { b: 'p11-1' });
  run(2000, () => G.fights['p11-1']);
  fireOn(l, [foe.id]);
  run(1);
  assert.ok(l.every((s) => s.tg === foe.id));
  assert.ok(foe.hull < 100);
  run(2000, () => foe.hull === 0);
  run(1);
  assert.ok(l.every((s) => s.tg !== foe.id));
  ACTIONS.withdraw.run(l);
  assert.ok(ACTIONS.withdraw.on(l));
  run(2000, () => l.some((s) => s.hull > 0 && s.mv));
  const gone = l.filter((s) => s.mv);
  assert.ok(gone.length && gone.every((s) => s.hull < 40 && G.own[s.loc.b!] === 'us'));
});

test('a fleet with no strategy that takes a world calls in, and an order or an answer ends the call', () => {
  war();
  calm();
  send(fleet(2), { b: 'p4-1' });
  run(2000, () => G.calls.length);
  assert.equal(G.own['p4-1'], 'us');
  assert.deepEqual([G.calls, G.plans[2].why], [[2], 'done']);
  const [expand] = choices(2);
  assert.equal(G.own[expand.b!], '');
  send(fleet(0), { b: expand.b! });
  assert.deepEqual(G.calls, [2], 'another fleet was given the order');
  answer(2, choices(2).at(-1)!);
  assert.deepEqual(G.calls, []);
  G.calls = [2];
  answer(2, choices(2)[0]);
  assert.deepEqual(G.calls, []);
  assert.ok(fleet(2).every((s) => s.mv));
});

test('a fleet that expands takes one unclaimed world after another without calling', () => {
  war();
  calm();
  const had = PLANETS.filter((p) => G.own[p.id] === 'us').length;
  answer(0, choices(0)[0]);
  run(24 * 90);
  assert.ok(PLANETS.filter((p) => G.own[p.id] === 'us').length > had + 3);
  assert.deepEqual(G.calls, []);
});

test('an order you give comes before the strategy, which goes on afterwards', () => {
  war();
  calm();
  answer(0, choices(0)[0]);
  send(fleet(0), { b: 'p2-0' });
  run(6);
  assert.ok(fleet(0).every((s) => s.mv && s.loc.b === 'p2-0'));
  run(2000, () => fleet(0).every((s) => s.loc.b !== 'p2-0'));
  assert.ok(fleet(0).every((s) => s.mv));
});

test('guard goes to a world of yours the enemy is making for, and waits when there is none', () => {
  war();
  calm();
  G.plans[0].morale = 100;
  answer(0, choices(0)[2]);
  run(48);
  assert.deepEqual([fleet(0).some((s) => s.mv), G.calls], [false, []]);
  send(fleet(3), { b: 'p1-0' });
  run(4);
  assert.ok(fleet(0).every((s) => s.mv && s.loc.b === 'p1-0'));
});

test('support goes wherever the other fleet goes, and rush to the enemy', () => {
  war();
  calm();
  answer(2, choices(2)[3]);
  const friend = choices(2)[3].friend!;
  send(fleet(friend), { b: 'p6-0' });
  run(2000, () => fleet(2).every((s) => !s.mv && s.loc.b === 'p6-0'));
  assert.ok(fleet(2).every((s) => s.loc.b === 'p6-0'));
  const rush = choices(0)[1];
  assert.equal(G.own[rush.b!], 'them');
  answer(0, rush);
  assert.ok(fleet(0).every((s) => s.loc.b === rush.b));
});

test('no fleet turns back within a day while its strategy stays the same', () => {
  war(5);
  const choose = (f: number) => {
      const open = choices(f).filter((o) => !o.lock && o.kind !== 'stay');
      answer(f, open[Math.floor(Math.random() * open.length)]);
    },
    plan = (f: number) => G.plans[f].kind + G.plans[f].friend;
  for (let n = 0; n < 6; n++) {
    newWar();
    [0, 1, 2].forEach(choose);
    const went = FLEETS.map((): { b: string | null; t: number; plan: string }[] => []);
    for (let h = 0; h < 24 * 200 && !G.over; h++) {
      step(1);
      [...G.calls].forEach(choose);
      went.forEach((w, f) => {
        const s = fleet(f).find((s) => s.hull > 0);
        if (!s || w.at(-1)?.b === s.loc.b) return;
        w.push({ b: s.loc.b, t: G.t, plan: plan(f) });
        const [x, y, z] = w.slice(-3);
        if (z && x.plan === z.plan && y.plan === z.plan)
          assert.ok(x.b !== z.b || z.t - y.t >= 24, `fleet ${f}: ${JSON.stringify([x, y, z])}`);
      });
    }
  }
});

test('a fleet that expands is not put off by the one supporting it', () => {
  war();
  calm();
  answer(2, choices(2)[0]);
  answer(0, choices(0).find((o) => o.friend === 2)!);
  const to = fleet(2)[0].loc.b;
  run(12);
  assert.deepEqual([fleet(2)[0].loc.b, fleet(0)[0].loc.b], [to, to]);
});

test('the enemy chooses strategies of its own, among those open to it', () => {
  war();
  G.ai = G.t;
  run(4);
  for (const f of [3, 4, 5]) {
    assert.notEqual(G.plans[f].kind, 'stay');
    assert.notEqual(choices(f).find((o) => o.kind === G.plans[f].kind)!.lock, 'morale');
  }
  assert.deepEqual(G.calls, [], 'only your fleets call');
});

test('guards hit harder at a world they hold', () => {
  war();
  calm();
  G.plans[0].morale = 100;
  assert.equal(might(fleet(0)[0]), 1);
  answer(0, choices(0)[2]);
  assert.ok(might(fleet(0)[0]) > 1);
});

test('morale rises with victories, falls with lost ships, and opens and closes strategies', () => {
  war();
  calm();
  const lock = (f: number, k: number) => choices(f)[k].lock;
  assert.deepEqual([lock(0, 2), lock(1, 1), lock(2, 1)], ['morale', 'morale', 'morale']);
  answer(1, choices(1)[1]);
  assert.equal(G.plans[1].kind, 'stay', 'a strategy that is closed cannot be chosen');
  send([...fleet(0), ...fleet(1)], { b: FLEETS[3].at });
  run(3000, () => !fleet(3).some((s) => s.hull > 0));
  run(2);
  assert.ok(G.plans[0].morale > 50 && G.plans[1].morale > 50);
  assert.equal(lock(0, 2), undefined);
  G.plans[0].morale = 0;
  assert.equal(lock(0, 3), 'morale');
});

test('a fleet calls once when it is badly losing a battle, and an answer pulls it out', () => {
  war();
  calm();
  for (const s of fleet(0)) s.hull = 40;
  send(fleet(0), { b: FLEETS[3].at });
  run(3000, () => G.calls.length);
  assert.deepEqual([G.calls, G.plans[0].why], [[0], 'trouble']);
  answer(0, choices(0)[0]);
  assert.ok(
    fleet(0)
      .filter((s) => s.hull > 0)
      .every((s) => s.mv),
  );
});

test('every shape of the network joins all the sectors, lets your fleets reach the first, and comes back with a saved war', () => {
  for (const shape of SHAPES) {
    const f = freshFront(shape),
      seen = new Set([0]);
    assert.equal(f.gates.length, LINKS.length);
    for (const i of seen) for (const { to } of NEXT[i]) seen.add(to);
    assert.equal(seen.size, 170, shape);
    assert.deepEqual(SECTORS[0].at, [0, 0, 0]);
    assert.ok(f.posts.filter((p, i) => i && p.us > 0 && wayFor(f, 'us', i, 0).length > 1).length > 4, shape);
  }
  const [gates, saved] = [LINKS, { ...fresh(), front: freshFront('arms') }];
  newWar();
  assert.equal(G.front.gates.length, LINKS.length);
  assert.notEqual(LINKS.length, saved.front.gates.length);
  setWar(saved);
  assert.deepEqual(LINKS, gates);
  newWar();
});

test('gates join every sector, and fleets do not pass through enemy ones', () => {
  const seen = new Set([0]);
  for (const i of seen) for (const { to } of NEXT[i]) seen.add(to);
  assert.equal(seen.size, SECTORS.length);
  const f = freshFront();
  for (const { i } of SECTORS) for (const j of wayFor(f, 'us', 0, i).slice(1, -1)) assert.ok(f.posts[j].theirs < 1, `${j} is the enemy's`);
});

test('a fleet sent to another sector is counted once on the way, and arrives on time', () => {
  const f = freshFront(),
    from = f.posts.findIndex((p, i) => i > 0 && p.us > 0 && wayFor(f, 'us', i, 0).length > 2),
    way = wayFor(f, 'us', from, 0),
    all = () => f.posts.reduce((a, p) => a + p.us, 0) + f.trips.filter((q) => q.side === 'us').length,
    before = all(),
    t = f.day * 24;
  dispatch(f, 'us', from, 0, t);
  assert.equal(all(), before);
  const trip = f.trips.at(-1)!;
  passed(f, t + travel(way) - 1);
  assert.ok(f.trips.includes(trip), 'too early');
  passed(f, t + travel(way));
  assert.ok(!f.trips.includes(trip), 'too late');
});

test('fleets destroy a gate in days and repair it in weeks, and nothing passes while it is down', () => {
  const f = freshFront(),
    { link, to } = NEXT[0][0],
    gate = f.gates[link],
    days = (n: number) => passed(f, (f.day + n) * 24);
  // hold everything else still
  const still = () => {
    for (const p of f.posts) Object.assign(p, { us: 0, them: 0, ours: 1, theirs: 0 });
    f.posts[0].us = 1;
    f.trips = [];
  };
  still();
  assert.deepEqual(wayFor(f, 'us', 0, to), [0, to]);
  orderGate(f, link, 'us');
  assert.equal(toGo(f, link), 6 * 24);
  days(5);
  assert.ok(!gate.down, 'too early');
  days(1);
  assert.ok(gate.down && !gate.job);
  assert.notDeepEqual(wayFor(f, 'us', 0, to), [0, to]);
  still();
  orderGate(f, link, 'us');
  assert.deepEqual(f.gates[link].job, { side: 'us', kind: 'mend' });
  for (let i = 0; i < 23; i++) {
    days(1);
    still();
  }
  assert.ok(gate.down, 'too early');
  days(1);
  assert.ok(!gate.down && gate.hp === 1 && !gate.job);
});

test('work on a gate needs a fleet at one of its ends, and a fleet on its way stops where the gate ahead is gone', () => {
  const f = freshFront(),
    far = f.posts.findIndex((p, i) => i > 0 && p.us > 0 && wayFor(f, 'us', i, 0).length > 2),
    way = wayFor(f, 'us', far, 0),
    { link } = NEXT[way[1]].find(({ to }) => to === way[2])!;
  for (const i of [way[1], way[2]]) f.posts[i].us = 0;
  orderGate(f, link, 'us');
  assert.equal(f.gates[link].job, undefined);
  dispatch(f, 'us', far, 0, f.day * 24);
  const trip = f.trips.at(-1)!;
  Object.assign(f.gates[link], { hp: 0, down: true });
  const t = f.day * 24 + travel(way.slice(0, 2));
  passed(f, t);
  assert.deepEqual([trip.from, trip.way, f.trips.includes(trip)], [way[1], [], false]);
});

test('stripping every other sector wins the home sector and loses ground elsewhere', () => {
  const ours = (strip: boolean, dice: number) => {
    const f = freshFront('both', dice),
      start = f.day;
    if (strip) f.posts.forEach((p, i) => i && Array.from({ length: p.us }).forEach(() => dispatch(f, 'us', i, 0, start * 24)));
    for (let d = start; d < start + 180; d++) passed(f, d * 24);
    return { home: f.posts[0].ours, held: f.posts.filter((p) => p.ours === 1).length };
  };
  const wars = Array.from({ length: 12 }, (_, i) => [ours(false, 60 + i), ours(true, 60 + i)]),
    mean = (k: number, of: 'home' | 'held') => wars.reduce((a, w) => a + w[k][of], 0) / wars.length;
  assert.ok(mean(1, 'home') > mean(0, 'home') + 0.4);
  assert.ok(mean(1, 'held') < mean(0, 'held') - 15);
});
