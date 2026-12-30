// ---------- the order as a sentence, and what each word in it can be
import { fill, TEXT } from '../text.ts';
import { chances, doing, flights, meets, meetup, meetups, remarks, time } from './facts.ts';
import {
  about,
  aimAt,
  crew,
  failed,
  listed,
  making,
  nameOf,
  pickVerb,
  point,
  pointed,
  refused,
  takeAlong,
  type Trip,
  trip,
  turnTo,
  type Verb,
  verb,
} from './orders.ts';
import { everywhere, far, over, reach, same } from './preview.ts';
import { close } from '../view/camera.ts';
import { ticksLeft } from '../war/courses.ts';
import { inReach, linked, reached } from '../war/crews.ts';
import { STARS } from '../war/galaxy.ts';
import { span } from '../war/names.ts';
import { type Aim, isOpen, sysOf } from '../war/routes.ts';
import { adrift, type Fleet, foesIn, isField, isWorld, owner, type System, type Target } from '../war/space.ts';
import { band, besides, clashesOf } from '../war/systems.ts';
import { chosen, G, living } from '../war/war.ts';

const T = TEXT.orders;
const VERBS: Verb[] = ['take', 'intercept', 'cut', 'defend', 'attack', 'join', 'leave'];

export interface Option {
  name: string;
  note?: string;
  time?: string;
  can: boolean;
  on?: boolean;
  aim?: Aim;
  set: () => void;
}
interface Thing extends Omit<Option, 'set'> {
  aim: Aim;
  n?: number;
  here: boolean;
}
// what a verb can be about. The ones that can't be picked say why
export const objects = (verb: Verb, list: Fleet[]): Thing[] => {
  const sys = sysOf(list),
    from = (o: Target) => reach.get(o.kind === 'fleet' && isField(o.in) ? o.in.world : o)?.n,
    then = (o: Target) => sys.t + (from(o) ?? 0) * sys.tick,
    row = (to: Target, note: string, more: Partial<Thing> & { ok?: boolean } = {}): Thing => {
      const z = isWorld(to) ? to.field : to.kind === 'fleet' ? to.in : null,
        here = !!z && z !== (sys as unknown) && list.every((f) => f.in === z),
        n = from(to);
      return { name: nameOf(to), note, here, n, can: !here && !!n, time: here ? T.here : n ? time(n, sys) : '', aim: { to }, ...more };
    },
    threat = (to: Target) => {
      const [e] = sys.fleets.filter((e) => e.side !== 'us' && e.plan?.to === to).sort((d, e) => ticksLeft(d) - ticksLeft(e));
      return e ? fill(T.threat, { fleet: e.name, time: time(ticksLeft(e), sys) }) : T.noThreat;
    },
    met = meetups(sys, list).filter((o) => o.goal.kind !== 'fleet' && !adrift(o.goal)),
    meeting = (o: (typeof met)[number]) => row(o.goal, o.note, { name: o.name, aim: o.aim });
  if (verb === 'take')
    return sys.worlds
      .filter((b) => owner(b) !== 'us')
      .map((b) => {
        const foes = foesIn(b.field, 'us');
        return row(b, [foes.length ? fill(T.against, { fleets: listed(foes) }) : T.nobodyThere, ...chances(b, from(b) ?? 0)].join('. '));
      });
  if (verb === 'cut')
    return reached(sys)
      .filter((l) => inReach(sys, l, then(l)) && linked(sys, l) !== 'us')
      .sort((l, m) => Number(!!linked(sys, m)) - Number(!!linked(sys, l)))
      .map((l) => row(l, chances(l, from(l) ?? 0).join('. '), { name: l.name }));
  if (verb === 'intercept') return met.filter((o) => o.side !== 'us').map(meeting);
  if (verb === 'defend')
    return [...sys.worlds.filter((b) => owner(b) === 'us'), ...sys.pairs.filter((l) => linked(sys, l, then(l)) === 'us')].map((o) => row(o, threat(o)));
  if (verb === 'leave') return sys.gates.map((d) => row(d, ''));
  if (verb === 'attack') return sys.fleets.filter((f) => f.side !== 'us').map((e) => row(e, doing(e), { name: e.name }));
  const sides = (who: Fleet[]) => fill(T.sides, { yours: listed(who.filter((f) => f.side === 'us')), enemy: listed(who.filter((f) => f.side !== 'us')) });
  return [
    ...clashesOf(sys)
      .filter(({ to, who }) => !list.includes(to as Fleet) && !who.every((f) => f.side !== 'us' || list.includes(f)))
      .map(({ to, name, who }) => row(to, sides(who), { name, aim: meetups(sys, list).find((o) => o.goal === to)?.aim ?? { to } })),
    ...met.filter((o) => o.side === 'us').map(meeting),
    ...sys.fleets
      .filter((f) => f.side === 'us' && (!f.plan || (f.plan.to.kind === 'place' && f.plan.to.stop)) && !list.includes(f))
      .map((f) => row(besides(f).to, doing(f), { name: f.name, aim: { ...besides(f), team: f } })),
  ];
};
// the words for a trip, or for what would be one
const said = ({ to, team, sync, when }: Aim, sys: System): [Verb, string] => {
  const with_ = sync && flights(sys).find((o) => o.fleets.includes(sync));
  if (team) return ['join', team.name];
  if (to.kind === 'star' || to.kind === 'gate') return ['leave', to.name];
  if (to.kind === 'fleet') return when || to.side === 'us' ? ['join', nameOf(to)] : ['attack', to.name];
  if (to.kind === 'clash') return ['join', to.name];
  if (with_) return [with_.side === 'us' ? 'join' : 'intercept', meetup(sys, with_).name];
  if (to.kind === 'link') return [linked(sys, to) === 'us' ? 'defend' : 'cut', to.name];
  if (to.kind !== 'planet') return ['go', T.open];
  const away = to.field.of !== sys ? STARS[to.field.of.star].code + ' ' : '';
  return [owner(to) === 'us' ? 'defend' : 'take', away + to.name];
};
// your other fleets, to go along or not. Those that stay together go together, and one that you are to meet is there already
const company = (list: Fleet[], t: Trip): Option[] => {
  const met = t.sync ? (flights(sysOf(list)).find((o) => o.fleets.includes(t.sync!))?.fleets ?? []) : [],
    own = living('us').filter((f) => !band(list[0]).includes(f) && !met.includes(f) && f !== t.team && f !== t.goal);
  return [...new Set(own.map((f) => band(f)[0]))].map((f) => {
    const all = band(f),
      ids = all.map((f) => f.id),
      on = ids.every((i) => G.sel.includes(i)),
      there = all.every((f) => (isWorld(t.goal) && f.in === t.goal.field) || (t.goal.kind === 'star' && f.in.of.star === t.goal.star));
    return {
      name: listed(all),
      note: there ? T.already : (all[0].in.of !== sysOf(list) ? STARS[all[0].in.of.star].code + ', ' : '') + doing(f),
      on,
      can: !there,
      set: () => takeAlong(ids, !on),
    };
  });
};
// what there is to pick from at the step you are on
const answers = (list: Fleet[]): Option[] => {
  if (trip?.changed) return company(list, trip);
  if (verb)
    return objects(verb, list).map((o) => ({
      ...o,
      set: () => {
        point(null);
        aimAt(o.aim);
      },
    }));
  // it takes a moment to work out how far everything is, and before that there is nothing to say about what it can't do
  const ready = everywhere(list).every((to) => reach.has(to));
  return VERBS.map((v) => {
    const l = objects(v, list).filter((o) => o.can);
    return {
      name: T.verbs[v],
      note: l.length ? l.map((o) => o.name).join(', ') : ready ? T.none[v as keyof typeof T.none] : '',
      can: l.length > 0,
      set: () => pickVerb(v),
    };
  });
};

export interface Word {
  text: string;
  ask?: boolean; // the one you are on
  set?: () => void; // goes back to where you picked it
}
export interface Sentence {
  step: string;
  words: Word[];
  notes: string;
  rows: Option[];
  can: boolean;
}
// the order as it stands, for the window: its words, what else there is to know, and what the word you are on could be
export const sentence = (): Sentence | null => {
  const list = chosen();
  if (!list.length || crew[0] !== list[0] || G.over || (close() > 0.5 && !making())) return null;
  const on = making() ? trip : null,
    sys = sysOf(list),
    own = band(list[0]),
    others = list.filter((f) => !own.includes(f)),
    // what a click would do is all there is to see while you point at it on the map, but empty space is no such thing
    at = !on && !pointed && over && !over.z && (over.sync || !isOpen(over.to)) && !(over.to.kind === 'fleet' && over.to.side === 'us') && !list.every((f) => same(f, over!)) ? over : null,
    [does, what] = on ? said({ ...on, to: on.goal }, sys) : at ? said(at, sys) : [verb, null],
    rows = at ? [] : answers(list),
    hours = at && !at.sync ? (far.length ? Math.max(...far.map((j) => j.hours)) : (reach.get(at.to as Target)?.n ?? 0) * sys.tick) : 0,
    no = failed && (!at || refused === about(list, at)) ? failed : '',
    words: Word[] = [
      { text: `${listed(on ? own.filter((f) => list.includes(f)) : list)},` },
      does ? { text: T.verbs[does], set: () => turnTo('target') } : { text: T.doWhat, ask: true },
    ];
  if (what)
    words.push({
      text: what,
      set:
        does === 'go'
          ? undefined
          : () => {
              turnTo('target');
              pickVerb(does);
            },
    });
  else if (does) words.push({ text: T.what, ask: true });
  if (on) words.push({ text: others.length ? fill(T.with, { fleets: listed(others) }) : does === 'join' ? T.nobody : T.alone, ask: rows.length > 0 });
  const hint = at?.sync ? meetups(sys, list).find((o) => o.aim.sync === at.sync)?.note : at && chances(at.to, reach.get(at.to as Target)?.n ?? 0).join('. ');
  return {
    step: T.steps[on ? 'fleets' : 'target'],
    words,
    notes: on
      ? [failed, remarks(on, sys)].filter(Boolean).join('. ')
      : no ||
        (at
          ? [hours && fill(T.arrival, { time: span(hours) }), hint].filter(Boolean).join('. ')
          : trip && !verb
            ? fill(T.now, { order: said({ ...trip, to: trip.goal }, sys).map((x, i) => (i ? x : T.verbs[x as Verb])).join(' '), time: time(meets(trip, sys), sys) })
            : ''),
    rows,
    can: !!on,
  };
};
