// The war itself, run without a browser: orders, orbits, battles, capturing and winning
import assert from 'node:assert/strict';
import test from 'node:test';
import { len, sub } from '../src/maths.ts';
import { fresh, G, GOAL, newWar, posOf, send, setWar } from '../src/war/fleets.ts';
import { CREATURES, linksOf, starsOf } from '../src/war/creatures.ts';
import { type Side, PLANETS, STARS, where } from '../src/war/galaxy.ts';
import { jumps, SECTORS } from '../src/war/milkyway.ts';
import { title } from '../src/war/names.ts';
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

test('the cluster is the same every time', () => {
  assert.equal(STARS.length, 14);
  assert.equal(PLANETS.length, 58);
  assert.equal(GOAL, 39);
  assert.deepEqual(
    where('p0-0', 0).map((x) => x.toFixed(4)),
    ['-12.8175', '13.1548', '9.0485'],
  );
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
  list.forEach((s, i) => assert.ok(len(sub(posOf(s, G.t), before[i])) < 1e-9, s.name + ' jumped'));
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
  assert.equal(title(squad), 'Ash Squadron');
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
    for (const later of [7, 100, 5000]) assert.ok(Math.abs(far(G.t + later) - r) < 1e-9, s.name + ' left its ring');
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
