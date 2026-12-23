// The war itself, run without a browser: orders, orbits, battles, capturing and winning
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { scripts } from '../scripts/build.mjs';

const source = await scripts(['maths', 'galaxy', 'fleets', 'names', 'time']);

// a new war with its own repeatable dice
const war = (seed = 1) => {
  let s = seed;
  const maths = Object.create(Math, Object.getOwnPropertyDescriptors(Math));
  maths.random = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const box = vm.createContext({ Math: maths });
  vm.runInContext(
    `const TAU = Math.PI * 2, speed = () => {}, ended = () => {};
${source}
G = fresh();
globalThis.game = { G, STARS, PLANETS, FLEETS, GOAL, BODY, step, send, where, posOf, place, alive, len, sub, title };`,
    box,
  );
  const game = box.game;
  return {
    ...game,
    fleet: (id) => game.G.ships.filter((x) => x.fleet === id),
    run: (hours, until = () => false) => {
      for (let h = 0; h < hours && !until(); h += 0.5) game.step(0.5);
    },
    calm: () => (game.G.ai = Infinity), // the enemy stays put
  };
};

test('the cluster is the same every time', () => {
  const a = war(1),
    b = war(2);
  assert.equal(a.STARS.length, 14);
  assert.equal(a.PLANETS.length, 58);
  assert.equal(a.GOAL, 39);
  assert.equal(a.G.ships.length, 72);
  assert.equal(JSON.stringify(a.PLANETS), JSON.stringify(b.PLANETS));
});

test('ordered ships leave from where they are and arrive on time', () => {
  const w = war();
  w.calm();
  const list = w.fleet(0),
    before = list.map((s) => w.posOf(s, w.G.t)),
    takes = w.send(list, { b: 'p4-1' });
  list.forEach((s, i) => assert.ok(w.len(w.sub(w.posOf(s, w.G.t), before[i])) < 1e-9, s.name + ' jumped'));
  w.run(takes + 1);
  for (const s of list) {
    assert.equal(s.mv, null);
    assert.equal(s.loc.b, 'p4-1');
  }
});

test('a squadron can be sent off alone, and redirected on the way', () => {
  const w = war();
  w.calm();
  const squad = w.fleet(0).slice(0, 4),
    rest = w.fleet(0).slice(4);
  w.send(squad, { b: 'p4-1' });
  assert.equal(w.title(squad), 'Ash Squadron');
  w.run(20);
  const before = w.posOf(squad[0], w.G.t);
  w.send(squad, { b: 'p5-0' });
  assert.ok(w.len(w.sub(w.posOf(squad[0], w.G.t), before)) < 1e-9);
  assert.ok(rest.every((s) => !s.mv && s.loc.b === 'p0-1'));
});

test('ships at a planet stay on their ring as it turns', () => {
  const w = war();
  for (const s of w.G.ships) {
    const far = (t) => w.len(w.sub(w.posOf(s, t), w.where(s.loc.b, t))),
      r = far(w.G.t);
    for (const later of [7, 100, 5000]) assert.ok(Math.abs(far(w.G.t + later) - r) < 1e-9, s.name + ' left its ring');
  }
});

test('holding an empty world for 12 hours takes it', () => {
  const w = war();
  w.calm();
  assert.equal(w.G.own['p4-1'], '');
  w.run(w.send(w.fleet(0), { b: 'p4-1' }) + 6);
  assert.equal(w.G.own['p4-1'], '');
  w.run(8);
  assert.equal(w.G.own['p4-1'], 'us');
});

test('a battle hurts both sides, ends, and is cleared away', () => {
  const w = war();
  w.calm();
  const both = [...w.fleet(0), ...w.fleet(3)],
    fighting = () => w.G.fights['p11-1'];
  w.run(w.send(w.fleet(0), { b: 'p11-1' }) + 2);
  assert.ok(fighting());
  w.run(10);
  assert.ok(both.every((s) => s.hull <= 100) && both.some((s) => s.side === 'us' && s.hull < 100) && both.some((s) => s.side === 'them' && s.hull < 100));
  w.run(2000, () => !fighting());
  assert.ok(!fighting());
  assert.ok(w.G.ships.every((s) => s.hull >= 0 && s.tg === -1));
});

test('losing every ship loses the war, and destroying every enemy wins it', () => {
  for (const [side, over] of [
    ['us', 'lost'],
    ['them', 'won'],
  ]) {
    const w = war();
    for (const s of w.G.ships) if (s.side === side) s.hull = 0;
    w.step(0.5);
    assert.equal(w.G.over, over);
  }
});

test('holding two thirds of the worlds ends the war', () => {
  for (const [side, over] of [
    ['them', 'lost'],
    ['us', 'won'],
  ]) {
    const w = war();
    w.calm();
    w.PLANETS.forEach((p, i) => (w.G.own[p.id] = i < w.GOAL - 1 ? side : ''));
    w.step(0.5);
    assert.equal(w.G.over, undefined);
    w.PLANETS.forEach((p, i) => (w.G.own[p.id] = i < w.GOAL ? side : ''));
    w.step(0.5);
    assert.equal(w.G.over, over);
  }
});

test('if you never act, the enemy spreads', () => {
  for (const seed of [1, 2, 3]) {
    const w = war(seed),
      held = () => w.PLANETS.filter((p) => w.G.own[p.id] === 'them').length,
      start = held();
    w.run(24 * 400, () => w.G.over);
    assert.ok(held() > start + 5, `seed ${seed}: ${start} to ${held()}`);
    for (const s of w.G.ships) assert.ok(w.posOf(s, w.G.t).every(Number.isFinite));
  }
});
