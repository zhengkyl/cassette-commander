// ---------- plans. When a fleet has nothing to do, its commander looks at the map and pitches a few specific plans: which star,
// which fleets, and what it leaves open. The enemy's commanders do the same, and pick for themselves
import { clamp, len, sub } from '../maths.ts';
import { alive, centre, FLEETS, G, hours, type Kind, type Nature, type Reason, send, type Ship } from './fleets.ts';
import { PLANETS, type Side, STARS, where } from './galaxy.ts';
import { cutOff, holder, HOME, inReach, type Lines, linesOf, other, starOf, WORLDS } from './supply.ts';

export const crew = (fleet: number) => G.ships.filter((s) => s.fleet === fleet && alive(s));
const strength = (l: Ship[]) => l.reduce((a, s) => a + s.hull, 0);
const sideOf = (fleet: number) => FLEETS[fleet].side;
const fleetsOf = (side: Side) => FLEETS.filter((f) => f.side === side && crew(f.id).length).map((f) => f.id);
const bound = (b: string, side: Side) => G.ships.filter((s) => alive(s) && s.side === side && s.loc.b === b);
const boundFor = (star: number, side: Side) => G.ships.filter((s) => alive(s) && s.side === side && s.loc.b && starOf(s.loc.b) === star);
const fighting = (fleet: number) => crew(fleet).find((s) => !s.mv && s.loc.b && G.fights[s.loc.b]);
const most = <T>(list: T[], score: (x: T) => number) =>
  list.reduce<T | undefined>((a, x) => (a === undefined || score(x) > score(a) ? x : a), undefined);
// the star most of a fleet is at or going to
const starFor = (fleet: number) => {
  const all = crew(fleet).flatMap((s) => (s.loc.b ? [starOf(s.loc.b)] : []));
  return most(all, (i) => all.filter((j) => j === i).length);
};
const trip = (fleet: number, b: string) => hours(len(sub(where(b, G.t), centre(crew(fleet), G.t))));

// ---------- commanders
// how bad the odds can be before they won't do it, which morale moves, and what they like to pitch. 1 is an even fight
const NERVE: Record<Nature, number> = { bold: 0.95, careful: 0.55, loyal: 0.75 },
  STEADY = 0.6; // how much of it goes from the lowest morale to the highest
const LIKES: Record<Nature, Partial<Record<Kind, number>>> = {
  bold: { strike: 1.6, cut: 1.4 },
  careful: { take: 1.3, relieve: 1.4, defend: 1.4 },
  loyal: { defend: 1.3, relieve: 1.3 },
};
const TOGETHER = 1.5; // the loyal ones like going with another fleet

const WON = 15,
  TOOK = 3,
  LOST = -3; // for each ship
const cheer = (fleet: number, by: number) => {
  G.plans[fleet].morale = clamp(G.plans[fleet].morale + by, 0, 100);
};

export const call = (fleet: number, why: Reason) => {
  G.plans[fleet].why = why;
  if (sideOf(fleet) === 'them') {
    G.plans[fleet].asks = true;
    return;
  }
  delete G.skip['f' + fleet];
  if (!G.calls.includes(fleet)) G.calls.push(fleet);
};

// ---------- pitches
export interface Pitch {
  kind: Kind;
  star: number | null;
  b: string | null; // the world it makes for
  fleets: number[]; // the one pitching it first
  h: number; // until all of them are there
  ours: number; // ships
  foes: number; // enemy ships there, or on their way
  cuts: number[]; // the enemy fleets it would cut off
  frees: number[]; // the fleets of its own side it would put back in supply
  opens: number[]; // the stars it leaves for the enemy to walk into
  need?: number; // the morale it takes, when the commander won't do it
  score: number;
}

const FEAR = 0.25, // how much enemies who could get there in time count
  LATE = 48; // and how long after counts as in time

// the world to make for at a star: the enemy's ships, then the nearest world to take, then any
const aimAt = (star: number, fleet: number, side: Side) => {
  const c = centre(crew(fleet), G.t),
    near = WORLDS[star].slice().sort((a, b) => len(sub(where(a.id, G.t), c)) - len(sub(where(b.id, G.t), c))),
    foes = most(near, (p) => bound(p.id, other(side)).length)!;
  return (bound(foes.id, other(side)).length ? foes : (near.find((p) => G.own[p.id] !== side) ?? near[0])).id;
};

// fleets at a star, or on their way there
const at = (side: Side, star: number) => fleetsOf(side).filter((f) => starFor(f) === star);
const strandedIn = (side: Side, lines: Lines) =>
  fleetsOf(side).filter((f) => {
    const s = starFor(f);
    return s !== undefined && !inReach(side, lines, s);
  });

const pitch = (star: number, fleets: number[], lines: Lines, foeLines: Lines): Pitch | undefined => {
  const [fleet] = fleets,
    side = sideOf(fleet),
    foe = other(side),
    b = aimAt(star, fleet, side),
    h = Math.max(...fleets.map((f) => (starFor(f) === star ? 0 : trip(f, b)))),
    foes = boundFor(star, foe),
    ours = fleets.flatMap(crew),
    helped = at(side, star).filter((f) => !fleets.includes(f)),
    lurking = fleetsOf(foe).filter((f) => starFor(f) !== star && trip(f, b) < h + LATE),
    odds = (strength(foes) + FEAR * strength(lurking.flatMap(crew))) / strength([...ours, ...helped.flatMap(crew)]);
  // one already on its way is enough for a star with no enemy
  if (!foes.length && fleetsOf(side).some((f) => !fleets.includes(f) && G.plans[f].star === star)) return;
  const free = WORLDS[star].filter((p) => !G.own[p.id]).length,
    theirs = WORLDS[star].filter((p) => G.own[p.id] === foe).length,
    mine = WORLDS[star].length - free - theirs;
  // what it does to supply on both sides
  const after = holder(star) === foe ? linesOf(foe, { lost: star }) : foeLines,
    orphans = [...foeLines].filter((i) => i !== star && !after.has(i)),
    cuts = strandedIn(foe, after).filter((f) => !strandedIn(foe, foeLines).includes(f) && starFor(f) !== star),
    mended = lines.has(star) ? lines : linesOf(side, { won: star }),
    adopted = [...mended].filter((i) => i !== star && !lines.has(i)),
    stranded = strandedIn(side, lines),
    frees = stranded.filter((f) => !strandedIn(side, mended).includes(f));
  // stars nobody else is at, that an enemy fleet could be at before they are back
  const opens = [...new Set(fleets.map(starFor))].filter(
    (i): i is number =>
      i !== undefined &&
      i !== star &&
      holder(i) === side &&
      !at(side, i).some((f) => !fleets.includes(f)) &&
      fleetsOf(foe).some((f) => trip(f, WORLDS[i][0].id) < 2 * h),
  );
  const worlds = (l: number[]) => l.reduce((a, i) => a + WORLDS[i].length, 0),
    gain =
      free +
      theirs * 1.8 +
      (foes.length ? mine * 1.5 + foes.length / 3 : 0) +
      worlds(orphans) * 0.8 +
      cuts.length * 4 +
      worlds(adopted) * 0.8 +
      frees.length * 5 +
      (star === HOME[foe] ? 6 : 0),
    cost =
      opens.reduce((a, i) => a + WORLDS[i].length * (i === HOME[side] ? 2 : 0.4), 0) +
      fleets.slice(1).filter((f) => G.plans[f].star !== null).length * 3,
    kind: Kind =
      frees.length || (adopted.length && !lines.has(star))
        ? 'relieve'
        : cuts.length || orphans.length
          ? 'cut'
          : foes.length
            ? mine
              ? 'defend'
              : 'strike'
            : 'take';
  // with its home lost, a side will try anything to take it back
  const last = !lines.size && star === HOME[side];
  if ((odds > 1.05 && !last) || (!foes.length && !free && !theirs)) return;
  const { nature } = FLEETS[fleet],
    { morale } = G.plans[fleet],
    need = Math.ceil(50 + ((odds - NERVE[nature]) / STEADY) * 100),
    liked = (LIKES[nature][kind] ?? 1) * (nature === 'loyal' && fleets.length > 1 ? TOGETHER : 1),
    score =
      ((gain - cost) * (gain > cost ? Math.max(0.1, 1.2 - odds) * liked : 1)) /
      ((h + 36 + 30 * (free + theirs)) * Math.sqrt(fleets.length));
  if (need > 100 && !last) return;
  return {
    kind,
    star,
    b,
    fleets,
    h,
    ours: ours.length,
    foes: foes.length,
    cuts,
    frees,
    opens,
    need: need > morale && !last ? need : undefined,
    score,
  };
};

// going back to be repaired, or to get out of a battle
const WORN = 75;
const mending = (fleet: number, lines: Lines): Pitch[] => {
  const l = crew(fleet),
    hull = strength(l) / l.length,
    side = sideOf(fleet),
    here = starFor(fleet),
    battle = !!fighting(fleet);
  if (hull > WORN && !battle && !l.some((s) => cutOff(s, lines))) return [];
  const lost = !lines.size && !battle && G.own[l[0].loc.b ?? ''] === side; // nowhere is any better
  if (lost) return [];
  const safe = PLANETS.filter(
      (p) =>
        G.own[p.id] === side && (lines.has(p.star) || !lines.size) && !boundFor(p.star, other(side)).length && !(battle && p.star === here),
    ),
    to = most(safe, (p) => -trip(fleet, p.id));
  if (!to) return [];
  const h = to.star === here ? 0 : trip(fleet, to.id);
  return [
    {
      kind: 'mend',
      star: to.star,
      b: to.id,
      fleets: [fleet],
      h,
      ours: l.length,
      foes: 0,
      cuts: [],
      frees: [],
      opens: [],
      score: (battle ? 1 : 1 - hull / 100) * 0.12,
    },
  ];
};

const OFFERS = 3;
// the best few, as different from each other as they can be, then one the commander won't do yet
export const pitches = (fleet: number): Pitch[] => {
  const side = sideOf(fleet),
    lines = linesOf(side),
    foeLines = linesOf(other(side)),
    mates = fleetsOf(side).filter((f) => f !== fleet && !fighting(f)),
    here = fighting(fleet) ? starFor(fleet) : undefined;
  const all = STARS.flatMap((_, star) => {
    // only next to its own lines, or to take its home back
    if (!inReach(side, lines, star)) return [];
    // alone, a battle it is losing is not worth pitching again
    const teams = [...(star === here ? [] : [[fleet]]), ...mates.map((f) => [fleet, f])];
    return teams.flatMap((l) => pitch(star, l, lines, foeLines) ?? []);
  }).concat(mending(fleet, lines));
  all.sort((a, b) => b.score - a.score);
  const picked: Pitch[] = [],
    add = (list: Pitch[], fresh: (p: Pitch) => boolean, n: number) => {
      for (const p of list) if (picked.length < n && !picked.includes(p) && fresh(p)) picked.push(p);
    },
    newStar = (p: Pitch) => picked.every((q) => q.star !== p.star),
    open = all.filter((p) => !p.need);
  add(open, (p) => newStar(p) && picked.every((q) => q.kind !== p.kind), OFFERS);
  add(open, newStar, OFFERS);
  picked.sort((a, b) => b.score - a.score);
  add(
    all.filter((p) => p.need),
    newStar,
    picked.length + 1,
  );
  return picked;
};

export const stay = (fleet: number): Pitch => ({
  kind: 'stay',
  star: null,
  b: null,
  fleets: [fleet],
  h: 0,
  ours: 0,
  foes: 0,
  cuts: [],
  frees: [],
  opens: [],
  score: 0,
});

// everyone in it sets off so that they arrive together. It is acted on at once, even in the middle of a battle
export const answer = ({ kind, star, b, fleets, h, need }: Pitch) => {
  if (need) return;
  for (const f of fleets) {
    Object.assign(G.plans[f], { kind, star, go: b && starFor(f) !== star ? G.t + h - trip(f, b) : G.t, since: G.oid, warned: null });
    G.calls = G.calls.filter((c) => c !== f);
    if (star !== null) carryOn(f);
  }
};

// ---------- carrying them out
// a battle it is badly losing is worth a call, once
const BAD = 0.6;
const losing = (fleet: number, b: string) => {
  const side = sideOf(fleet),
    here = (s: Side) => strength(bound(b, s).filter((x) => !x.mv)),
    plan = G.plans[fleet];
  if (plan.warned === b || here(side) > here(other(side)) * BAD) return;
  plan.warned = b;
  call(fleet, 'trouble');
};

const done = (fleet: number) => {
  Object.assign(G.plans[fleet], { kind: 'stay', star: null });
  call(fleet, 'done');
};

// the next step of its plan
const carryOn = (fleet: number) => {
  const plan = G.plans[fleet],
    { star, kind } = plan,
    side = sideOf(fleet),
    foe = other(side);
  if (star === null || G.t < plan.go) return;
  // ships you sent somewhere yourself get there first, and a whole fleet you sent gives up its plan
  const strays = crew(fleet).filter((s) => s.mv && !(s.loc.b && starOf(s.loc.b) === star) && s.mv.o >= plan.since);
  if (strays.length === crew(fleet).length) {
    Object.assign(plan, { kind: 'stay', star: null });
    return;
  }
  const ready = crew(fleet).filter((s) => !strays.includes(s) && !(s.flee && s.hull < 90)); // ships that withdrew are repaired first
  if (!ready.length) return;
  const go = (b: string) => {
      const l = ready.filter((s) => s.loc.b !== b);
      if (l.length) send(l, { b });
    },
    { b } = ready[0].loc;
  if (!b || starOf(b) !== star)
    return go(kind === 'mend' ? (WORLDS[star].find((p) => G.own[p.id] === side)?.id ?? WORLDS[star][0].id) : aimAt(star, fleet, side));
  if (ready.some((s) => s.mv)) return;
  if (kind === 'mend') {
    const world = WORLDS[star].find((p) => G.own[p.id] === side);
    if (world && G.own[b] !== side) go(world.id);
    else if (!world || ready.every((s) => s.hull > 98 || cutOff(s))) done(fleet);
    return;
  }
  const claims = inReach(side, linesOf(side), star),
    foes = boundFor(star, foe);
  if (claims && G.own[b] !== side && !foes.some((s) => !s.mv)) return; // taking it
  const next = foes.length || (claims && WORLDS[star].some((p) => G.own[p.id] !== side));
  if (next) go(aimAt(star, fleet, side));
  else done(fleet);
};

export const follow = () => {
  const lines = { us: linesOf('us'), them: linesOf('them') };
  for (const { id: fleet, side } of FLEETS) {
    const plan = G.plans[fleet],
      l = crew(fleet);
    if (!l.length) continue;
    if (plan.asks) decide(fleet);
    const battle = fighting(fleet);
    if (battle) {
      losing(fleet, battle.loc.b!);
      continue;
    }
    plan.warned = null;
    const cut = l.some((s) => cutOff(s, lines[side]));
    if (cut && !plan.cut) call(fleet, 'cut');
    plan.cut = cut;
    if (!G.calls.includes(fleet)) carryOn(fleet);
  }
};

// ---------- what happens to fleets, and what they make of it
const there = (b: string, side: Side) => FLEETS.filter((f) => f.side === side && crew(f.id).some((s) => !s.mv && s.loc.b === b));
export const won = (b: string, side: Side) => {
  for (const f of there(b, side)) cheer(f.id, WON);
};
export const lost = (fleet: number) => {
  cheer(fleet, LOST);
  if (!crew(fleet).length) G.calls = G.calls.filter((f) => f !== fleet);
};

// a fleet without a plan that took a world with every ship it has left asks what is next
export const took = (b: string, side: Side) => {
  for (const { id } of there(b, side)) {
    cheer(id, TOOK);
    if (G.plans[id].star === null && crew(id).every((s) => !s.mv && s.loc.b === b)) call(id, 'done');
  }
};

// ---------- the enemy's commanders pick what they would pitch, and do not always see what is best
const WHIM = 0.6;
const decide = (fleet: number) => {
  G.plans[fleet].asks = false;
  const pick = most(
    pitches(fleet)
      .filter((p) => !p.need && p.score > 0)
      .map((p) => ({ p, s: p.score * (1 - WHIM * Math.random()) })),
    (o) => o.s,
  );
  if (pick) answer(pick.p);
};

// the ones with nothing to do think again
export const think = () => {
  for (const f of fleetsOf('them')) if (G.plans[f].star === null && !fighting(f)) G.plans[f].asks = true;
};
