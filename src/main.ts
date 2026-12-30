// ---------- one loop. Nothing is redrawn while time is paused and nothing moves
import { passing } from './ui/clock.ts';
import './ui/colors.ts';
import { ended, hud } from './ui/hud.ts';
import { holding } from './ui/keys.ts';
import './ui/layers.ts';
import './ui/menus.ts';
import { play } from './ui/music.ts';
import './ui/pointer.ts';
import './ui/shortcuts.ts';
import { cam, type Camera, coast, detach, EDGE, fly, frame, gone, lookAt, settle, spotOf } from './view/camera.ts';
import { flying } from './view/flight.ts';
import { draw } from './view/scene.ts';
import { cv, dirty, drawn, redraw, size } from './view/stage.ts';
import { playAhead } from './war/ahead.ts';
import { step } from './war/time.ts';
import { G, newWar, pack, setWar, unpack } from './war/war.ts';

let prev = 0,
  beat = 0;
const tick = (now: number) => {
  requestAnimationFrame(tick);
  const dt = Math.min(0.1, (now - prev) / 1000 || 0);
  prev = now;
  if (step(passing(dt))) {
    if (cam.d < EDGE) redraw(); // the war does not show from out in the galaxy
    if (G.over) ended();
  }
  playAhead();
  if (gone(cam.at)) detach();
  if (!fly) lookAt(spotOf(cam.at));
  holding(dt);
  coast(dt);
  if (fly) flying(dt);
  if (dirty) {
    drawn();
    if (settle(dt)) redraw();
    draw();
  }
  if (now - beat > 160) {
    play((now - beat) / 1000);
    beat = now;
    hud();
  }
};

// when the page runs as a Claude artifact, the war carries over to a new version of it
interface Saved {
  G: unknown[];
  cam: Camera;
}

interface Hot {
  data?: Partial<Saved>; // empty on a first visit
  snapshot?: (take: () => Saved) => void;
  ready?: (start: (saved?: Partial<Saved>) => void) => void;
}
declare global {
  interface Window {
    claude?: { hot?: Hot };
  }
}

const start = (saved?: Partial<Saved>) => {
  if (Array.isArray(saved?.G)) {
    setWar(unpack(saved.G));
    if (saved.cam?.V) Object.assign(cam, saved.cam);
    ended();
  } else newWar();
  lookAt(spotOf(cam.at));
  size();
  frame();
  hud();
  cv.focus({ preventScroll: true });
  requestAnimationFrame(tick);
};

const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ G: pack(G), cam }));
if (hot?.ready) hot.ready(start);
else start(hot?.data);
