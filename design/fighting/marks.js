// ---------- the marks for things that are not bodies, in a few sets to choose from. In every set the shape says what
// something is and the color says whose. Yours are filled and theirs are hollow, for whoever can't tell the colors apart.
// A shape is one or more outlines about a middle, that point to the right
const rotated = (l, a) => l.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]),
  ngon = (n, r, from = 0) => Array.from({ length: n }, (_, i) => mul(flat(from + (i / n) * TAU), r).slice(0, 2)),
  box = (x, y, w, h) => [[x - w, y - h], [x + w, y - h], [x + w, y + h], [x - w, y + h]],
  PLUS = [[1, -1], [1, 1], [-1, 1], [-1, -1]].flatMap(([x, y]) => (x === y ? [[x, y * 0.36], [x * 0.36, y * 0.36], [x * 0.36, y]] : [[x * 0.36, y], [x * 0.36, y * 0.36], [x, y * 0.36]])),
  DIAMOND = [[0, -1.4], [1, 0], [0, 1.4], [-1, 0]],
  DOT = ngon(20, 1);
const MARKS = [
  { name: 'Before', fleet: [DIAMOND], still: true, ship: [DOT], crew: [DOT], stop: [ngon(20, 1.2)], clash: null, dots: true },
  { name: 'Arrows', fleet: [[[1.6, 0], [-1.1, 1.1], [-0.5, 0], [-1.1, -1.1]]], ship: [[[1.3, 0], [-0.9, 0.85], [-0.9, -0.85]]], crew: [PLUS.map((p) => mul(p, 1.25))], stop: [box(-0.75, 0, 0.1, 1.6), box(0.75, 0, 0.1, 1.6)], clash: [rotated(PLUS, TAU / 8).map((p) => mul(p, 1.5))] },
  { name: 'Blocks', fleet: [DIAMOND], still: true, ship: [DIAMOND.map((p) => mul(p, 0.9))], crew: [box(0, 0, 0.95, 0.95)], stop: [box(0, 0, 1.3, 1.3)], clash: [ngon(16, 1.6).map((p, i) => mul(p, i % 2 ? 0.45 : 1))] },
  { name: 'Kites', fleet: [[[1.7, 0], [-0.2, 0.9], [-1.2, 0], [-0.2, -0.9]]], ship: [box(0, 0, 1.5, 0.45)], crew: [ngon(6, 1.2)], stop: [ngon(6, 1.7)], clash: [[[-0.1, 0], [-1.6, 1.1], [-1.6, -1.1]], [[0.1, 0], [1.6, 1.1], [1.6, -1.1]]] },
];
// the sides in order: you, and up to five enemies. They are picked to stay apart from each other, and from the colors that
// mean something else, for the common kinds of color blindness too. With more than three enemies that gets tight
const COLOURS = [
  { name: 'Before', sides: ['#00F5A0', '#FF1230'] },
  { name: 'Pink', sides: ['#6EC8FF', '#E758C0', '#9980FE', '#8FF3BF', '#F693A3', '#C46668'] },
  { name: 'Violet', sides: ['#6EC8FF', '#9980FE', '#E758C0', '#8FF3BF', '#F693A3', '#C46668'] },
  { name: 'Soft', sides: ['#A5DCFF', '#D47795', '#7F83D6', '#DDDFB1', '#8FC9A0', '#C9A0D8'] },
];
const style = { marks: MARKS[1], colours: COLOURS[1] };
const wear = (more) => {
  Object.assign(style, more);
  [COL.us, COL.them] = style.colours.sides;
  document.documentElement.style.setProperty('--us', COL.us);
};
wear({});

// draws one in the ink there is. `a` is the way it points, `full` is filled, and `halo` keeps it clear of a line under it
const stamp = (kind, x, y, r, { a = 0, full = true, halo = 0, clear = !full } = {}) => {
  const [col, wide] = [g.fillStyle, g.lineWidth],
    dash = g.getLineDash();
  g.beginPath();
  for (const l of style.marks[kind]) {
    rotated(l, style.marks.still ? 0 : a).forEach(([p, q], i) => (i ? g.lineTo(x + p * r, y + q * r) : g.moveTo(x + p * r, y + q * r)));
    g.closePath();
  }
  if (halo) {
    g.setLineDash([]);
    g.strokeStyle = '#000';
    g.lineWidth = wide + halo * 2;
    g.stroke();
    Object.assign(g, { strokeStyle: col, lineWidth: wide });
    g.setLineDash(dash);
  }
  if (clear) {
    g.fillStyle = '#000';
    g.fill();
    g.fillStyle = col;
  }
  full ? g.fill() : g.stroke();
};
// round what you selected
const frameRound = (x, y, r) => {
  if (style.marks.dots) {
    g.setLineDash([4, 4]);
    return circle(x, y, r);
  }
  g.setLineDash([]);
  for (const [p, q] of box(0, 0, 1, 1)) trace([[x + p * r, y + q * r * 0.45], [x + p * r, y + q * r], [x + p * r * 0.45, y + q * r]]);
};
// a moment on a way, which goes from one place to another on the screen
const tickOn = (p, q, r) => {
  if (style.marks.dots) return spot(p[0], p[1], r * 0.6);
  const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1,
    [x, y] = [((q[1] - p[1]) / d) * r, (-(q[0] - p[0]) / d) * r];
  line([p[0] - x, p[1] - y], [p[0] + x, p[1] + y]);
};
// the way something in space points on the screen
const heading = (p, v) => {
  const [a, b] = [see(p), see(add(p, v))];
  return Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-3 ? Math.atan2(b[1] - a[1], b[0] - a[0]) : -TAU / 4;
};
