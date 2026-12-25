// The war itself, run without a browser: orders, orbits, battles, capturing and winning
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { len, sub } from '../src/maths.ts';
import { fill, TEXT } from '../src/text.ts';
import { ACTIONS, actionsFor, fireOn, type Name } from '../src/war/actions.ts';
import { centre, FLEETS, fresh, G, GOAL, hours, newWar, posOf, send, setWar, SQUADS } from '../src/war/fleets.ts';
import { dispatch, freshFront, orderGate, passed, toGo, travel, wayFor } from '../src/war/front.ts';
import { type Side, PLANETS, STARS, where } from '../src/war/galaxy.ts';
import { NEXT, SECTORS } from '../src/war/milkyway.ts';
import { title } from '../src/war/names.ts';
import { answer, pitches, stay } from '../src/war/pitches.ts';
import { arrange, HOME, LINKED, linesOf } from '../src/war/groups.ts';
import { type ShapeName, SHAPES } from '../src/war/shapes.ts';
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
// the stars in these tests are the whale's, whichever creature the game opens on
arrange('whale');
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
      'places.star': 'part number',
      'places.battle': 'place',
      'ships.fleets': 'count',
      'ships.twoFleets': 'first second',
      'ships.squadron': 'name',
      'ships.some': 'fleet count',
      'selection.going': 'place time',
      'selection.fighting': 'place',
      'selection.at': 'place',
      'selection.system': 'total yours enemy',
      'details.with': 'fleet',
      'details.cuts': 'stars',
      'details.joins': 'stars',
      'details.opens': 'stars',
      'supply.cut': 'time',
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
    ['-9.0955', '8.0408', '6.0485'],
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

const plan = (f: number, kind?: string) => pitches(f).find((p) => !p.need && (!kind || p.kind === kind))!;
const hold = (side: Side | '', ...stars: number[]) => {
  for (const p of PLANETS) if (stars.includes(p.star)) G.own[p.id] = side;
};
const park = (f: number, b: string) => {
  for (const s of fleet(f)) Object.assign(s, { mv: null, loc: { b, p: [0, 0, 0] } });
};

// your three stars and theirs are each linked to home
test('a group is what a side holds and can reach from home, and an enemy fleet alone at a star breaks it', () => {
  war();
  calm();
  for (const side of ['us', 'them'] as const) assert.equal(linesOf(side).size, 3, side + ' begins with every star joined up');
  for (const f of [0, 1, 2]) park(f, 'p0-0');
  hold('us', 3, 4); // 3 hangs on 4
  park(3, 'p2-0');
  assert.deepEqual([...linesOf('us')].sort(), [0, 1, 3, 4]);
  park(4, 'p4-0');
  assert.deepEqual([...linesOf('us')].sort(), [0, 1]);
  park(1, 'p4-1');
  assert.deepEqual([...linesOf('us')].sort(), [0, 1, 3, 4], 'with ships of both sides there it still holds');
  hold('them', HOME.us);
  assert.equal(linesOf('us').size, 0, 'without home there is none');
});

test('stars that are cut off are lost after 20 days, unless they are joined up again', () => {
  war();
  calm();
  for (const f of [3, 4, 5]) park(f, 'p12-0');
  const [first, second] = [8, 5]; // along the back
  hold('us', second);
  run(24 * 19);
  assert.equal(G.cut[second].side, 'us');
  hold('us', first);
  run(1);
  assert.equal(G.cut[second], undefined);
  hold('', first);
  run(24 * 19);
  assert.equal(G.own[`p${second}-0`], 'us');
  run(24 * 2);
  assert.equal(G.own[`p${second}-0`], '');
  assert.ok(PLANETS.filter((p) => p.star < 3).every((p) => G.own[p.id] === 'us'));
});

test('worlds can only be taken at a star linked to your group', () => {
  war();
  calm();
  park(0, 'p5-0');
  park(1, 'p8-0');
  run(20);
  assert.deepEqual([G.own['p5-0'], G.own['p8-0']], ['', 'us']);
  run(48);
  assert.equal(G.own['p5-0'], 'us', 'now that the star before it is yours');
});

test('every creature follows the same rules, so a code says where a star is', () => {
  for (const name of Object.keys(SHAPES) as ShapeName[]) {
    arrange(name);
    const at: Record<string, number[]> = SHAPES[name].at,
      codes = Object.keys(at),
      star = (code: string) => codes.indexOf(code),
      steps = new Map([[star('H1'), 0]]);
    for (const [i, n] of steps) for (const [a, b] of LINKED) if ((a === i || b === i) && !steps.has(a + b - i)) steps.set(a + b - i, n + 1);
    assert.equal(steps.size, STARS.length, name + ' is all joined up');
    assert.ok(PLANETS.every((p) => p.name === STARS[p.star].name + ' ' + p.short));
    const [hx, hy] = at.H1,
      rear = at[codes[HOME.us]],
      left = ([x, y]: number[]) => (hx - rear[0]) * (y - rear[1]) - (hy - rear[1]) * (x - rear[0]);
    for (const code of codes) {
      const part = code[0],
        n = Number(code.slice(1)),
        next = part + (n + 1);
      assert.ok(part in TEXT.parts, code);
      assert.ok(n === 1 || part + (n - 1) in at, `${name} has no ${part}${n - 1}`);
      if (!(next in at)) continue;
      if (!'AWCLPF'.includes(part)) assert.ok(steps.get(star(code))! <= steps.get(star(next))!, `${name} counts ${part} from the head`);
      else if (n % 2) assert.ok(left(at[code]) > left(at[next]), `${name} has ${code} on the left and ${next} on the right`);
    }
    for (const [side, part] of [
      ['us', 'TB'],
      ['them', 'H'],
    ] as const)
      assert.ok(part.includes(codes[HOME[side]][0]), name);
  }
  arrange('whale');
});

test('worlds at home take longer to lose, and can always be taken back', () => {
  war();
  calm();
  const b = `p${HOME.them}-0`;
  for (const s of G.ships) if (s.side === 'us' && s.fleet) s.hull = 0;
  hold('us', 8, 5, 7, 11); // along the back, up to their door
  for (const f of [3, 4, 5]) park(f, 'p13-0');
  park(0, b);
  run(24);
  assert.equal(G.own[b], 'them');
  run(30);
  assert.equal(G.own[b], 'us');
  hold('us', HOME.them);
  park(0, 'p0-0');
  park(3, b);
  run(24);
  assert.equal(linesOf('them').size, 0);
  assert.equal(G.own[b], 'them', 'with no group left');
});

test('commanders pitch up to three plans they would follow, each for another star, and at most one they would not', () => {
  for (const seed of [1, 2, 3, 4]) {
    war(seed);
    for (let h = 0; h < 24 * 80; h++) {
      step(1);
      for (const f of [...G.calls]) {
        const all = pitches(f),
          open = all.filter((p) => !p.need);
        assert.ok(open.length <= 3 && all.length - open.length <= 1);
        assert.equal(new Set(all.map((p) => p.star)).size, all.length);
        for (const p of all) assert.ok(p.fleets[0] === f && p.b && Number.isFinite(p.h + p.score));
        answer(open[Math.floor(Math.random() * open.length)] ?? stay(f));
      }
    }
  }
});

test('fleets in one plan arrive together, take the whole star, and then call', () => {
  war();
  calm();
  const p = { ...stay(0), kind: 'take' as const, star: 4, fleets: [0, 1] };
  const b = 'p4-0',
    far = (f: number) => hours(len(sub(where(b, G.t), centre(fleet(f), G.t))));
  answer({ ...p, b, h: Math.max(far(0), far(1)) });
  const came: number[] = [];
  run(24 * 60, () => {
    for (const f of [0, 1]) if (came[f] === undefined && fleet(f).every((s) => !s.mv && s.loc.b?.startsWith('p4-'))) came[f] = G.t;
    return G.calls.length > 1;
  });
  assert.ok(Math.abs(came[0] - came[1]) < 12, String(came));
  assert.ok(PLANETS.filter((q) => q.star === 4).every((q) => G.own[q.id] === 'us'));
  assert.deepEqual([...G.calls].sort(), [0, 1]);
});

test('a plan that breaks the enemy up says which stars it cuts off, and one that mends yours which it joins', () => {
  war();
  calm();
  hold('them', 7, 5, 3); // 3 hangs on 5 alone
  hold('us', 8);
  for (const f of [3, 4, 5]) park(f, 'p12-0');
  park(0, 'p8-0');
  G.plans[0].morale = 100;
  const cut = pitches(0).find((p) => p.star === 5)!;
  assert.deepEqual([cut.kind, cut.cuts], ['cut', [3]]);
  hold('', 8, 3, 7);
  hold('us', 5);
  park(0, 'p0-0');
  const join = pitches(0).find((p) => p.star === 8)!;
  assert.deepEqual([join.kind, join.joins], ['join', [5]]);
});

test('an order you give a whole fleet replaces its plan', () => {
  war();
  calm();
  answer(plan(0));
  send(fleet(0), { b: 'p2-0' });
  run(2000, () => fleet(0).every((s) => !s.mv));
  run(48);
  assert.ok(fleet(0).every((s) => s.loc.b === 'p2-0'));
  assert.equal(G.plans[0].star, null);
});

test('a fleet with no plan that takes a world calls in, and an order or an answer ends the call', () => {
  war();
  calm();
  send(fleet(2), { b: 'p4-1' });
  run(2000, () => G.calls.length);
  assert.equal(G.own['p4-1'], 'us');
  assert.deepEqual([G.calls, G.plans[2].why], [[2], 'done']);
  answer(stay(2));
  assert.deepEqual(G.calls, []);
  G.calls = [2];
  answer(plan(2, 'take'));
  assert.deepEqual(G.calls, []);
  assert.notEqual(G.plans[2].star, null);
});

test('the enemy picks plans of its own, among those its commanders would follow', () => {
  war();
  G.ai = G.t;
  run(24 * 3);
  assert.ok([3, 4, 5].some((f) => G.plans[f].star !== null));
  assert.deepEqual(G.calls, [], 'only your fleets call');
});

test('morale rises with victories, falls with lost ships, and decides what a commander will risk', () => {
  war();
  calm();
  send([...fleet(0), ...fleet(1)], { b: FLEETS[3].at });
  run(3000, () => G.fights[FLEETS[3].at]);
  run(3000, () => !G.fights[FLEETS[3].at]);
  assert.ok(G.plans[0].morale > 50 && G.plans[1].morale > 50);
  war();
  calm();
  // two worn fleets next door
  for (const f of [3, 4]) park(f, 'p4-0');
  for (const s of [...fleet(3), ...fleet(4)]) s.hull = 70;
  const shut = () => pitches(1).find((p) => p.need);
  const p = shut()!;
  assert.ok(p.need! > 50);
  answer(p);
  assert.equal(G.plans[1].star, null, 'what a commander will not do cannot be chosen');
  G.plans[1].morale = p.need!;
  assert.ok(pitches(1).some((q) => !q.need && q.star === p.star));
});

test('a fleet that is lost no longer calls', () => {
  war();
  calm();
  G.calls = [0, 1];
  park(0, FLEETS[3].at);
  for (const s of fleet(0)) s.hull = 0.1;
  run(100, () => fleet(0).every((s) => !s.hull));
  assert.ok(fleet(0).every((s) => !s.hull));
  assert.deepEqual(G.calls, [1]);
});

test('leaving a battle costs a parting shot', () => {
  war();
  calm();
  park(0, FLEETS[3].at);
  run(1);
  const had = fleet(0).map((s) => s.hull);
  send(fleet(0), { b: 'p0-0' });
  fleet(0).forEach((s, i) => assert.ok(Math.abs(s.hull - Math.max(0, had[i] - 25)) < 1e-9));
});

test('a fleet calls once when it is badly losing a battle, and an answer pulls it out', () => {
  war();
  calm();
  for (const s of fleet(0)) s.hull = 40;
  send(fleet(0), { b: FLEETS[3].at });
  run(3000, () => G.calls.length);
  assert.deepEqual([G.calls, G.plans[0].why], [[0], 'trouble']);
  answer(plan(0, 'mend'));
  assert.ok(
    fleet(0)
      .filter((s) => s.hull > 0)
      .every((s) => s.mv),
  );
});

test('gates join every sector, and fleets do not pass through enemy ones', () => {
  const seen = new Set([0]);
  for (const i of seen) for (const { to } of NEXT[i]) seen.add(to);
  assert.equal(seen.size, SECTORS.length);
  const f = freshFront();
  assert.ok(f.posts.filter((p, i) => i && p.us > 0 && wayFor(f, 'us', i, 0).length > 1).length > 4, 'fleets can reach the first sector');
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
    const f = freshFront(dice),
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
