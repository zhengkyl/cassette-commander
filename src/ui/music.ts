// ---------- the music. Calm is an orchestra with long rests. As a fight between fleets nears it fades, and a clock ticks faster and faster.
// The fight is a slow heartbeat and one low note on a piano, and near its end your ears ring louder and louder. If there is no fight after
// all, the clock slows down and ends on a chord. A siege is only the calm, further away, and a heartbeat. music/score.py makes the sounds
import { $, store, stored } from '../page.ts';
import calm from '../music/calm.mp3';
import hall from '../music/hall.mp3';
import heart from '../music/heart.mp3';
import home from '../music/home.mp3';
import hum from '../music/hum.mp3';
import piano from '../music/piano.mp3';
import ring from '../music/ring.mp3';
import tick from '../music/tick.mp3';
import tock from '../music/tock.mp3';
import { ramp } from '../maths.ts';
import { level, pace, speed } from './clock.ts';
import { overAt } from '../war/ahead.ts';
import { danger } from '../war/danger.ts';
import { G } from '../war/war.ts';
import type { World } from '../war/space.ts';

const LEAD = 1, // seconds of a loop that are repeated on both ends of its file, since an MP3 starts and ends a little off
  LOOPS = { calm: 208, hum: 32, ring: 32 }, // seconds
  REST = 49, // the bar of the calm piece where the last rest is. It starts and comes back there, and grows into the softest phrase
  BAR = 4, // seconds
  WARNING = 20, // how many seconds before a fight the clock starts
  CLIMAX = 12, // the last seconds of a fight, when your ears ring
  CLIMB = 7, // but the ringing takes at least this many to get to the top, so a fight that is over in a moment is no shriek
  STEP = 60 / 66 / 2, // seconds. The piano plays on every step, and the heart beats on every other one, 66 times a minute
  HURRY = 3, // how many times as fast the clock goes by the time the fight starts
  // tunes for the clock, in half steps from D. It goes round the first, and ends with the second if there is no fight
  CLOCK = [0, -5, 3, -5], // D A F A
  RESOLVE = [5, 2, -1, 0], // G E C# D
  SLOW = 0.9, // seconds. Where the clock has slowed down to by the end of that
  ACCENT = [1, 0.6, 0.78, 0.6]; // how hard the piano plays, step by step

// how loud things are, in decibels, by how near a fight is or how near its end
type Curve = [x: number, value: number][];
const TICKS: Curve = [
    [0, -9],
    [1, -4],
  ],
  BEATS: Curve = [
    [0, -9],
    [1, -5],
  ],
  RING: Curve = [
    [0, -90],
    [0.02, -40],
    [0.33, -27],
    [0.67, -15],
    [0.88, -6],
    [1, 0],
  ],
  SIEGE = 10 ** (-12 / 20),
  AFTER = 0.28, // how much of the ringing stays once a fight is over
  CALM: Curve = [
    [0, 1],
    [0.5, 0.3],
    [0.9, 0],
  ], // and this one is not in decibels, but by how much of the calm is gone
  AWAY = 0.36; // which is this much in a siege

const at = (points: Curve, x: number) => {
  const i = points.findIndex((p) => p[0] >= x);
  if (i < 1) return points.at(i)![1];
  const [[a, from], [b, to]] = [points[i - 1], points[i]];
  return from + ((to - from) * (x - a)) / (b - a);
};
const gain = (points: Curve, x: number) => 10 ** (at(points, x) / 20);
const load = async (ctx: AudioContext, url: string) => ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());

const loop = (ctx: AudioContext, buffer: AudioBuffer, length: number, from = 0) => {
  const sound = new AudioBufferSourceNode(ctx, { buffer, loop: true, loopStart: LEAD / 2, loopEnd: LEAD / 2 + length });
  sound.start(0, LEAD + from);
  return sound;
};
const tune = async () => {
  const ctx = new AudioContext({ sampleRate: 32000 }), // plenty for an orchestra, and a third less memory
    [piece, room, low, ears, ...hits] = await Promise.all(
      [calm, hall, hum, ring, heart, piano, tick, tock, home].map((url) => load(ctx, url)),
    ),
    silent = () => new GainNode(ctx, { gain: 0 }),
    band = {
      ctx,
      piece,
      calm: silent(),
      hum: silent(),
      ring: silent(),
      beat: new GainNode(ctx),
      heart: hits[0],
      piano: hits[1],
      tick: hits[2],
      tock: hits[3],
      home: hits[4],
    },
    out = silent(),
    // the echo of the hall. It was made at 48000 samples a second, and with fewer of them it is that much quieter
    echo = new ConvolverNode(ctx, { buffer: room, disableNormalization: true }),
    wet = new GainNode(ctx, { gain: Math.sqrt(48000 / ctx.sampleRate) });
  for (const dry of [band.ring, band.beat]) {
    dry.connect(out);
    dry.connect(wet);
  }
  wet.connect(echo).connect(out);
  band.calm.connect(out);
  loop(ctx, low, LOOPS.hum).connect(band.hum).connect(out);
  loop(ctx, ears, LOOPS.ring).connect(band.ring);
  out.connect(new DynamicsCompressorNode(ctx, { threshold: -3, ratio: 20, knee: 0, attack: 0.002, release: 0.1 })).connect(ctx.destination);
  out.gain.setTargetAtTime(0.7, ctx.currentTime, 1);
  return band;
};

let on = stored('fleet-music').on !== false,
  band: ReturnType<typeof tune> | undefined; // there is none until the first click or key, since a browser allows no sound before
export let playing: Awaited<ReturnType<typeof tune>> | undefined;

// it stops while the page is hidden, like the war does
const wake = async () => {
  if (on && !document.hidden) band ??= tune();
  playing = await band;
  if (on && !document.hidden) playing?.ctx.resume();
  else playing?.ctx.suspend();
};

let gone = 0, // how much of the calm is gone, from 0 to 1
  piece: AudioBufferSourceNode | undefined; // the calm one, while it can be heard
const orchestra = (loud: number) => {
  const { ctx, calm, piece: buffer } = playing!;
  calm.gain.setTargetAtTime(loud, ctx.currentTime, 0.1);
  if (loud && !piece) {
    piece = loop(ctx, buffer, LOOPS.calm, REST * BAR);
    piece.connect(calm);
  } else if (!loud && piece) {
    piece.stop(ctx.currentTime + 1);
    piece = undefined;
  }
};

// notes are planned a little ahead, since the page is not on time enough for a beat
const AHEAD = 0.6;
let next = 0, // when the next step is
  count = 0, // and which one, since this kind of beat began
  planned: { note: AudioBufferSourceNode; at: number }[] = [];
const strike = (buffer: AudioBuffer, at: number, loud: number, up = 0) => {
  const { ctx, beat } = playing!,
    note = new AudioBufferSourceNode(ctx, { buffer, detune: up * 100 });
  note.connect(new GainNode(ctx, { gain: loud })).connect(beat);
  note.start(at);
  planned = [...planned.filter((x) => x.at > ctx.currentTime), { note, at }];
};
// takes back what has not been heard yet, and says when the first of it was to be
const takeBack = (now: number) => {
  const late = planned.filter((x) => x.at > now + 0.02);
  for (const { note } of late) note.stop();
  planned = [];
  return Math.min(next, ...late.map((x) => x.at));
};
const clock = (at: number, loud: number, up: number) => strike(count % 2 ? playing!.tock : playing!.tick, at, loud, up);
// the clock slows down step by step, and its last note comes with a chord. Says when it is over
const resolve = (at: number, step: number, loud: number) => {
  RESOLVE.forEach((up, i) => {
    clock(at, loud, up);
    count++;
    if (i === RESOLVE.length - 1) strike(playing!.home, at, 0.6);
    at += step + ((SLOW - step) * (i + 1)) / (RESOLVE.length - 1);
  });
  return at;
};

export let mood: 'near' | 'fight' | 'siege' | '' = '';
let followed: World | undefined, // the fight that the ringing goes by
  near = 0, // how near a fight was when the clock last ticked, from 0 to 1
  hurry = 0, // and how far the clock has sped up
  close = 0, // how near the end of the fight is, as far as the ringing has climbed
  ringing = 0; // how loud your ears still ring
export const play = (dt: number) => {
  if (!playing || playing.ctx.state !== 'running') return;
  const { ctx, hum, ring, heart, piano } = playing,
    now = ctx.currentTime,
    was = mood,
    { until, fights, siege } = danger(),
    towards = (from: number, to: number, seconds: number) => from + (to - from) * (1 - Math.exp(-dt / seconds)),
    // seconds, as time runs without a stop to give orders. The clock goes on if you slow time down by zooming in, unless that is by a lot
    wait = (until * 3600) / pace(),
    soon = wait < WARNING * (was === 'near' ? 3 : 1);
  // out in the cluster everything is over in a moment, so it stays calm there
  mood = level > 2 ? '' : fights.length ? 'fight' : soon ? 'near' : siege ? 'siege' : '';
  if (mood === 'near') near = ramp(WARNING, WARNING / 2, wait);
  const tense = mood === 'fight' || mood === 'near',
    away = { fight: 1, near, siege: AWAY, '': 0 }[mood],
    // it speeds up more and more
    step = () => STEP / (1 + (HURRY - 1) * hurry ** 3),
    ticks = gain(TICKS, near);
  gone = towards(gone, away, mood === 'fight' ? 0.8 : away > gone ? 3 : 5);
  orchestra(at(CALM, gone));
  hum.gain.setTargetAtTime(tense ? 1 : 0, now, tense ? 3 : 0.8);
  // the ringing goes back down if the end moves further off, as when you pause or send help
  followed = mood === 'fight' ? (fights.find((b) => b.id === followed?.id) ?? fights[0]) : undefined;
  const end = followed && overAt(followed),
    left = end === undefined ? Infinity : Math.max(1e-6, end - G.t) / speed(),
    climb = Math.max(0, Math.min(1, 1 - (left - 1) / CLIMAX)) - close; // it gets there a second early, since it is heard a little late
  close = followed ? close + Math.max(-dt / 3, Math.min(dt / CLIMB, climb)) : 0;
  // the ringing falls quickly once a fight is over, but some of it stays in your ears for a while
  const loud = followed ? gain(RING, close) : 0;
  ringing = Math.max(towards(ringing, 0, 3), loud * AFTER);
  ring.gain.setTargetAtTime(Math.max(loud, ringing), now, 0.3);

  if (mood !== was) {
    const from = takeBack(now);
    // the first beat of a fight is there at once, whatever the clock was at
    next = was === 'near' && mood !== 'fight' ? resolve(Math.max(from, now + 0.05), step(), ticks) : 0;
    count = hurry = 0;
  }
  if (!mood) return;
  if (mood === 'near') hurry = towards(hurry, Math.max(0, Math.min(1, 1 - until / speed() / WARNING)), 0.3);
  if (next < now) next = now + 0.05;
  for (; next < now + AHEAD; next += step(), count++) {
    const beats = mood === 'siege' ? SIEGE : gain(BEATS, close);
    if (mood === 'near') clock(next, ticks, CLOCK[count % CLOCK.length]);
    else if (count % 2 === 0) strike(heart, next, beats);
    if (mood === 'fight') strike(piano, next, beats * ACCENT[count % ACCENT.length]);
  }
};

const lights = () => $('music').setAttribute('aria-pressed', String(on));
$('music').onclick = () => {
  on = !on;
  store('fleet-music', { on });
  lights();
  wake();
};
lights();
document.addEventListener('visibilitychange', () => band && wake());
for (const act of ['pointerup', 'keydown']) addEventListener(act, () => playing?.ctx.state !== 'running' && wake());
