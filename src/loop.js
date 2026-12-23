// ---------- one loop. Nothing is redrawn while time is paused and nothing moves
let prev = 0,
  beat = 0;
const tick = (now) => {
  requestAnimationFrame(tick);
  const dt = Math.min(0.1, (now - prev) / 1000 || 0);
  prev = now;
  for (let h = (SPEED[pace()][1] / 3600) * dt; h > 0; h -= 0.5) {
    step(Math.min(h, 0.5));
    dirty = true;
  }
  if (cam.at.ships && !crew(cam.at).length) detach();
  if (!fly) eye = spotOf(cam.at);
  if (Math.abs(pushed) > 0.002) {
    const p = still.matches ? pushed : pushed * Math.min(1, dt * 11);
    pushed -= p;
    zoom(Math.exp(p), ...wheelAt);
  } else pushed = 0;
  if (fly) flying(dt);
  if (dirty) {
    dirty = false;
    if (frame(leveling && !still.matches ? Math.min(1, dt * 7) : 1) > 0.001) dirty = true;
    else leveling = false;
    draw();
  }
  if (now - beat > 160) {
    beat = now;
    hud();
  }
};
const begin = () => {
  G = fresh();
  $('end').hidden = true;
  speed(G.sp);
  dirty = true;
  // two enemy fleets are already under way when a war begins
  const t = G.t;
  for (const [f, b, ago] of [
    [2, 'p4-1', 60],
    [4, 'p7-0', 40],
  ]) {
    G.t = t - ago;
    send(
      G.ships.filter((s) => s.fleet === f),
      { b },
    );
  }
  G.t = t;
};
const start = (saved) => {
  if (saved?.G?.v === 3) {
    G = saved.G;
    if (saved.cam?.V) Object.assign(cam, saved.cam);
    ended();
  } else begin();
  eye = spotOf(cam.at);
  size();
  frame();
  speed(G.sp);
  hud();
  cv.focus({ preventScroll: true });
  requestAnimationFrame(tick);
};
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ G, cam }));
hot?.ready ? hot.ready(start) : start(hot?.data);
