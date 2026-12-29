// ---------- the music: one piece in layers that all play at once. Danger fades them in and out. music/score.py makes them
import { $, store, stored } from '../page.ts';
import brass from '../music/brass.mp3';
import calm from '../music/calm.mp3';
import drums from '../music/drums.mp3';
import hit from '../music/hit.mp3';
import mix from '../music/mix.json' with { type: 'json' };
import pulse from '../music/pulse.mp3';
import theme from '../music/theme.mp3';
import { BATTLE, danger } from '../war/danger.ts';

type Layer = keyof typeof mix;
const FILES: Record<Layer, string> = { calm, theme, pulse, drums, brass },
  LAYERS = Object.keys(FILES) as Layer[],
  LEAD = 1, // seconds of the loop that are repeated on both ends of a file, since an MP3 starts and ends a little off
  LOOP = 120,
  RISE = 0.8, // tension comes at once and takes its time to go, in seconds
  FALL = 9;

interface Band {
  ctx: AudioContext;
  out: AudioNode;
  hit: AudioBuffer;
  gains: Record<Layer, GainNode>;
}
let on = stored('fleet-music').on !== false,
  band: Promise<Band> | undefined; // there is none until the first click or key, since a browser allows no sound before
export let playing: Band | undefined;

const tune = async (): Promise<Band> => {
  const ctx = new AudioContext({ sampleRate: 32000 }), // plenty for an orchestra, and a third less memory
    load = async (url: string) => ctx.decodeAudioData(await (await fetch(url)).arrayBuffer()),
    [bang, ...sounds] = await Promise.all([hit, ...LAYERS.map((k) => FILES[k])].map(load)),
    out = new GainNode(ctx, { gain: 0 }),
    from = ctx.currentTime + 0.1,
    gains = LAYERS.map((k, i) => {
      const gain = new GainNode(ctx, { gain: 0 }),
        layer = new AudioBufferSourceNode(ctx, { buffer: sounds[i], loop: true, loopStart: LEAD / 2, loopEnd: LEAD / 2 + LOOP });
      layer.connect(gain).connect(out);
      layer.start(from, LEAD);
      return [k, gain];
    });
  out.connect(new DynamicsCompressorNode(ctx, { threshold: -8, ratio: 8 })).connect(ctx.destination);
  out.gain.setTargetAtTime(0.8, from, 1);
  return { ctx, out, hit: bang, gains: Object.fromEntries(gains) };
};

// it stops while the page is hidden, like the war does
const wake = async () => {
  if (on && !document.hidden) band ??= tune();
  playing = await band;
  if (on && !document.hidden) playing?.ctx.resume();
  else playing?.ctx.suspend();
};

const loudness = (points: number[][], x: number) => {
  const i = points.findIndex((p) => p[0] >= x);
  if (i < 1) return points.at(i)![1];
  const [[a, from], [b, to]] = [points[i - 1], points[i]];
  return from + ((to - from) * (x - a)) / (b - a);
};
let tension = 0;
export const play = (dt: number) => {
  if (!playing || playing.ctx.state !== 'running') return;
  const { ctx, out, hit, gains } = playing,
    to = danger();
  // a battle can start out of nowhere, and the hit covers the change
  if (to >= BATTLE && tension < BATTLE * 0.7) {
    const bang = new AudioBufferSourceNode(ctx, { buffer: hit });
    bang.connect(out);
    bang.start();
  }
  tension += (to - tension) * (1 - Math.exp(-dt / (to > tension ? RISE : FALL)));
  for (const k of LAYERS) gains[k].gain.setTargetAtTime(loudness(mix[k], tension), ctx.currentTime, 0.1);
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
