// ---------- flying: pull back, cross, and drop in. The ground covered at each moment is in proportion to how far out you are
import { len, mix, ramp, sub, unit, type Vec } from '../maths.ts';
import { still } from '../page.ts';
import {
  type Anchor,
  besideIt,
  cam,
  type Camera,
  eye,
  FAR,
  fly,
  frame,
  gone,
  home,
  lookAt,
  mapped,
  OUT,
  selected,
  setFlight,
  spotOf,
  stopPush,
  WHOLE,
} from './camera.ts';
import { redraw } from './stage.ts';
import { MIDDLE, sectorOf } from '../war/milkyway.ts';

let offMap: Camera | null = null, // the view before the map
  before: { id: string; view: Camera } | null = null; // and before you went up to this
export const goTo = (at: Anchor, d: number, quick?: boolean, facing?: Vec) => {
  const from: Anchor = { b: null, p: eye },
    far = len(sub(eye, spotOf(at))),
    l0 = Math.log(cam.d),
    l1 = Math.log(d);
  if (at.b !== selected()?.b) cam.centered = false;
  offMap = null;
  cam.at = at;
  stopPush();
  redraw();
  if (quick || still.matches) {
    setFlight(null);
    cam.d = d;
    lookAt(spotOf(at));
    frame(); // the horizon there first, since it takes the way you look along
    if (facing) cam.V = facing;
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
    turn: facing && [cam.V, facing],
  });
};

export const flying = (dt: number) => {
  if (!fly) return;
  fly.s = Math.min(1, fly.s + dt / fly.T);
  const s = ramp(0, 1, fly.s),
    i = Math.min(39, Math.floor(s * 40)),
    part = fly.covered[i] + (fly.covered[i + 1] - fly.covered[i]) * (s * 40 - i);
  cam.d = Math.exp(fly.l0 + (fly.l1 - fly.l0) * s + fly.rise * 4 * s * (1 - s));
  if (fly.turn) cam.V = unit(mix(...fly.turn, s));
  lookAt(mix(spotOf(fly.from), spotOf(cam.at), part));
  if (fly.s === 1) setFlight(null);
  redraw();
};

// the way you look now, but that far down
const tilted = (down: number) => {
  const [x, y] = unit([cam.V[0], cam.V[1], 0]);
  return unit([x, y, -down]);
};

// the view once it gets to where it is going
const bound = (): Camera => (fly ? { ...cam, d: Math.exp(fly.l1), V: fly.turn?.[1] ?? cam.V } : { ...cam });
const returnTo = (was: Camera) => {
  goTo(was.at, was.d, false, was.V);
  if (was.at.b === selected()?.b) cam.centered = was.centered;
};

// go to a place, and go along with it if it moves. Off the map, a place is seen from the side again
// and a gate from as near as it is drawn
const beside = (id: string) => (sectorOf(id) ? FAR : id[0] === 's' ? WHOLE : id[0] === 'j' ? besideIt() * 8 : besideIt());
export const upTo = (id: string) => bound().d < beside(id) * 1.3;
export const visit = (id: string) => {
  const view = upTo(id) ? before?.view : bound();
  goTo({ b: id, p: [0, 0, 0] }, beside(id), false, mapped() ? tilted(0.45) : undefined);
  before = view ? { id, view } : null;
};
// and back out to the view before that, if there was one
export const leave = (id: string) => {
  const was = before?.id === id && before.view;
  if (!was || gone(was.at) || was.d < bound().d) return false;
  returnTo(was);
  return true;
};

// the galaxy is flat, so it is shown from well above
export const flyOut = () => goTo({ b: null, p: MIDDLE }, OUT, false, tilted(1.15));
// straight down on it, with the cluster you play in at the bottom, or back to where you were
export const flyMap = () => {
  const was = offMap;
  if (!mapped() && !(fly && was)) {
    const here = { ...cam };
    goTo({ b: null, p: MIDDLE }, OUT, false, unit([0, 0.1, -1]));
    offMap = here;
  } else if (was && !gone(was.at)) returnTo(was);
  else flyOut();
};

// from a planet or a fleet to its system, from a system to the cluster, and from the cluster to the galaxy
export const back = () => {
  const { g, s } = home();
  if (s && cam.d < WHOLE * 0.9) visit(s.id);
  else if (g && cam.d < FAR * 0.9) visit(g.id);
  else flyOut();
};
