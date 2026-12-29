// ---------- the camera and the pens, shared by both kinds of map
const canvas = document.getElementById('map'),
  // the sides in order: you, and up to five enemies. They are picked to stay apart from each other, and from the colors that
  // mean something else, for the common kinds of color blindness too. With more than three enemies that gets tight
  HUES = ['#6EC8FF', '#E758C0', '#9980FE', '#8FF3BF', '#F693A3', '#C46668'],
  COL = { us: HUES[0], them: HUES[1], '': '#FFFFFF', order: '#FFD92E', planet: '#FF5A00', mesh: '#2443FF' };
let g = canvas.getContext('2d');
// draws something on another canvas with the same pens
const drawOn = (pen, act) => {
  const was = g;
  g = pen;
  act();
  g = was;
};
// `mark` and `word` are how big marks and names are, against the most they can be
const eye = { yaw: 0, tilt: 0.42, near: 1, slide: [0, 0], size: 12, mid: [0, 0, 0], wide: 0, high: 0, far: 70, deep: false, mark: 1, word: 1 },
  // how far off the eye is. In a deep view it goes closer as it zooms in, so that near things stand out from far ones
  off = () => (eye.deep ? eye.far / eye.near : eye.far);

const turn = (p) => {
  const [x, y, z] = sub(p, eye.mid),
    a = x * Math.cos(eye.yaw) - y * Math.sin(eye.yaw),
    b = x * Math.sin(eye.yaw) + y * Math.cos(eye.yaw);
  return [a, z * Math.cos(eye.tilt) + b * Math.sin(eye.tilt), b * Math.cos(eye.tilt) - z * Math.sin(eye.tilt)];
};
// where something turned is on the screen, and how big things are there
const flatten = ([x, y, z]) => {
  const k = off() / (off() + z),
    s = eye.size * eye.near;
  return [eye.wide / 2 + eye.slide[0] + x * k * s, eye.high / 2 + eye.slide[1] - y * k * s, k * (eye.deep ? 1 : Math.sqrt(eye.near))];
};
const GONE = [NaN, NaN, NaN];
const see = (p) => {
  const q = turn(p);
  return q[2] > off() * -0.85 ? flatten(q) : GONE; // nothing behind the eye
};
// from a direction on the screen, [across, up, away], back to one in space
const unturn = ([a, u, d]) => {
  const b = u * Math.sin(eye.tilt) + d * Math.cos(eye.tilt),
    [c, s] = [Math.cos(eye.yaw), Math.sin(eye.yaw)];
  return [a * c + b * s, b * c - a * s, u * Math.cos(eye.tilt) - d * Math.sin(eye.tilt)];
};
// the point of the ground at a height that is under a place on the screen, or null above the horizon
const ground = (x, y, level = 0) => {
  const s = eye.size * eye.near,
    from = unturn([0, 0, -off()]),
    to = unturn([(x - eye.wide / 2 - eye.slide[0]) / s, (eye.high / 2 + eye.slide[1] - y) / s, 0]),
    k = (level - eye.mid[2] - from[2]) / (to[2] - from[2]);
  return k > 0 ? add(add(from, sub(to, from), k), eye.mid) : null;
};
const fit = (points) => {
  const r = canvas.getBoundingClientRect(),
    d = Math.min(2, devicePixelRatio || 1);
  eye.wide = r.width;
  eye.high = r.height;
  canvas.width = Math.round(r.width * d);
  canvas.height = Math.round(r.height * d);
  g.setTransform(d, 0, 0, d, 0, 0);
  if (!r.width) return;
  eye.mid = [0, 1, 2].map((i) => (Math.max(...points.map((p) => p[i])) + Math.min(...points.map((p) => p[i]))) / 2);
  const q = points.map(turn).map(([x, y, z]) => [(x * eye.far) / (eye.far + z), (y * eye.far) / (eye.far + z)]);
  eye.size = Math.min((r.width - 90) / 2 / Math.max(...q.map(([x]) => Math.abs(x))), (r.height - 60) / 2 / Math.max(...q.map(([, y]) => Math.abs(y))), eye.deep ? Infinity : 34);
};

const FONT = "Lekton, 'Lucida Console', monospace",
  write = () => (g.font = `700 ${15 * eye.word}px ${FONT}`);
const ink = (col, w = 1, a = 1, dash = []) => {
  g.strokeStyle = g.fillStyle = col;
  g.lineWidth = w;
  g.globalAlpha = a;
  g.setLineDash(dash);
};
const trace = (points, close) => {
  g.beginPath();
  let on = false;
  for (const [x, y] of points) {
    if (x === x) on ? g.lineTo(x, y) : g.moveTo(x, y);
    on = x === x;
  }
  if (close && points.every(([x]) => x === x)) g.closePath();
  g.stroke();
};
const line = (a, b) => trace([a, b]);
const circle = (x, y, r, part = 1) => {
  g.beginPath();
  g.arc(x, y, r, -TAU / 4, TAU * part - TAU / 4);
  g.stroke();
};
const spot = (x, y, r) => {
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
};
// long lines through turned points. Where one goes behind the eye it is cut off right there, and not at the last point before
const strands = (lines) => {
  const most = off() * -0.95,
    out = [];
  for (const points of lines) {
    out.push(GONE);
    points.forEach((q, i) => {
      const p = points[i - 1] ?? q,
        [on, was] = [q[2] > most, p[2] > most],
        cut = on !== was && flatten(mix(p, q, (most - p[2]) / (q[2] - p[2])));
      if (cut) out.push(...(on ? [GONE, cut] : [cut]));
      out.push(on ? flatten(q) : GONE);
    });
  }
  trace(out);
};
// a part of an orbit round the middle, from one angle to another. It gets as many points as it takes to look round, and to go through what is on it
const hoop = ({ R, on }, start = 0, end = TAU) => {
  const at = (a) => turn(mul(along(on, a), R)),
    part = (i) => start + ((end - start) * i) / 48,
    seen = (q) => q[2] > off() * -0.95,
    points = [at(start)];
  const split = (a, p, b, q, deep) => {
    const m = (a + b) / 2,
      o = at(m),
      all = [p, o, q];
    if (deep && all.some(seen)) {
      const [[px, py], [ox, oy], [qx, qy]] = all.map(flatten),
        long = Math.hypot(qx - px, qy - py) || 1,
        room = long * 0.1 + 9,
        out = [[px, ox, qx], [py, oy, qy]].some((l, i) => Math.max(...l) < -room || Math.min(...l) > [eye.wide, eye.high][i] + room),
        bent = Math.abs((qx - px) * (oy - py) - (qy - py) * (ox - px)) / long > 0.25;
      if (!all.every(seen) || (bent && !out)) {
        split(a, p, m, o, deep - 1);
        return split(m, o, b, q, deep - 1);
      }
    }
    points.push(q);
  };
  for (let i = 0; i < 48; i++) split(part(i), points.at(-1), part(i + 1), at(part(i + 1)), 12);
  strands([points]);
};

// names go where nothing else is, and stay on the side they were on for as long as they can
let taken = [];
const sides = new WeakMap();
// a `button` only gets its place here, with room for a box, and is painted later, over everything. It answers where it is
const label = (key, t, x, y, r, low = r, first = 0, button) => {
  const w = g.measureText(t).width,
    k = eye.word,
    [pad, up, high] = (button ? [6, 2, 21] : [0, 0, 16]).map((n) => n * k),
    spots = [
      [x - w / 2, y + low + 4],
      [x + r + 4, y - 20 * k],
      [x - w / 2, y - r - 20 * k],
      [x + r + 4, y + 4],
      [x - r - 4 - w, y - 20 * k],
      [x - r - 4 - w, y + 4],
    ],
    free = ([a, b]) =>
      a > pad && a + w + pad < eye.wide && b > up && b - up + high < eye.high && !taken.some((o) => a - pad < o[0] + o[2] && o[0] < a + w + pad && b - up < o[1] + o[3] && o[1] < b - up + high),
    was = sides.get(key);
  let i = was !== undefined && free(spots[was]) ? was : free(spots[first]) ? first : spots.findIndex(free),
    spot = spots[i];
  if (!spot && button) {
    // a button has to be readable, so it goes to the nearest place above or below that has room, with a line to it
    const a = Math.max(pad + 1, Math.min(eye.wide - w - pad - 1, x - w / 2));
    for (let d = r + 8; d < eye.high && !spot; d += 6) spot = [[a, y + d], [a, y - d - 16 * k]].find(free);
    if (spot) {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x, spot[1] > y ? spot[1] : spot[1] + 18 * k);
      g.stroke();
    }
  }
  if (i < 0) i = was ?? first;
  sides.set(key, i);
  const [a, b] = spot ?? spots[i],
    round = [a - pad, b - up, w + pad * 2, high];
  taken.push(round);
  if (!button) g.fillText(t, a, b + 13 * k);
  return round;
};

// ---------- what both maps show the same way
// a ring for each level of defence, that empties from the outside in. Dashes are a place cut off from home
const drawDefence = (x, y, k, r, n, full, col, dash = []) => {
  for (let i = 0; i < n; i++) {
    const q = (r + i * 5) * k,
      part = Math.max(0, Math.min(1, full * n - i));
    ink(col, 1, 0.35, dash);
    circle(x, y, q);
    ink(col, 1.4, 1, dash);
    if (part > 0) circle(x, y, q, part);
  }
};
const drawShip = (s, side, way) => {
  const [x, y, k] = see(s.pos),
    r = (s.lead ? 5 : 2.5) * k * (eye.deep ? 1.15 : Math.max(0.8, Math.min(1.25, eye.size / 13)));
  ink(COL[side], 1.3);
  if (x === x) stamp(s.lead ? 'fleet' : 'ship', x, y, r * 1.15, { a: way ? heading(s.pos, way) : 0, full: side === 'us' });
  if (s.lead && s.hp < s.max) {
    ink('#fff', 1.3);
    circle(x, y, r * 1.5 + 4, s.hp / s.max);
  }
  return [x, y, r];
};
const drawShots = (shots, bursts) => {
  for (const s of shots) {
    if (!s.a) continue;
    ink(s.cross ? '#fff' : COL[s.side], s.cross ? 1.4 : 1, 0.85);
    line(see(s.a), see(s.b));
  }
  for (const b of bursts) {
    const [x, y] = see(b.p),
      n = b.big ? 12 : 5,
      r = (b.big ? 40 : 11) * (0.3 + b.t * 2);
    ink(COL[b.side], 1.4, Math.max(0, 1 - b.t / 0.55));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + 0.3;
      line([x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55], [x + Math.cos(a) * r, y + Math.sin(a) * r]);
    }
  }
};
