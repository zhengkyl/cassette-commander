// ---------- the music. Calm is an orchestra with long rests. As a fight between fleets nears it fades, and a clock ticks. The fight is a
// heartbeat and a low piano, and near its end your ears ring louder and louder. A siege is only the calm, further away, and a heartbeat.
// music/score.py makes the sounds
import { $, store, stored } from '../page.ts';
import calm from '../music/calm.mp3';
import hall from '../music/hall.mp3';
import heart from '../music/heart.mp3';
import hum from '../music/hum.mp3';
import piano from '../music/piano.mp3';
import ring from '../music/ring.mp3';
import tick from '../music/tick.mp3';
import tock from '../music/tock.mp3';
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
  STEP = 60 / 66 / 2; // seconds. The clock and the piano play on every step, and the heart beats on every other one, 66 times a minute

// The tunes, in half steps from D. Each goes through short sections of 2 to 4 notes, and then starts over
const CLOCK = [
    [0, -5, 3, -5],
    [-2, -7, 2, -7],
    [-4, 0, 3, 0],
    [-5, -1, 2, -1],
    [7, 5, 3],
    [5, 3, 2],
    [3, 0],
    [-4, 0, -2, 2],
    [7, 2, -1, 2],
  ].flat(),
  PIANO = [
    [0, -5, 0, 3],
    [-2, -7, -2, 2],
    [-4, 0, -4, -7],
    [-5, -5, -1, 2],
    [7, 5, 3],
    [5, 3, 2],
    [3, 0],
    [-4, -4, -2, -2],
    [-5, -1, 2, -1],
  ].flat(),
  ACCENT = [1.2, 0.72, 0.94, 0.72]; // how loud the piano is next to the heart, step by step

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
    [piece, room, low, ears, ...hits] = await Promise.all([calm, hall, hum, ring, heart, piano, tick, tock].map((url) => load(ctx, url))),
    silent = () => new GainNode(ctx, { gain: 0 }),
    band = {
      ctx,
      piece,
      calm: silent(),
      hum: silent(),
      ring: silent(),
      beat: silent(),
      heart: hits[0],
      piano: hits[1],
      tick: hits[2],
      tock: hits[3],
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

// the steps of the beat are planned a little ahead, since the page is not on time enough for one
const AHEAD = 0.6;
let next = 0, // when the next step is
  count = 0; // and which one, since this kind of beat began
const strike = (buffer: AudioBuffer, loud: number, up = 0, length = Infinity) => {
  const { ctx, beat } = playing!,
    note = new AudioBufferSourceNode(ctx, { buffer, detune: up * 100 }),
    gain = new GainNode(ctx, { gain: loud });
  note.connect(gain).connect(beat);
  note.start(next);
  if (length < Infinity) gain.gain.setTargetAtTime(0, next + length, 0.12);
};
type Beat = 'near' | 'fight' | 'siege' | '';
const beat = (now: number, kind: Beat, near: number, close: number) => {
  const { heart, piano, tick, tock } = playing!;
  if (next < now) next = now + 0.05;
  for (; next < now + AHEAD; next += STEP) {
    const odd = count % 2,
      loud = kind === 'siege' ? SIEGE : gain(BEATS, close);
    if (kind === 'near') strike(odd ? tock : tick, gain(TICKS, near), CLOCK.at(count % CLOCK.length));
    else if (!odd) strike(heart, loud);
    // a note ends as the next one starts, or low ones would blur together
    if (kind === 'fight') strike(piano, loud * ACCENT.at(count % 4)!, PIANO.at(count % PIANO.length), STEP);
    count++;
  }
};

let followed: World | undefined, // the fight that the ringing goes by
  close = 0, // how near its end is, as far as the ringing has climbed
  ringing = 0, // how loud your ears still ring
  was: Beat = '';
export const play = (dt: number) => {
  if (!playing || playing.ctx.state !== 'running') return;
  const { ctx, hum, ring, beat: hits } = playing,
    now = ctx.currentTime,
    { near, fights, siege } = danger((WARNING * pace()) / 3600),
    // out in the cluster everything is over in a moment, so it stays calm there
    kind = level > 2 ? '' : fights.length ? 'fight' : near ? 'near' : siege ? 'siege' : '',
    tense = kind === 'fight' || kind === 'near',
    towards = (from: number, to: number, seconds: number) => from + (to - from) * (1 - Math.exp(-dt / seconds)),
    away = { fight: 1, near, siege: AWAY, '': 0 }[kind];
  gone = towards(gone, away, kind === 'fight' ? 0.8 : away > gone ? 3 : 5);
  orchestra(at(CALM, gone));
  hum.gain.setTargetAtTime(tense ? 1 : 0, now, tense ? 3 : 0.8);
  // the ringing goes back down if the end moves further off, as when you pause or send help
  followed = kind === 'fight' ? (fights.find((b) => b.id === followed?.id) ?? fights[0]) : undefined;
  const end = followed && overAt(followed),
    left = end === undefined ? Infinity : Math.max(1e-6, end - G.t) / speed(),
    climb = Math.max(0, Math.min(1, 1 - (left - 1) / CLIMAX)) - close; // it gets there a second early, since it is heard a little late
  close = followed ? close + Math.max(-dt / 3, Math.min(dt / CLIMB, climb)) : 0;
  // the ringing falls quickly once a fight is over, but some of it stays in your ears for a while
  const loud = followed ? gain(RING, close) : 0;
  ringing = Math.max(towards(ringing, 0, 3), loud * AFTER);
  ring.gain.setTargetAtTime(Math.max(loud, ringing), now, 0.3);
  if (kind !== was) {
    hits.gain.setTargetAtTime(kind ? 1 : 0, now, kind === 'siege' ? 1.5 : 0.03);
    // every tune starts at its first note, but the heart does not skip a beat
    count = was && count % 2 ? -1 : 0;
    if (!was) next = 0;
    was = kind;
  }
  if (kind) beat(now, kind, near, close);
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
