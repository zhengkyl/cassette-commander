// ---------- the music. Calm is an orchestra with long rests. As a fight nears it fades, and a clock ticks. The fight is a heartbeat and a
// low piano, and ears that ring louder and louder until it is decided. music/score.py makes the sounds
import { $, store, stored } from '../page.ts';
import calm from '../music/calm.mp3';
import hall from '../music/hall.mp3';
import heart from '../music/heart.mp3';
import hum from '../music/hum.mp3';
import piano from '../music/piano.mp3';
import ring from '../music/ring.mp3';
import tick from '../music/tick.mp3';
import tock from '../music/tock.mp3';
import { pace } from './clock.ts';
import { danger } from '../war/danger.ts';

const LEAD = 1, // seconds of a loop that are repeated on both ends of its file, since an MP3 starts and ends a little off
  LOOPS = { calm: 208, hum: 32, ring: 32 }, // seconds
  REST = 49, // the bar of the calm piece where the last rest is. It starts and comes back there, and grows into the softest phrase
  BAR = 4, // seconds
  WARNING = 20, // how many seconds before a fight the clock starts
  LONGEST = 150, // but no more hours than this, or it would tick all the time from far out
  CLIMB = 7, // the ringing takes at least this many seconds to get to the top, so a fight that is over in a moment is no shriek
  STEP = 60 / 66 / 2; // seconds. The clock ticks on every step, and the heart beats on every other one, 66 times a minute

// The tunes, in half steps from D. The clock plays a note on every step, and the piano one with each heartbeat
const CLOCK = [0, -5, 3, -5], // D A F A
  PIANO = [0, -2, -4, -5]; // D C Bb A

// how loud things are, in decibels, by how near a fight is or how close it is to being decided
type Curve = [x: number, value: number][];
const TICKS: Curve = [
    [0, -9],
    [1, -4],
  ],
  HEART: Curve = [
    [0, -9],
    [1, -5],
  ],
  LOW: Curve = [
    [0, -13],
    [1, -9],
  ],
  RING: Curve = [
    [0, -90],
    [0.02, -40],
    [0.33, -27],
    [0.67, -15],
    [0.88, -6],
    [1, 0],
  ],
  AFTER = 0.28, // how much of the ringing stays once a fight is over
  CALM: Curve = [
    [0, 1],
    [0.5, 0.3],
    [0.9, 0],
  ]; // and this one is not in decibels, but by how much of the calm is gone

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
  count = 0;
const strike = (buffer: AudioBuffer, up: number, loud: number) => {
  const { ctx, beat } = playing!,
    note = new AudioBufferSourceNode(ctx, { buffer, detune: up * 100 });
  note.connect(new GainNode(ctx, { gain: loud })).connect(beat);
  note.start(next);
};
const beat = (now: number, near: number, fight: boolean, end: number) => {
  const { heart, piano, tick, tock } = playing!;
  if (next < now) next = now + 0.05;
  for (; next < now + AHEAD; next += STEP) {
    const odd = count % 2;
    if (!fight)
      strike(odd ? tock : tick, CLOCK[count % CLOCK.length] + (odd ? 5 : 0), gain(TICKS, near)); // the tock is an A
    else if (!odd) {
      strike(heart, 0, gain(HEART, end));
      strike(piano, PIANO[(count / 2) % PIANO.length], gain(LOW, end));
    }
    count++;
  }
};

let close = 0, // how close the fight is to being decided, as far as the ringing has climbed
  ringing = 0, // how loud your ears still ring
  was = false; // whether there was a beat
export const play = (dt: number) => {
  if (!playing || playing.ctx.state !== 'running') return;
  const { ctx, hum, ring, beat: hits } = playing,
    now = ctx.currentTime,
    { near, fight, end } = danger(Math.min(LONGEST, (WARNING * pace()) / 3600)),
    tense = fight || near > 0,
    towards = (from: number, to: number, seconds: number) => from + (to - from) * (1 - Math.exp(-dt / seconds));
  gone = towards(gone, fight ? 1 : near, fight ? 0.8 : near > gone ? 3 : 5);
  orchestra(at(CALM, gone));
  hum.gain.setTargetAtTime(tense ? 1 : 0, now, tense ? 3 : 0.8);
  // the ringing falls quickly once a fight is decided, but some of it stays in your ears for a while
  close = fight ? Math.min(end, close + dt / CLIMB) : 0;
  const loud = fight ? gain(RING, close) : 0;
  ringing = Math.max(towards(ringing, 0, 3), loud * AFTER);
  ring.gain.setTargetAtTime(Math.max(loud, ringing), now, 0.3);
  if (tense !== was) {
    hits.gain.setTargetAtTime(tense ? 1 : 0, now, 0.03);
    if (tense) [next, count] = [0, 0];
    was = tense;
  }
  if (tense) beat(now, near, fight, close);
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
