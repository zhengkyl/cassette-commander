// ---------- the galactic horizon: a small ball that turns with the view. Its orange ring is the cluster's level, with a stalk
// pointing up; the blue ring is the level of the system you are in. The two ticks at the sides stay level with your screen
import { add, cross, dot, mul, ramp, sub, TAU, unit, type Vec, X, Y, Z } from '../maths.ts';
import { C } from '../settings.ts';
import { cam, home, R, U, V } from './camera.ts';
import { ink } from './draw.ts';
import { cx, g, H, W } from './stage.ts';

export const drawHorizon = () => {
  const [x0, y0] = W > 760 ? [cx, H - 64] : [W - 62, H - 108],
    r = 29,
    at = (p: Vec) => [x0 + dot(p, R) * r, y0 - dot(p, U) * r];
  const path = (pts: Vec[]) => {
    g.beginPath();
    pts.forEach((p, i) => {
      const q = at(p);
      if (i) g.lineTo(q[0], q[1]);
      else g.moveTo(q[0], q[1]);
    });
    g.stroke();
  };
  // the near half of a ring is solid and the far half faint
  const level = ({ n, u, v }: { n: Vec; u?: Vec; v?: Vec }, col: string, w: number, a: number) => {
    const near = unit(sub(mul(n, dot(n, V)), V)),
      side = cross(n, near),
      half = (s: number) =>
        Array.from({ length: 25 }, (_, i) => add(mul(side, Math.cos((i / 24) * Math.PI)), near, s * Math.sin((i / 24) * Math.PI)));
    ink(col, a * 0.35, w);
    path(half(-1));
    ink(col, a, w);
    path(half(1));
    path([mul(n, 1), mul(n, 1.28)]);
    if (u && v)
      for (const d of [u, v, mul(u, -1), mul(v, -1)]) {
        ink(col, dot(d, V) < 0 ? a : a * 0.35, w);
        path([mul(d, 0.82), d]);
      }
  };
  g.fillStyle = C.bg;
  g.globalAlpha = 1;
  g.beginPath();
  g.arc(x0, y0, r, 0, TAU);
  g.fill();
  ink(C.axes, 0.6, 1.2);
  g.stroke();
  const { s } = home(),
    a = s ? ramp(9, 6, cam.d) : 0;
  if (s && a) level({ n: s.n }, C.mesh, 1.6, a);
  level({ n: Z, u: X, v: Y }, C.axes, 1.6, 1);
  ink(C.names, 1, 1.6);
  g.beginPath();
  for (const k of [-1, 1]) {
    g.moveTo(x0 + k * (r + 5), y0);
    g.lineTo(x0 + k * (r + 14), y0);
  }
  g.stroke();
};
