// ---------- flying: pull back, cross, and drop in. The ground covered at each moment is in proportion to how far out you are
import { clamp, len, mix, ramp, sub } from '../maths.ts';
import { still } from '../page.ts';
import { type Anchor, cam, eye, FAR, fly, home, lookAt, loose, onBody, onShips, setFlight, spotOf, stopPush } from './camera.ts';
import { redraw } from './stage.ts';
import { centre, G, posOf, type Ship } from '../war/fleets.ts';
import { BODY, isStar } from '../war/galaxy.ts';

export const goTo = (at: Anchor, d: number, quick?: boolean) => {
  const from = loose(eye),
    far = len(sub(eye, spotOf(at))),
    l0 = Math.log(cam.d),
    l1 = Math.log(d);
  cam.at = at;
  stopPush();
  redraw();
  if (quick || still.matches) {
    cam.d = d;
    setFlight(null);
    return;
  }
  const rise = Math.max(0, Math.log(far * 0.9 + 1e-9) - Math.max(l0, l1)),
    covered = [0];
  for (let i = 0; i < 40; i++) {
    const s = (i + 0.5) / 40;
    covered.push(covered[i] + Math.exp(l0 + (l1 - l0) * s + rise * 4 * s * (1 - s)));
  }
  setFlight({
    s: 0,
    T: 0.7 + Math.min(1.1, (rise * 2 + Math.abs(l1 - l0)) * 0.13),
    from,
    l0,
    l1,
    rise,
    covered: covered.map((x) => x / covered[40]),
  });
};

export const flying = (dt: number) => {
  if (!fly) return;
  fly.s = Math.min(1, fly.s + dt / fly.T);
  const s = ramp(0, 1, fly.s),
    i = Math.min(39, Math.floor(s * 40)),
    part = fly.covered[i] + (fly.covered[i + 1] - fly.covered[i]) * (s * 40 - i);
  cam.d = Math.exp(fly.l0 + (fly.l1 - fly.l0) * s + fly.rise * 4 * s * (1 - s));
  lookAt(mix(spotOf(fly.from), spotOf(cam.at), part));
  if (fly.s === 1) setFlight(null);
  redraw();
};

// go to a place, or go there and follow it. Stars stand still, so there is nothing to follow
const beside = (id: string) => (isStar(BODY[id]) ? 4.3 : 0.2);
export const visit = (id: string) => goTo({ b: id, p: [0, 0, 0] }, beside(id));
export const flyBody = (id: string) => (isStar(BODY[id]) ? visit(id) : goTo(onBody(id), beside(id)));
export const flyShips = (list: Ship[]) => {
  const c = centre(list, G.t),
    wide = Math.max(...list.map((s) => len(sub(posOf(s, G.t), c))));
  goTo(onShips(list.map((s) => s.id)), clamp(wide * 9, 0.05, FAR));
};

export const flyOut = () => goTo({ b: null, p: [0, 0, 0] }, FAR);

// from a planet or a fleet to its system, and from a system to the cluster
export const back = () => {
  const h = home();
  if (h.s && cam.d < 2) visit(h.s.id);
  else flyOut();
};
