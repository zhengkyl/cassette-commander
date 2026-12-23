// ---------- pointer. Drag turns, right-drag moves, the wheel zooms, a double-click attaches. Dragging your own ships gives an order
let drag = null,
  last = null,
  pushed = 0,
  wheelAt = [0, 0];
const fingers = new Map();
// the dot or body nearest a point on screen, within reach of it
const under = (x, y, reach, bodiesOnly) => {
  let best = null,
    d = reach;
  const gap = (q) => Math.max(0, Math.hypot(q.x - x, q.y - y) - q.r);
  if (!bodiesOnly)
    for (const q of groups) {
      const e = Math.max(0, gap(q) - 4);
      if (e < d) {
        d = e;
        best = q;
      }
    }
  for (const q of bodies) {
    const e = gap(q);
    if (best ? e < d - 3 : e <= d) {
      d = e;
      best = q;
    }
  }
  return best;
};
// a free point in space: on the level the ships are at now, or raised and lowered from there while Shift is held
const freePoint = (x, y, lifting) => {
  const n = home().s?.n || Z,
    ray = unit(add(add(V, R, (x - cx) / F), U, (cy - y) / F)),
    from = add(eye, V, -cam.d);
  let p;
  if (lifting && drag.base) {
    const q = see(drag.base);
    p = add(drag.base, n, (drag.baseY - y) / (q ? q[2] : F / cam.d) / Math.max(0.25, Math.abs(dot(U, n))));
  } else {
    let k = dot(sub(drag.hit.at, from), n) / dot(ray, n);
    if (!(k > 0) || k > cam.d * 6 || Math.abs(dot(ray, n)) < 0.1) k = cam.d / dot(ray, V);
    p = drag.base = add(from, ray, k);
    drag.baseY = y;
  }
  const [b, d] = nearest(PLANETS, p, G.t);
  return d < 0.1 ? { b: b.id, p: sub(p, where(b.id, G.t)), foot: drag.base } : { b: null, p, foot: drag.base };
};
// an order to a star means its busiest world: one you hold, or else the innermost
const main = (id) => {
  if (!BODY[id].at || cam.d < 6) return id;
  const l = PLANETS.filter((p) => p.star === BODY[id].star);
  return (l.find((p) => G.ships.some((s) => alive(s) && s.loc.b === p.id)) || l.find((p) => G.own[p.id] === 'us') || l[0]).id;
};
const aim = (e) => {
  const foe = groups.find((q) => q.side === 'them' && Math.hypot(q.x - e.clientX, q.y - e.clientY) < 22);
  const b = under(e.clientX, e.clientY, 22, true)?.b || (foe && G.ships[foe.ids[0]].loc.b),
    lifting = e.shiftKey && drag.base;
  drag.to = b && !lifting ? { b: main(b), p: [0, 0, 0], hit: true } : freePoint(e.clientX, e.clientY, lifting);
  dirty = true;
};
const give = (list, to) => {
  send(list, to.hit ? { b: to.b } : { b: to.b, p: to.p });
  panel();
  dirty = true;
};
const pick = (ids, more) => {
  const side = (i) => G.ships[i].side,
    kept = G.sel.filter((i) => side(i) === side(ids[0]));
  G.sel = !more ? ids : ids.every((i) => kept.includes(i)) ? kept.filter((i) => !ids.includes(i)) : [...new Set([...kept, ...ids])];
  G.look = null;
  panel();
  dirty = true;
};
const look = (id) => {
  G.sel = [];
  G.look = id;
  panel();
  dirty = true;
};

const pinch = () => {
  const [a, b] = [...fingers.values()];
  return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), a: Math.atan2(b[1] - a[1], b[0] - a[0]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 };
};
// two fingers zoom at once. Moving or twisting them counts only past a threshold, so a plain pinch never detaches or rolls
const pinched = () => {
  const p = pinch(),
    from = drag.from,
    twist = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  drag.moves ||= Math.hypot(p.x - from.x, p.y - from.y) > 24 || !cam.at.fix;
  drag.twists ||= Math.abs(twist(p.a - from.a)) > 0.35;
  if (drag.moves) pan(p.x - drag.p.x, p.y - drag.p.y);
  zoom(drag.p.d / p.d, p.x, p.y);
  if (drag.twists) roll(twist(p.a - drag.p.a));
  drag.p = p;
};
cv.addEventListener('pointerdown', (e) => {
  cv.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (fingers.size === 2) {
    const p = pinch();
    drag = { kind: 'pinch', from: p, p };
    return;
  }
  if (e.button === 1) return;
  const hit = under(e.clientX, e.clientY, 20),
    own = hit?.side === 'us' && !e.button;
  drag = {
    kind: own ? 'order' : e.button || e.shiftKey ? 'pan' : 'turn',
    x: e.clientX,
    y: e.clientY,
    x0: e.clientX,
    y0: e.clientY,
    button: e.button,
    hit,
    moved: false,
  };
  if (own) drag.ids = hit.on && !e.shiftKey && hit.ids.every((i) => G.sel.includes(i)) ? G.sel.slice() : hit.ids;
});
cv.addEventListener('pointermove', (e) => {
  const x = e.clientX,
    y = e.clientY;
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [x, y]);
  if (!drag) {
    hover = e.pointerType === 'mouse' ? [x, y] : null;
    if (cam.d > 4) dirty = true;
    cv.style.cursor = under(x, y, 14) ? 'pointer' : 'grab';
    return;
  }
  if (drag.kind === 'pinch') {
    if (fingers.size === 2) pinched();
    return;
  }
  if (!drag.moved && Math.hypot(x - drag.x0, y - drag.y0) < 5) return;
  if (!drag.moved && drag.kind === 'order') pick(drag.ids);
  const dx = x - drag.x,
    dy = y - drag.y;
  Object.assign(drag, { moved: true, x, y });
  if (drag.kind === 'order') aim(e);
  else if (drag.kind === 'pan') pan(dx, dy);
  else turn(dx, dy);
});
const lift = (e) => {
  const d = drag,
    h = d?.hit;
  fingers.delete(e.pointerId);
  drag = null;
  dirty = true;
  if (!d || d.kind === 'pinch' || e.type === 'pointercancel') return;
  if (d.moved) {
    if (d.to) give(d.ids.map((i) => G.ships[i]).filter(alive), d.to);
    return;
  }
  if (d.button) {
    const l = chosen().filter((s) => s.side === 'us');
    if (h?.b && l.length) give(l, { b: main(h.b), hit: true });
    return;
  }
  const now = performance.now(),
    twice = last && now - last.t < 380 && Math.hypot(d.x0 - last.x, d.y0 - last.y) < 14;
  last = twice ? null : { t: now, x: d.x0, y: d.y0 };
  if (!h) {
    if (!e.shiftKey) look(null);
  } else if (twice) h.b ? flyBody(h.b) : flyShips(h.ids.map((i) => G.ships[i]));
  else if (h.ids) pick(h.ids, e.shiftKey);
  else look(h.b);
};
cv.addEventListener('pointerup', lift);
cv.addEventListener('pointercancel', lift);
cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    pushed += clamp(e.deltaY * (e.deltaMode === 1 ? 30 : 1), -240, 240) * (e.ctrlKey ? 0.009 : 0.0024); // eased out over the next few frames
    wheelAt = [e.clientX, e.clientY];
  },
  { passive: false },
);
