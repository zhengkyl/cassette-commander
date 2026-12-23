// ---------- the camera
// It looks at one point, `eye`, from a distance `d`, along V. `at` says where that point is: attached to a body or some
// ships (`fix`), and then it goes wherever they go, or else a spot in space. `n` is the way up, and the horizon is level to it
const FAR = 62;
const cv = $('map'),
  g = cv.getContext('2d');
const cam = { at: { b: null, p: [0, 0, 0] }, d: FAR, V: unit([0.53, 0.743, -0.408]), n: Z, level: 'Auto' };
let W = 0,
  H = 0,
  F = 1,
  cx = 0,
  cy = 0,
  eye = [0, 0, 0],
  R,
  U,
  V,
  dirty = true,
  fly = null,
  leveling = false,
  grip = null;

const size = () => {
  const r = Math.min(2, devicePixelRatio || 1);
  W = innerWidth;
  H = innerHeight;
  cv.width = W * r;
  cv.height = H * r;
  g.setTransform(r, 0, 0, r, 0, 0);
  F = Math.min(W < H ? W * 1.45 : W, H * 1.25) * 0.95;
  cx = W / 2;
  cy = H / 2 + 16;
  dirty = true;
};
// a point in space as [x, y, pixels per unit of length, depth], or null behind the camera
const see = (p) => {
  const o = sub(p, eye),
    w = dot(o, V) + cam.d;
  if (w < cam.d * 0.04) return null;
  const k = F / w;
  return [cx + dot(o, R) * k, cy - dot(o, U) * k, k, w];
};
// the star and planet you are at, if you are close enough to be at one
const home = () => {
  const [s, a] = nearest(STARS, eye, G.t),
    [p, b] = nearest(PLANETS, eye, G.t);
  return { s: cam.d < 9 && a < 2.6 ? s : null, p: cam.d < 0.6 && b < 0.16 ? p : null };
};

// ---------- attaching
const onBody = (id) => ({ b: id, p: [0, 0, 0], fix: true });
const onShips = (ids) => ({ ships: ids, p: [0, 0, 0], fix: true });
// a loose spot. Right beside a planet it is carried along, so the planet does not slide out of view
const loose = (p) => {
  const b = home().p;
  return b ? { b: b.id, p: sub(p, where(b.id, G.t)) } : { b: null, p };
};
const crew = (at) => at.ships.map((i) => G.ships[i]).filter(alive);
const spotOf = (at) => (at.ships ? centre(crew(at), G.t) : place(at, G.t));
const detach = () => {
  cam.at = loose(eye);
  fly = null;
};

// ---------- the horizon
const LEVELS = { Auto: 'levels to each system', Cluster: 'level with the cluster', Free: 'stays as you leave it' };
// Auto leans from the cluster's level to a system's as you come in, so it only ever moves when you do
const levelAt = () => {
  if (cam.level === 'Free') return cam.n;
  if (cam.level === 'Cluster') return Z;
  const [s, a] = nearest(STARS, eye, G.t);
  return unit(mix(Z, s.n, ramp(16, 6, cam.d) * ramp(3, 1.5, a)));
};
// lean the whole view over with the horizon, so what you look at keeps its angle to it
const frame = (k = 1) => {
  const to = levelAt(),
    c = cross(cam.n, to),
    s = len(c),
    a = Math.atan2(s, dot(cam.n, to));
  if (a > 1e-7) {
    const axis = s > 1e-6 ? mul(c, 1 / s) : cam.V;
    cam.V = unit(spin(cam.V, axis, a * k));
    cam.n = unit(spin(cam.n, axis, a * k));
  }
  V = cam.V;
  R = unit(cross(V, cam.n));
  U = cross(R, V);
  return a * (1 - k);
};
const setLevel = (name) => {
  cam.level = name;
  leveling = dirty = true;
};
const roll = (a) => {
  cam.level = 'Free';
  cam.n = unit(spin(cam.n, V, a));
  dirty = true;
};

// ---------- moving
const turn = (dx, dy) => {
  const pitch = Math.asin(clamp(-dot(cam.V, cam.n), -1, 1)),
    to = clamp(pitch + dy * 0.006, -1.47, 1.47);
  cam.V = unit(spin(spin(cam.V, R, pitch - to), cam.n, -dx * 0.006));
  frame();
  dirty = true;
};
const pan = (dx, dy) => {
  const m = cam.d / F;
  eye = add(add(eye, R, -dx * m), U, dy * m);
  detach();
  dirty = true;
};
const closest = (at) => (at.fix && at.b ? BODY[at.b].r * 4 : 0.02);
// Attached, a zoom changes the distance and nothing else. Loose, whatever is under the pointer stays under the pointer
const zoom = (k, x = cx, y = cy) => {
  dirty = true;
  if (fly) {
    fly.l1 = clamp(fly.l1 + Math.log(k), Math.log(closest(cam.at)), Math.log(FAR * 1.3));
    return;
  }
  if (!cam.at.fix) hold(x, y);
  const d = clamp(cam.d * k, Math.min(cam.d, closest(cam.at.fix ? cam.at : grip.at)), FAR * 1.3),
    q = d / cam.d;
  if (cam.at.fix || q === 1) {
    cam.d = d;
    return;
  }
  const p = spotOf(grip.at),
    s = see(p);
  if (!s) {
    grip = null;
    return;
  }
  // the thing under the pointer may be nearer or farther than the focus. Coming in, the focus settles to its depth
  const w = s[3] * q,
    settle = q < 1 ? q ** 2 : 1;
  cam.d = w * (cam.d / s[3]) ** settle;
  eye = add(p, sub(eye, p), q);
  frame();
  eye = add(add(add(p, V, cam.d - w), R, ((cx - s[0]) * w) / F), U, ((s[1] - cy) * w) / F);
  cam.at = loose(eye);
};
// take hold of what is under the pointer, once for each run of the wheel
const hold = (x, y) => {
  const now = performance.now();
  if (!grip || now - grip.t > 350 || Math.hypot(x - grip.x, y - grip.y) > 30 || (grip.at.ships && !crew(grip.at).length)) {
    const h = under(x, y, 22),
      m = cam.d / F;
    grip = { x, y, at: !h ? loose(add(add(eye, R, (x - cx) * m), U, (cy - y) * m)) : h.b ? onBody(h.b) : onShips(h.ids) };
  }
  grip.t = now;
};
