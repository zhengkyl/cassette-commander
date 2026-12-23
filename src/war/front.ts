// ---------- MOCK: the war for the galaxy, so that moving fleets between sectors can be tried. It only counts fleets, and is not
// tied to the war you play inside the first sector. The numbers come from simulated wars there: one more fleet hardly makes up for
// having the wrong strategy, and two more do
import { mix, type Vec } from '../maths.ts';
import type { Side } from './galaxy.ts';
import { hop, NEXT, route, SECTORS } from './milkyway.ts';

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
}

const DAY = 24,
  WAR = 45, // days for one fleet's advantage to take a whole sector
  EDGE = 1.5; // fleets a better strategy is worth

export const freshFront = (): Front => {
  const f: Front = { posts: [], trips: [], day: 0, dice: 77 };
  f.posts = SECTORS.map(({ i, side }) => {
    const front = !!side && NEXT[i].some((j) => SECTORS[j].side && SECTORS[j].side !== side),
      fight = i === 0 || (front && i % 3 === 0),
      n = front ? 2 : i % 2;
    return {
      ours: fight ? 0.5 : side === 'us' ? 1 : 0,
      theirs: fight ? 0.5 : side === 'them' ? 1 : 0,
      us: i === 0 ? 3 : fight ? 2 + (i % 2) : side === 'us' ? n : 0,
      them: i === 0 ? 3 : fight ? 2 + ((i >> 1) % 2) : side === 'them' ? n : 0,
      edge: fight && i ? (i % 2 ? 1 : -1) : 0,
    };
  });
  return f;
};

const roll = (f: Front) => (f.dice = (f.dice * 1664525 + 1013904223) >>> 0) / 4294967296;
export const contested = (p: Post) => (p.us > 0 && (p.them > 0 || p.theirs > 0)) || (p.them > 0 && p.ours > 0);
export const holds = (p: Post): Side | 'mixed' | '' => (p.ours && p.theirs ? 'mixed' : p.ours ? 'us' : p.theirs ? 'them' : '');

// fleets go through any sector the other side does not wholly hold
export const wayFor = (f: Front, side: Side, from: number, to: number) =>
  route(from, to, (i) => f.posts[i][side === 'us' ? 'theirs' : 'ours'] < 1);
export const travel = (way: number[]) => way.slice(1).reduce((h, j, i) => h + hop(way[i], j), 0);

// send one fleet off
export const dispatch = (f: Front, side: Side, from: number, to: number, t: number) => {
  const [, ...way] = wayFor(f, side, from, to);
  if (!way.length || !f.posts[from][side]) return;
  f.posts[from][side]--;
  f.trips.push({ side, way, from, t0: t, t1: t + hop(from, way[0]) });
};
export const tripAt = (q: Trip, t: number): Vec => mix(SECTORS[q.from].at, SECTORS[q.way[0]].at, Math.min(1, (t - q.t0) / (q.t1 - q.t0)));

const arrive = (f: Front, t: number) => {
  for (const q of f.trips)
    while (q.way.length && t >= q.t1) {
      q.from = q.way.shift()!;
      if (!q.way.length) f.posts[q.from][q.side]++;
      else Object.assign(q, { t0: q.t1, t1: q.t1 + hop(q.from, q.way[0]) });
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

// the enemy looks for ground it could take or save, nearest to falling first, and only goes with enough fleets to win there.
// What counts most is how few of yours are in the way, so a sector you empty is the first it comes for
const plan = (f: Front, t: number) => {
  const coming = (i: number) => f.trips.filter((q) => q.side === 'them' && q.way.at(-1) === i).length,
    goals = f.posts.flatMap((p, i) => {
      const near = p.theirs > 0 || NEXT[i].some((j) => f.posts[j].theirs === 1),
        force = p.us + 1 - p.them - coming(i);
      return near && (p.ours || p.us) && force > 0 ? [{ i, force }] : [];
    });
  for (const { i, force } of goals.sort((a, b) => a.force - b.force)) {
    const spare = f.posts
      .flatMap((p, from) => {
        const way = p.them && !contested(p) ? wayFor(f, 'them', from, i) : [];
        return way.length > 1 ? Array.from({ length: p.them }, () => ({ from, h: travel(way) })) : [];
      })
      .sort((a, b) => a.h - b.h);
    if (spare.length < force) continue;
    for (const { from } of spare.slice(0, force)) dispatch(f, 'them', from, i, t);
    return;
  }
};

export const passed = (f: Front, t: number) => {
  arrive(f, t);
  const day = Math.floor(t / DAY);
  if (!f.day) f.day = day;
  while (f.day < day) {
    f.day++;
    for (const p of f.posts) fight(f, p);
    if (f.day % 9 === 0) plan(f, t);
    // each side builds a new fleet every month, well behind the front
    if (f.day % 30 === 0)
      for (const side of ['us', 'them'] as const) {
        const safe = f.posts.filter((p) => p[side === 'us' ? 'ours' : 'theirs'] === 1 && !contested(p));
        if (safe.length) safe[Math.floor(roll(f) * safe.length)][side]++;
      }
  }
};
