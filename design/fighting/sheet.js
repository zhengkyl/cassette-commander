// ---------- the sheet with every mark and color side by side, and a made-up system with several enemies in it
const LOOK = {
  id: 'look',
  name: 'Shapes and colors',
  idea: 'Round things are only ever worlds. Everything else has a shape of its own, and its color says whose it is. Yours are filled, theirs are hollow.',
  try: 'Click a set of shapes or colors to use it in the fights too.',
};
// a color as people see it who lack one kind of cone, by Machado and others, 2009
const EYES = [
  ['Everyone', null],
  ['No red cones', [[0.152, 1.053, -0.205], [0.115, 0.786, 0.099], [-0.004, -0.048, 1.052]]],
  ['No green cones', [[0.367, 0.861, -0.228], [0.28, 0.673, 0.047], [-0.012, 0.043, 0.969]]],
  ['No blue cones', [[1.256, -0.077, -0.179], [-0.078, 0.931, 0.148], [0.005, 0.691, 0.304]]],
];
const seenAs = (hex, eyes) => {
  if (!eyes) return hex;
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return `rgb(${eyes.map((r) => Math.max(0, Math.min(1, dot(r, c)))).map((x) => Math.round((x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055) * 255)).join()})`;
};
const sheet = (() => {
  let eyes = EYES[0],
    foes = 3,
    root;
  const UP = -TAU / 4,
    you = () => col(style.colours.sides[0]),
    foe = (i) => col(style.colours.sides[i] ?? '#808080'),
    col = (hex) => seenAs(hex, eyes[1]),
    // what there is a mark for, and how it is drawn in the middle of a box
    IDEAS = [
      ['Planet', 'round, the ring says whose', () => (ink(col(COL.planet)), spot(-16, 0, 5), ink(you(), 2), circle(-16, 0, 10), ink(col(COL.planet)), spot(16, 0, 5), ink(foe(1), 2), circle(16, 0, 10))],
      ['Fleet', 'its lead ship', () => pair('fleet', 7)],
      ['Ship', 'up close', () => pair('ship', 5.5)],
      ['Crew', 'on its way to mend or join', () => pair('crew', 5.5, true)],
      ['Link', 'the middle is where you cut it', () => (ink(you(), 2.4), line([-34, 0], [34, 0]), stamp('stop', 0, 0, 5.5, { full: false }))],
      ['Clash', 'a battle in the open', () => (style.marks.clash ? (ink('#fff'), stamp('clash', 0, 0, 7)) : (ink(foe(1), 3), circle(0, 0, 12), ink('#000', 4), circle(0, 0, 12, 0.5), ink(you(), 3), circle(0, 0, 12, 0.5)))],
      ['Selected', '', () => (ink(you()), stamp('fleet', 0, 0, 7, { a: UP }), ink(col(COL.order), 1.8), frameRound(0, 0, 14))],
      ['Ghost', 'where it will be', () => (ink(col(COL.order), 1.6, 1, [3, 3]), stamp('fleet', 0, 0, 7.5, { a: UP, full: false }))],
      ['Time', 'every ten seconds', () => (ink(you(), 3), line([-34, 0], [34, 0]), [-22, 0, 22].forEach((x) => tickOn([x, 0], [x + 1, 0], 6)))],
      ['Blocked', 'crews are stopped', () => (ink(foe(1), 2.4), line([-34, 0], [2, 0]), ink(you(), 3), line([7, -9], [7, 9]))],
    ],
    pair = (kind, r, solid) => {
      ink(you(), 1.6);
      stamp(kind, -16, 0, r, { a: UP });
      ink(foe(1), 1.6);
      stamp(kind, 16, 0, r, { a: UP, full: !!solid });
    };
  // as another set would look, without putting it on
  const as = (more, act) => {
    const was = { ...style };
    Object.assign(style, more);
    act();
    Object.assign(style, was);
  };
  const paint = (c, act) => {
    const d = Math.min(2, devicePixelRatio || 1),
      [w, h] = [c.clientWidth, c.clientHeight],
      pen = c.getContext('2d');
    if (!w) return;
    [c.width, c.height] = [w * d, h * d];
    pen.setTransform(d, 0, 0, d, 0, 0);
    pen.font = "700 15px Lekton, 'Lucida Console', monospace";
    drawOn(pen, () => act(w, h));
  };
  const middle = (act) => (w, h) => {
    g.translate(w / 2, h / 2);
    act();
  };
  // a system with as many enemies as you like
  const scene = (w, h) => {
    const k = Math.min(w / 640, h / 300),
      at = (R, a) => [w / 2 + Math.cos(a) * R * k * 2, h / 2 - Math.sin(a) * R * k * 0.95],
      side = (i) => (i === 0 ? you() : i > foes ? null : foe(i)),
      // {R, a, who} planets, with whoever is not there leaving it empty
      P = [[42, 3.5, 0], [70, 2.7, 0], [70, 4.3, 0], [100, 0.55, 1], [128, 0.15, 1], [128, 1.35, 2], [150, 1.75, 2], [128, 5.35, 3], [150, 5.75, 3], [150, 2.45, 4], [128, 3.55, 5], [100, 5, -1]].map(([R, a, who]) => ({ R, a, col: who < 0 ? null : side(who), who, p: at(R, a) })),
      mark = (kind, [x, y], i, r, a) => {
        if (!side(i)) return;
        ink(side(i), 1.6);
        stamp(kind, x, y, r, { a, full: !i });
      };
    for (const R of [42, 70, 100, 128, 150]) {
      ink(col(COL.mesh), 1.2, 0.6);
      trace(Array.from({ length: 80 }, (_, i) => at(R, (i / 80) * TAU)), true);
    }
    ink('#fff');
    spot(...at(0, 0), 6);
    for (const [i, j] of [[0, 1], [0, 2], [3, 4], [5, 6], [7, 8]]) {
      const [a, b] = [P[i], P[j]];
      if (!a.col) continue;
      const way = Math.atan2(b.p[1] - a.p[1], b.p[0] - a.p[0]),
        on = (s) => mix([...a.p, 0], [...b.p, 0], s);
      ink(a.col, 2.4, 0.9);
      line(a.p, b.p);
      ink(a.col, 1.8);
      stamp('stop', ...on(0.5).slice(0, 2), 4.2, { a: way, full: false });
      ink(a.col);
      stamp('crew', ...on(0.27).slice(0, 2), 4, { halo: 3 });
    }
    for (const { p, col: c, who } of P) {
      ink('#000');
      spot(...p, 11);
      ink(col(COL.planet));
      spot(...p, 5);
      if (!c) continue;
      ink(c, 2);
      circle(...p, 10);
      for (const x of who ? [0] : [-8, 8]) mark('fleet', [p[0] + x, p[1] + 24], who, 5.2, UP);
    }
    // one of yours on its way, and an enemy that comes the other way
    const path = Array.from({ length: 30 }, (_, i) => {
      const s = i / 29,
        [x, y] = mix([...at(60, 4.9), 0], [...P[11].p, 0], s);
      return [x, y + Math.sin(s * Math.PI) * 26 * k];
    });
    ink(col(COL.order), 1.8);
    trace(path);
    ink(you());
    stamp('fleet', ...path[0], 5.2, { a: 0.6 });
    ink(col(COL.order), 1.8);
    frameRound(...path[0], 12);
    ink(col(COL.order), 1.6, 1, [3, 3]);
    circle(...P[11].p, 10);
    const e = at(112, 0.95);
    mark('fleet', e, 1, 5.2, 2.6);
    if (style.marks.clash) {
      ink('#fff');
      stamp('clash', ...at(88, 2.05), 6);
    }
    [0, 1].forEach((i) => mark('fleet', at(i ? 78 : 98, i ? 1.95 : 2.15), i, 5.2, i ? Math.PI : 0));
  };
  const element = (tag, more = {}, ...kids) => {
      const e = Object.assign(document.createElement(tag), more);
      e.append(...kids);
      return e;
    },
    choice = (text, on, act) => {
      const b = element('button', { type: 'button', textContent: text });
      b.setAttribute('aria-pressed', String(on));
      b.onclick = () => {
        const i = [...root.querySelectorAll('button')].indexOf(b);
        act();
        show();
        root.querySelectorAll('button')[i].focus({ preventScroll: true });
      };
      return b;
    },
    row = (name, ...kids) => element('div', { className: 'choices', role: 'group', ariaLabel: name }, element('span', { textContent: name }), ...kids);
  const show = () => {
    root ??= document.getElementById('sheet');
    const paints = [],
      canvas = (cls, act, label) => {
        const c = element('canvas', { className: cls });
        label ? c.setAttribute('aria-label', label) : c.setAttribute('aria-hidden', 'true');
        paints.push([c, act]);
        return c;
      };
    root.replaceChildren(
      canvas('scene', scene, 'A system with several enemies, in the shapes and colors you picked'),
      row('Enemies', ...[1, 2, 3, 4, 5].map((n) => choice(String(n), n === foes, () => (foes = n)))),
      row('Seen by', ...EYES.map((e) => choice(e[0], e === eyes, () => (eyes = e)))),
      element('h2', { textContent: 'Shapes' }),
      element(
        'table',
        {},
        element('thead', {}, element('tr', {}, element('td'), ...MARKS.map((m) => element('th', { scope: 'col' }, choice(m.name, m === style.marks, () => wear({ marks: m })))))),
        element('tbody', {}, ...IDEAS.map(([name, note, act]) => element('tr', {}, element('th', { scope: 'row' }, element('b', { textContent: name }), element('small', { textContent: note })), ...MARKS.map((m) => element('td', {}, canvas('mark', (w, h) => as({ marks: m }, () => middle(act)(w, h)))))))),
      ),
      element('h2', { textContent: 'Colors' }),
      ...COLOURS.map((c) =>
        element(
          'div',
          { className: 'choices' },
          choice(c.name, c === style.colours, () => wear({ colours: c })),
          canvas('swatches', (w, h) => as({ colours: c }, () => {
            c.sides.forEach((s, i) => {
              const x = 20 + (i * (w - 48)) / 5 + (i ? 10 : 0);
              ink(col(COL.planet));
              spot(x, h / 2 - 11, 4.5);
              ink(col(s), 2);
              circle(x, h / 2 - 11, 9.5);
              ink(col(s), 1.6);
              stamp('fleet', x, h / 2 + 13, 6, { a: UP, full: !i });
            });
          })),
        ),
      ),
    );
    for (const [c, act] of paints) paint(c, act);
  };
  return { show };
})();
