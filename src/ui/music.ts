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
  FALL = 14,
  REST = 49, // the bar of the calm piece where the last rest is. It starts and comes back there, and grows into the softest phrase
  BAR = 4; // seconds

// how things are at some levels of danger, and in between
type Curve = [danger: number, value: number][];
const CALM: Curve = [
    [0, 1],
    [0.3, 0.6],
    [0.45, 0.15],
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
    [0.6, 0.85],
    [1, 1],
  ],
  NERVES: Curve = [
    [0.5, 0],
    [0.7, 0.4],
    [1, 0.8],
  ],
  PACE: Curve = [
    [0.3, 1.3],
    [0.6, 2.2],
    [1, 3.8],
  ]; // steps of the pulse in a second

// The pulse goes in groups of eight steps. How loud each step is comes from one of these, never the same twice in a row
const RHYTHMS = [
    [1, 0, 0.5, 0.7, 0, 0.5, 0.8, 0],
    [1, 0.4, 0, 0.8, 0.4, 0, 0.7, 0.4],
    [1, 0, 0, 0.6, 0.8, 0, 0.5, 0],
    [0.9, 0.5, 0.6, 0, 0.8, 0, 0, 0.5],
    [1, 0, 0.6, 0, 0.7, 0.4, 0.5, 0.6],
  ],
  // its note wanders every two groups, in half steps from D
  WANDER = [0, 0, -4, -2, 0, 1, -2, -5],
  // and what the nervous strings play over a group, in half steps from A
  FIGURES = [
    [0, null, 1, 0, null, -2, 0, null],
    [0, 0, 1, null, 3, 1, 0, null],
    [null, 0, null, 0, 1, null, -2, null],
    [5, null, 3, 1, 0, null, 1, 0],
    [null, null, 0, 1, 3, null, null, 1],
  ];
const other = <T>(list: T[], was?: T) => {
  const l = list.filter((x) => x !== was);
  return l[Math.floor(Math.random() * l.length)];
};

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
  piece: AudioBuffer;
  muffle: BiquadFilterNode;
  hush: GainNode;
  low: AudioBuffer;
  high: AudioBuffer;
}
let on = stored('fleet-music').on !== false,
  band: Promise<Band> | undefined; // there is none until the first click or key, since a browser allows no sound before
export let playing: Band | undefined;

const loop = (ctx: AudioContext, buffer: AudioBuffer, length: number, from: number) => {
  const sound = new AudioBufferSourceNode(ctx, { buffer, loop: true, loopStart: LEAD / 2, loopEnd: LEAD / 2 + length });
  sound.start(0, LEAD + from);
  return sound;
};
const tune = async (): Promise<Band> => {
  const ctx = new AudioContext({ sampleRate: 32000 }), // plenty for an orchestra, and a third less memory
    load = async (url: string) => ctx.decodeAudioData(await (await fetch(url)).arrayBuffer()),
    [a, b, c, d] = await Promise.all([calm, hush, low, high].map(load)),
    out = new GainNode(ctx, { gain: 0 }),
    muffle = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 15000, Q: 0.3 }),
    band = { ctx, out, muffle, calm: new GainNode(ctx, { gain: 0 }), piece: a, hush: new GainNode(ctx, { gain: 0 }), low: c, high: d };
  loop(ctx, b, LOOPS.hush, 0).connect(band.hush);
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

let tension = 0,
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

// the steps of the pulse are planned a little ahead, since the page is not on time enough for a beat
const AHEAD = 0.4;
let next = 0, // when the next step is
  count = 0,
  rhythm = RHYTHMS[0],
  figure = FIGURES[0];
const strike = (buffer: AudioBuffer, up: number, loud: number, time: number) => {
  const { ctx, out } = playing!,
    gain = new GainNode(ctx, { gain: loud * (0.85 + Math.random() * 0.3) }),
    note = new AudioBufferSourceNode(ctx, { buffer, detune: up * 100 });
  note.connect(gain).connect(out);
  note.start(time);
};
const pulse = (now: number) => {
  const { low, high } = playing!,
    loud = at(PULSE, tension),
    nerves = at(NERVES, tension);
  // out of a calm the world falls silent for a moment before the pulse starts
  if (!loud) {
    next = now + 1.2;
    count = 0;
  }
  for (next = Math.max(next, now); loud && next < now + AHEAD; next += 1 / at(PACE, tension)) {
    const step = count % 8,
      group = Math.floor(count++ / 8);
    if (!step) {
      rhythm = other(RHYTHMS, rhythm);
      figure = other(FIGURES, figure);
    }
    const up = WANDER[Math.floor(group / 2) % WANDER.length],
      string = figure[step];
    if (rhythm[step]) strike(low, up, loud * rhythm[step], next);
    // the strings come and go, and stay only at the worst
    if (nerves && string !== null && (group % 2 || tension > 0.85)) strike(high, string, nerves, next + 0.5 / at(PACE, tension));
  }
};

export const play = (dt: number) => {
  if (!playing || playing.ctx.state !== 'running') return;
  const now = playing.ctx.currentTime,
    to = danger();
  tension += (to - tension) * (1 - Math.exp(-dt / (to > tension ? RISE : FALL)));
  if (tension < 0.01) tension = to;
  orchestra(at(CALM, tension));
  playing.muffle.frequency.setTargetAtTime(10 ** at(MUFFLED, tension), now, 0.1);
  playing.hush.gain.setTargetAtTime(at(HUSH, tension), now, 0.1);
  pulse(now);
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
