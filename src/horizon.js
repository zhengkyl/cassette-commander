// ---------- the galactic horizon: a small ball that turns with the view. Its orange ring is the cluster's level, with a stalk
// pointing up; the blue ring is the level of the system you are in. The two ticks at the sides stay level with your screen
const drawHorizon = () => {
  const [x0, y0] = W > 760 ? [cx, H - 64] : [W - 62, H - 108],
    r = 29,
    at = (p) => [x0 + dot(p, R) * r, y0 - dot(p, U) * r];
  const path = (pts) => {
    g.beginPath();
    pts.forEach((p, i) => {
      const q = at(p);
      if (i) g.lineTo(q[0], q[1]);
      else g.moveTo(q[0], q[1]);
    });
    g.stroke();
  };
  // the near half of a ring is solid and the far half faint
  const level = ({ n, u, v }, col, w, a) => {
    const near = unit(sub(mul(n, dot(n, V)), V)),
      side = cross(n, near),
      half = (s) =>
        Array.from({ length: 25 }, (_, i) => add(mul(side, Math.cos((i / 24) * Math.PI)), near, s * Math.sin((i / 24) * Math.PI)));
    ink(col, a * 0.35, w);
    path(half(-1));
    ink(col, a, w);
    path(half(1));
    path([mul(n, 1), mul(n, 1.28)]);
    if (u)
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
  if (a) level({ n: s.n }, C.mesh, 1.6, a);
  level({ n: Z, u: X, v: Y }, C.axes, 1.6, 1);
  ink(C.names, 1, 1.6);
  g.beginPath();
  for (const k of [-1, 1]) {
    g.moveTo(x0 + k * (r + 5), y0);
    g.lineTo(x0 + k * (r + 14), y0);
  }
  g.stroke();
};
// drag the ball to roll the view, press it to change what the horizon follows
const ball = $('ball');
let rolling = null;
const showLevel = () => {
  put($('level'), cam.level);
  ball.title = 'Horizon ' + LEVELS[cam.level];
  ball.setAttribute('aria-label', 'Horizon: ' + cam.level + ', ' + LEVELS[cam.level]);
};
const nextLevel = () => {
  const l = Object.keys(LEVELS);
  setLevel(l[(l.indexOf(cam.level) + 1) % l.length]);
};
ball.addEventListener('pointerdown', (e) => {
  rolling = { x: e.clientX, far: 0 };
  ball.setPointerCapture(e.pointerId);
});
ball.addEventListener('pointermove', (e) => {
  if (!rolling || !e.buttons) return;
  const dx = e.clientX - rolling.x;
  rolling.x = e.clientX;
  rolling.far += Math.abs(dx);
  if (rolling.far > 4) roll(dx * 0.012);
});
ball.addEventListener('click', () => {
  if (!rolling || rolling.far <= 4) nextLevel();
  rolling = null;
});
