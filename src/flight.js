// ---------- flying: pull back, cross, and drop in. The ground covered at each moment is in proportion to how far out you are
const goTo = (at, d, quick) => {
  const from = loose(eye),
    far = len(sub(eye, spotOf(at))),
    l0 = Math.log(cam.d),
    l1 = Math.log(d);
  cam.at = at;
  pushed = 0;
  dirty = true;
  if (quick || still.matches) {
    cam.d = d;
    fly = null;
    return;
  }
  const rise = Math.max(0, Math.log(far * 0.9 + 1e-9) - Math.max(l0, l1)),
    covered = [0];
  for (let i = 0; i < 40; i++) {
    const s = (i + 0.5) / 40;
    covered.push(covered[i] + Math.exp(l0 + (l1 - l0) * s + rise * 4 * s * (1 - s)));
  }
  fly = {
    s: 0,
    T: 0.7 + Math.min(1.1, (rise * 2 + Math.abs(l1 - l0)) * 0.13),
    from,
    l0,
    l1,
    rise,
    covered: covered.map((x) => x / covered[40]),
  };
};
const flying = (dt) => {
  fly.s = Math.min(1, fly.s + dt / fly.T);
  const s = ramp(0, 1, fly.s),
    i = Math.min(39, Math.floor(s * 40)),
    part = fly.covered[i] + (fly.covered[i + 1] - fly.covered[i]) * (s * 40 - i);
  cam.d = Math.exp(fly.l0 + (fly.l1 - fly.l0) * s + fly.rise * 4 * s * (1 - s));
  eye = mix(spotOf(fly.from), spotOf(cam.at), part);
  if (fly.s === 1) fly = null;
  dirty = true;
};
const flyBody = (id) => goTo(onBody(id), BODY[id].at ? 4.3 : 0.2);
const flyShips = (list) => {
  const c = centre(list, G.t),
    wide = Math.max(...list.map((s) => len(sub(posOf(s, G.t), c))));
  goTo(onShips(list.map((s) => s.id)), clamp(wide * 9, 0.05, FAR));
};
const flyOut = () => goTo({ b: null, p: [0, 0, 0] }, FAR);
// from a planet or a fleet to its system, and from a system to the cluster
const back = () => {
  const h = home();
  h.s && cam.d < 2 ? flyBody(h.s.id) : flyOut();
};
const nextFleet = () => {
  const list = FLEETS.filter((f) => f.side === 'us')
    .map((f) => G.ships.filter((s) => s.fleet === f.id && alive(s)))
    .filter((l) => l.length);
  if (!list.length) return;
  const now = cam.at.ships ? list.findIndex((l) => l.some((s) => cam.at.ships.includes(s.id))) : -1,
    l = list[(now + 1) % list.length];
  pick(l.map((s) => s.id));
  flyShips(l);
};
const flyChosen = () => {
  if (G.look) flyBody(G.look);
  else if (chosen().length) flyShips(chosen());
};
