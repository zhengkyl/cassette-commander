// ---------- MOCK: the war for the galaxy, so that moving fleets between sectors can be tried. It only counts fleets, and is not
// tied to the war you play inside the first sector. The numbers come from simulated wars there: one more fleet hardly makes up for
// having the wrong strategy, and two more do
import { mix, ramp, type Vec } from '../maths.ts';
import type { Side } from './galaxy.ts';
import { NEXT, reach, route, SECTORS } from './milkyway.ts';

export type Fleets = Record<Side, number>;
export interface Post extends Fleets {
  ours: number; // how much of it is yours, 0 to 1
  theirs: number;
  edge: number; // whose strategy beats the other's there: 1 yours, -1 theirs, 0 neither
}

// a fleet between sectors
export interface Trip {
  side: Side;
  way: number[]; // the sectors still ahead, after the one it left
  from: number;
  t0: number;
  t1: number;
}

export interface Front {
  posts: Post[];
  trips: Trip[];
  day: number; // the last day worked out
  dice: number;
  past: number[][]; // how each sector stood, from -1 theirs to 1 yours, a month ago and before that
}

const DAY = 24,
  JUMP = 3 * DAY, // to cross a sector from one gate to the next. The jump itself takes no time
  BEFORE = 150, // days of war before the game begins
  WAR = 45, // days for one fleet's advantage to take a whole sector
  EDGE = 1.5; // fleets a better strategy is worth

export const freshFront = (): Front => {
  const f: Front = { posts: [], trips: [], day: 0, dice: 77, past: [] };
  f.posts = SECTORS.map(({ i, side }) => {
    const front = !!side && NEXT[i].some((j) => SECTORS[j].side && SECTORS[j].side !== side),
      fight = front && i % 3 === 0,
      n = front ? 2 : i % 2;
    return {
      ours: fight ? 0.5 : side === 'us' ? 1 : 0,
      theirs: fight ? 0.5 : side === 'them' ? 1 : 0,
      us: fight ? 2 + (i % 2) : side === 'us' ? n : 0,
      them: fight ? 2 + ((i >> 1) % 2) : side === 'them' ? n : 0,
      edge: fight ? (i % 2 ? 1 : -1) : 0,
    };
  });
  const start = 11; // the day the game begins
  f.day = start - BEFORE;
  for (let d = f.day; d <= start; d++) passed(f, d * DAY);
  f.posts[0] = { ours: 0.5, theirs: 0.5, us: 3, them: 3, edge: 0 };
  return f;
};

const roll = (f: Front) => (f.dice = (f.dice * 1664525 + 1013904223) >>> 0) / 4294967296;
export const contested = (p: Post) => (p.us > 0 && (p.them > 0 || p.theirs > 0)) || (p.them > 0 && p.ours > 0);
export const lean = (p: Post) => p.ours - p.theirs;
export const holds = (p: Post): Side | 'mixed' | '' => (p.ours && p.theirs ? 'mixed' : p.ours ? 'us' : p.theirs ? 'them' : '');

// fleets go through any sector the other side does not wholly hold
const passable = (f: Front, side: Side) => (i: number) => f.posts[i][side === 'us' ? 'theirs' : 'ours'] < 1;
export const wayFor = (f: Front, side: Side, from: number, to: number) => route(from, to, passable(f, side));
export const travel = (way: number[]) => (way.length - 1) * JUMP;

// send one fleet off
export const dispatch = (f: Front, side: Side, from: number, to: number, t: number) => {
  const [, ...way] = wayFor(f, side, from, to);
  if (!way.length || !f.posts[from][side]) return;
  f.posts[from][side]--;
  f.trips.push({ side, way, from, t0: t, t1: t + JUMP });
};
// it crosses the sector it is in, and then it is suddenly in the next
export const tripAt = (q: Trip, t: number): Vec => mix(SECTORS[q.from].at, SECTORS[q.way[0]].at, ramp(0.85, 1, (t - q.t0) / (q.t1 - q.t0)));

const arrive = (f: Front, t: number) => {
  for (const q of f.trips)
    while (q.way.length && t >= q.t1) {
      q.from = q.way.shift()!;
      if (!q.way.length) f.posts[q.from][q.side]++;
      else Object.assign(q, { t0: q.t1, t1: q.t1 + JUMP });
    }
  f.trips = f.trips.filter((q) => q.way.length);
};

// a day of fighting in one sector
const fight = (f: Front, p: Post) => {
  if (!p.us && !p.them) return;
  const both = p.us && p.them,
    push = p.us - p.them + (both ? p.edge * EDGE : 0),
    by = Math.max(-0.06, Math.min(0.06, push / WAR));
  if (by > 0) {
    p.theirs = Math.max(0, p.theirs - by);
    p.ours = Math.min(1 - p.theirs, p.ours + by);
  } else {
    p.ours = Math.max(0, p.ours + by);
    p.theirs = Math.min(1 - p.ours, p.theirs - by);
  }
  if (!both) return;
  if (roll(f) < 1 / 25) p.edge = Math.floor(roll(f) * 3) - 1;
  // now and then the side doing worse loses a fleet, and faster once it holds no ground there
  const weak = push + (roll(f) - 0.5) * 3 > 0 ? 'them' : 'us';
  if (roll(f) < (p[weak === 'us' ? 'ours' : 'theirs'] ? 1 / 40 : 1 / 10)) p[weak]--;
};

// each side's admirals look for ground they could take or save, nearest to falling first, and only go with enough fleets to win
// there. What counts most is how few enemies are in the way, so a sector left empty is the first they come for. Yours leave the
// home sector to you
const plan = (f: Front, side: Side, t: number) => {
  const foe = side === 'us' ? 'them' : 'us',
    [mine, others] = side === 'us' ? (['ours', 'theirs'] as const) : (['theirs', 'ours'] as const),
    coming = (i: number) => f.trips.filter((q) => q.side === side && q.way.at(-1) === i).length,
    goals = f.posts.flatMap((p, i) => {
      const near = p[mine] > 0 || NEXT[i].some((j) => f.posts[j][mine] === 1),
        force = p[foe] + 1 - p[side] - coming(i);
      return near && (p[others] || p[foe]) && force > 0 && (i || side === 'them') ? [{ i, force }] : [];
    });
  let moves = 4;
  for (const { i, force } of goals.sort((a, b) => a.force - b.force)) {
    const { far } = reach(i, passable(f, side)),
      spare = f.posts
        .flatMap((p, from) =>
          from === i || contested(p) || far[from] === Infinity
            ? []
            : Array.from({ length: from || side === 'them' ? p[side] : 0 }, () => from),
        )
        .sort((a, b) => far[a] - far[b]);
    if (spare.length < force) continue;
    for (const from of spare.slice(0, force)) dispatch(f, side, from, i, t);
    if (!--moves) return;
  }
};

export const passed = (f: Front, t: number) => {
  arrive(f, t);
  const day = Math.floor(t / DAY);
  while (f.day < day) {
    f.day++;
    for (const p of f.posts) fight(f, p);
    const turn = Math.abs(f.day % 8);
    if (turn === 0) plan(f, 'them', t);
    if (turn === 4) plan(f, 'us', t);
    if (f.day % 30) continue;
    f.past = [f.posts.map(lean), ...f.past].slice(0, 3);
    // each side builds new fleets every month, well behind the front
    for (const side of ['us', 'them'] as const) {
      const safe = f.posts.filter((p) => p[side === 'us' ? 'ours' : 'theirs'] === 1 && !contested(p));
      for (let i = 0; i < 4 && safe.length; i++) safe[Math.floor(roll(f) * safe.length)][side]++;
    }
  }
};
