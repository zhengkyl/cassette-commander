// ---------- one loop. Nothing is redrawn while time is paused and nothing moves
import { showActions } from './ui/actions.ts';
import { pace, speed, SPEED } from './ui/clock.ts';
import './ui/colors.ts';
import { ended, hud } from './ui/hud.ts';
import './ui/keys.ts';
import './ui/layers.ts';
import './ui/menus.ts';
import './ui/pointer.ts';
import { showShapes } from './ui/shapes.ts';
import { cam, type Camera, EDGE, coast, detach, fly, frame, gone, lookAt, settle, spotOf } from './view/camera.ts';
import { flying } from './view/flight.ts';
import { draw } from './view/scene.ts';
import { cv, dirty, drawn, redraw, size } from './view/stage.ts';
import { fresh, G, newWar, setWar, type War } from './war/fleets.ts';
import { step } from './war/time.ts';

// how long a change that only time made can wait to be drawn, in milliseconds. From far out nothing moves far in that long
const wait = () => (cam.d > EDGE ? 200 : cam.at.fix ? 0 : 30);

let moved = false,
  shown = 0,
  prev = 0,
  beat = 0;
const tick = (now: number) => {
  requestAnimationFrame(tick);
  const dt = Math.min(0.1, (now - prev) / 1000 || 0);
  prev = now;
  const over = G.over;
  for (let h = (SPEED[pace()][1] / 3600) * dt; h > 0 && G.over === over; h -= 0.5) {
    step(Math.min(h, 0.5));
    moved = true;
  }
  if (moved && now - shown >= wait()) redraw();
  if (G.over !== over) {
    speed(0);
    ended();
  }
  if (gone(cam.at)) detach();
  if (!fly) lookAt(spotOf(cam.at));
  coast(dt);
  if (fly) flying(dt);
  if (dirty) {
    shown = now;
    moved = false;
    drawn();
    if (settle(dt)) redraw();
    draw();
    showActions();
  }
  if (now - beat > 160) {
    beat = now;
    hud();
    showShapes();
  }
};

// when the page runs as a Claude artifact, the war carries over to a new version of it
interface Saved {
  G: War;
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
  if (saved?.G?.v === 7) {
    setWar({ ...fresh(), ...saved.G });
    if (saved.cam?.V) Object.assign(cam, saved.cam);
    ended();
  } else newWar();
  lookAt(spotOf(cam.at));
  size();
  frame();
  speed(G.sp);
  hud();
  cv.focus({ preventScroll: true });
  requestAnimationFrame(tick);
};

const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ G, cam }));
if (hot?.ready) hot.ready(start);
else start(hot?.data);
