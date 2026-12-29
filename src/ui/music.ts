// ---------- the music. Calm is an orchestra with long rests. As danger rises the world goes silent: the orchestra is muffled until it is
// gone, and what is left is a thin high note and a soft pulse close by, that gets quicker. music/score.py makes the sounds
import { $, store, stored } from '../page.ts';
import calm from '../music/calm.mp3';
import high from '../music/high.mp3';
import hush from '../music/hush.mp3';
import low from '../music/low.mp3';
import { danger } from '../war/danger.ts';

const LEAD = 1, // seconds of a loop that are repeated on both ends of its file, since an MP3 starts and ends a little off
  LOOPS = { calm: 208, hush: 64 }, // seconds
  RISE = 0.8, // tension comes at once and takes its time to go, in seconds
  FALL = 9;

// how things are at some levels of danger, and in between
type Curve = [danger: number, value: number][];
const CALM: Curve = [
    [0, 1],
    [0.3, 0.6],
    [0.55, 0],
  ],
  MUFFLED: Curve = [
    [0, 4.2],
    [0.3, 2.9],
    [0.55, 2.2],
  ], // above which pitch the orchestra is cut off, as a power of ten
  HUSH: Curve = [
    [0.15, 0],
    [0.6, 1],
  ],
  PULSE: Curve = [
    [0.12, 0],
    [0.3, 0.45],
    [0.6, 0.8],
    [1, 1],
  ],
  NERVES: Curve = [
    [0.7, 0],
    [1, 0.7],
  ],
  PACE: Curve = [
    [0.3, 1.5],
    [0.6, 3],
    [1, 6],
  ]; // steps of the pulse in a second
// the pulse goes round these: how far up each step is, in half steps, and how loud
const STEPS = [
  [0, 1],
  [0, 0.5],
  [0, 0.6],
  [0, 0.85],
  [0, 0.5],
  [0, 0.6],
  [1, 0.9],
  [0, 0.55],
];

const at = (points: Curve, x: number) => {
  const i = points.findIndex((p) => p[0] >= x);
  if (i < 1) return points.at(i)![1];
  const [[a, from], [b, to]] = [points[i - 1], points[i]];
  return from + ((to - from) * (x - a)) / (b - a);
};

interface Band {
  ctx: AudioContext;
  out: GainNode;
  calm: GainNode;
  muffle: BiquadFilterNode;
  hush: GainNode;
  low: AudioBuffer;
  high: AudioBuffer;
}
let on = stored('fleet-music').on !== false,
  band: Promise<Band> | undefined; // there is none until the first click or key, since a browser allows no sound before
export let playing: Band | undefined;

const tune = async (): Promise<Band> => {
  const ctx = new AudioContext({ sampleRate: 32000 }), // plenty for an orchestra, and a third less memory
    load = async (url: string) => ctx.decodeAudioData(await (await fetch(url)).arrayBuffer()),
    [a, b, c, d] = await Promise.all([calm, hush, low, high].map(load)),
    out = new GainNode(ctx, { gain: 0 }),
    muffle = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 15000, Q: 0.3 }),
    loop = (buffer: AudioBuffer, length: number) => {
      const gain = new GainNode(ctx, { gain: 0 }),
        sound = new AudioBufferSourceNode(ctx, { buffer, loop: true, loopStart: LEAD / 2, loopEnd: LEAD / 2 + length });
      sound.connect(gain);
      sound.start(0, LEAD);
      return gain;
    },
    band = { ctx, out, muffle, calm: loop(a, LOOPS.calm), hush: loop(b, LOOPS.hush), low: c, high: d };
  band.calm.connect(muffle).connect(out);
  band.hush.connect(out);
  out.connect(ctx.destination);
  out.gain.setTargetAtTime(0.8, ctx.currentTime, 1);
  return band;
};

// it stops while the page is hidden, like the war does
const wake = async () => {
  if (on && !document.hidden) band ??= tune();
  playing = await band;
  if (on && !document.hidden) playing?.ctx.resume();
  else playing?.ctx.suspend();
};

// the steps of the pulse are planned a little ahead, since the page is not on time enough for a beat
const AHEAD = 0.4;
let tension = 0,
  next = 0, // when the next step is
  count = 0;
const strike = (buffer: AudioBuffer, up: number, loud: number, time: number) => {
  const { ctx, out } = playing!,
    gain = new GainNode(ctx, { gain: loud }),
    note = new AudioBufferSourceNode(ctx, { buffer, detune: up * 100 });
  note.connect(gain).connect(out);
  note.start(time);
};
export const play = (dt: number) => {
  if (!playing || playing.ctx.state !== 'running') return;
  const { ctx, calm, muffle, hush, low, high } = playing,
    now = ctx.currentTime,
    to = danger();
  tension += (to - tension) * (1 - Math.exp(-dt / (to > tension ? RISE : FALL)));
  calm.gain.setTargetAtTime(at(CALM, tension), now, 0.1);
  muffle.frequency.setTargetAtTime(10 ** at(MUFFLED, tension), now, 0.1);
  hush.gain.setTargetAtTime(at(HUSH, tension), now, 0.1);
  const loud = at(PULSE, tension),
    nerves = at(NERVES, tension);
  // out of a calm the world falls silent for a moment before the pulse starts
  if (!loud) next = now + 1.2;
  for (next = Math.max(next, now); loud && next < now + AHEAD; next += 1 / at(PACE, tension)) {
    const [up, accent] = STEPS[count++ % STEPS.length];
    strike(low, up, loud * accent, next);
    if (nerves) strike(high, up, nerves * accent, next + 0.5 / at(PACE, tension));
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
