// ---------- the marks for things that are not worlds. The shape says what something is and the color says whose. Yours are
// filled and theirs are hollow, for whoever can't tell the colors apart. Lines are thin everywhere: only a small mark, or a
// button you are on, is ever solid.
// A mark is one or more lines about a middle, that point to the right. A closed one can be filled
const MARKS = {
    fleet: { closed: true, lines: [[[1.6, 0], [-1.1, 1.1], [-0.5, 0], [-1.1, -1.1]]] },
    ship: { closed: true, lines: [[[1.3, 0], [-0.9, 0.85], [-0.9, -0.85]]] },
    crew: { lines: [[[-1, 0], [1, 0]], [[0, -1], [0, 1]]] },
    clash: { lines: [[[-1, -1], [1, 1]], [[-1, 1], [1, -1]]] },
  },
  // the place on a link to stop crews, to choose from
  MIDDLES = [
    { name: 'Diamond', closed: true, lines: [[[1.5, 0], [0, 1.2], [-1.5, 0], [0, -1.2]]] },
    { name: 'Pinch', lines: [[[-1.9, -1.1], [-0.7, 0], [-1.9, 1.1]], [[1.9, -1.1], [0.7, 0], [1.9, 1.1]]] },
    { name: 'Brackets', lines: [[[-0.7, -1.3], [-1.3, -1.3], [-1.3, 1.3], [-0.7, 1.3]], [[0.7, -1.3], [1.3, -1.3], [1.3, 1.3], [0.7, 1.3]]] },
  ],
  // the sides in order: you, and up to five enemies. They are picked to stay apart from each other, and from the colors that
  // mean something else, for the common kinds of color blindness too. With more than three enemies that gets tight
  COLOURS = [
    { name: 'Pink', sides: ['#6EC8FF', '#E758C0', '#9980FE', '#8FF3BF', '#F693A3', '#C46668'] },
    { name: 'Violet', sides: ['#6EC8FF', '#9980FE', '#E758C0', '#8FF3BF', '#F693A3', '#C46668'] },
    { name: 'Soft', sides: ['#A5DCFF', '#D47795', '#7F83D6', '#DDDFB1', '#8FC9A0', '#C9A0D8'] },
    { name: 'Before', sides: ['#00F5A0', '#FF1230'] },
  ];
let colours;
const wear = (these) => {
  colours = these;
  [COL.us, COL.them] = these.sides;
  document.documentElement.style.setProperty('--us', COL.us);
};
wear(COLOURS[0]);
MARKS.stop = MIDDLES[0];

// draws one in the ink there is. `a` is the way it points, and a hollow one hides what is behind it unless it is `clear`
const stamp = (kind, x, y, r, { a = 0, full = true, clear } = {}) => {
  const { lines, closed } = MARKS[kind],
    [c, s] = [Math.cos(a) * r, Math.sin(a) * r],
    col = g.fillStyle;
  g.beginPath();
  for (const l of lines) {
    l.forEach(([p, q], i) => g[i ? 'lineTo' : 'moveTo'](x + p * c - q * s, y + p * s + q * c));
    if (closed) g.closePath();
  }
  if (!closed) return g.stroke();
  if (full) return g.fill();
  if (!clear) {
    g.fillStyle = '#000';
    g.fill();
    g.fillStyle = col;
  }
  g.stroke();
};
// the corners of a frame round what you selected
const frameRound = (x, y, r) => {
  for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) trace([[x + p * r, y + q * r * 0.45], [x + p * r, y + q * r], [x + p * r * 0.45, y + q * r]]);
};
// a moment on a way, which goes from one place to another on the screen
const tickOn = (p, q, r) => {
  const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1,
    [x, y] = [((q[1] - p[1]) / d) * r, (-(q[0] - p[0]) / d) * r];
  line([p[0] - x, p[1] - y], [p[0] + x, p[1] + y]);
};
// the way something in space points on the screen
const heading = (p, v) => {
  const [a, b] = [see(p), see(add(p, v))];
  return Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-3 ? Math.atan2(b[1] - a[1], b[0] - a[0]) : -TAU / 4;
};
