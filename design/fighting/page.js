// ---------- drawing the war and giving orders
{
  const $ = (id) => document.getElementById(id),
    canvas = $('map'),
    g = canvas.getContext('2d'),
    TAU = Math.PI * 2,
    COL = { us: '#00F5A0', them: '#FF1230', '': '#FFFFFF' };
  let fight,
    chosen = new Set(), // the leads selected
    paused = false,
    fast = false,
    flowing = 'near',
    yaw = 0,
    tilt = 0.42,
    size = 12,
    mid = [0, 0, 0],
    wide = 0,
    high = 0,
    near = 1, // how far in you have zoomed
    slide = [0, 0], // and moved across
    hover = null;

  // ---------- the view
  const turn = (p) => {
    const [x, y, z] = [p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]],
      a = x * Math.cos(yaw) - y * Math.sin(yaw),
      b = x * Math.sin(yaw) + y * Math.cos(yaw);
    return [a, z * Math.cos(tilt) + b * Math.sin(tilt), b * Math.cos(tilt) - z * Math.sin(tilt)];
  };
  const see = (p) => {
    const [x, y, z] = turn(p),
      k = 70 / (70 + z);
    return [wide / 2 + slide[0] + x * k * size * near, high / 2 + slide[1] - y * k * size * near, k * Math.sqrt(near)];
  };
  const fit = () => {
    const r = canvas.getBoundingClientRect(),
      d = Math.min(2, devicePixelRatio || 1);
    wide = r.width;
    high = r.height;
    canvas.width = Math.round(wide * d);
    canvas.height = Math.round(high * d);
    g.setTransform(d, 0, 0, d, 0, 0);
    if (!W || !wide) return;
    const l = W.stars.map((s) => s.p);
    mid = [0, 1, 2].map((i) => (Math.max(...l.map((p) => p[i])) + Math.min(...l.map((p) => p[i]))) / 2);
    const q = l.map(turn).map(([x, y, z]) => [(x * 70) / (70 + z), (y * 70) / (70 + z)]);
    size = Math.min((wide - 110) / 2 / Math.max(...q.map(([x]) => Math.abs(x))), (high - 110) / 2 / Math.max(...q.map(([, y]) => Math.abs(y))), 22);
  };
  const line = (a, b) => {
    g.beginPath();
    g.moveTo(a[0], a[1]);
    g.lineTo(b[0], b[1]);
    g.stroke();
  };
  const circle = (x, y, r, from = 0, to = TAU) => {
    g.beginPath();
    g.arc(x, y, r, from - TAU / 4, to - TAU / 4);
    g.stroke();
  };
  const ink = (col, w = 1, a = 1, dash = []) => {
    g.strokeStyle = g.fillStyle = col;
    g.lineWidth = w;
    g.globalAlpha = a;
    g.setLineDash(dash);
  };
  const text = (t, x, y, align = 'left') => {
    g.textAlign = align;
    g.fillText(t, x, y);
  };

  // names go where nothing else is, and stay on the side they were on for as long as they can
  let taken = [];
  const sides = new WeakMap();
  const label = (key, t, x, y, r, low = r) => {
    const w = g.measureText(t).width,
      spots = [
        [x - w / 2, y + low + 4],
        [x + r + 4, y - 20],
        [x - w / 2, y - r - 20],
        [x + r + 4, y + 4],
        [x - r - 4 - w, y - 20],
        [x - r - 4 - w, y + 4],
      ],
      free = ([a, b]) => a > 0 && a + w < wide && b > 0 && b + 16 < high && !taken.some((o) => a < o[0] + o[2] && o[0] < a + w && b < o[1] + o[3] && o[1] < b + 16),
      was = sides.get(key),
      first = key.p ? 1 : 0;
    let i = was !== undefined && free(spots[was]) ? was : free(spots[first]) ? first : spots.findIndex(free);
    if (i < 0) i = was ?? first;
    sides.set(key, i);
    const [a, b] = spots[i];
    taken.push([a, b, w, 16]);
    text(t, a, b + 13);
  };

  const HOME = 6;
  const drawStar = (s) => {
    const [x, y, k] = see(s.p),
      col = COL[s.own];
    ink('#fff');
    g.beginPath();
    g.arc(x, y, (s.home ? HOME : 3.2) * k, 0, TAU);
    g.fill();
    if (!s.own) {
      ink(col, 1, 0.5);
      circle(x, y, 10 * k);
    } else {
      // a ring for each level of defence, that empties from the outside in. Dashes are a planet cut off from home
      const n = level(s) + 1,
        full = (s.hp / strong(s).hp) * n;
      for (let i = 0; i < n; i++) {
        const r = (10 + i * 5) * k,
          part = Math.max(0, Math.min(1, full - i)),
          dash = s.linked ? [] : [3, 4];
        ink(col, 1, 0.35, dash);
        circle(x, y, r);
        ink(col, 2.4, 1, dash);
        if (part > 0) circle(x, y, r, 0, TAU * part);
      }
    }
    if (s.hold > 0) {
      ink(COL[s.taker], 3);
      circle(x, y, 10 * k, 0, TAU * s.hold);
    }
  };
  const edge = (s) => (s.own ? 10 + level(s) * 5 : 10);
  const nameStar = (s) => {
    const [x, y] = see(s.p);
    ink('#fff');
    label(s, s.name, x, y, edge(s) * see(s.p)[2]);
  };

  const drawFleet = (f) => {
    const col = COL[f.side],
      m = see(f.mid ?? f.pos);
    if (chosen.has(f) && f.way.length) {
      ink('#FFD92E', 1.5, 0.9, [5, 5]);
      let a = see(f.pos);
      for (const to of f.way) {
        const p = typeof to === 'object' ? add(W.stars[to.a].p, sub(W.stars[to.b].p, W.stars[to.a].p), to.s / long(to.a, to.b)) : W.stars[to].p,
          b = see(p);
        line(a, b);
        a = b;
      }
    }
    let low = 0,
      reach = 0;
    for (const s of f.ships) {
      if (!s.pos) continue;
      const [x, y, k] = see(s.pos),
        r = (s.lead ? 5 : 2.5) * k * Math.max(0.8, Math.min(1.25, size / 13));
      low = Math.max(low, y + r - m[1]);
      reach = Math.max(reach, Math.abs(x - m[0]) + r);
      ink(col, 1.3);
      g.beginPath();
      if (s.lead) {
        // a lead is a diamond, and its outline is how much it has left
        g.moveTo(x, y - r * 1.5);
        g.lineTo(x + r * 1.2, y);
        g.lineTo(x, y + r * 1.5);
        g.lineTo(x - r * 1.2, y);
        g.closePath();
      } else g.arc(x, y, r, 0, TAU);
      if (f.side === 'us') g.fill();
      else {
        g.fillStyle = '#000';
        g.fill();
        g.stroke();
      }
      if (s.lead && s.hp < s.max) {
        ink('#fff', 1.6);
        circle(x, y, r * 1.5 + 4, 0, (TAU * s.hp) / s.max);
      }
    }
    if (!f.lead) return;
    f.box = [m, reach, low];
    if (chosen.has(f)) {
      ink('#FFD92E', 1.6, 1, [4, 4]);
      circle(m[0], m[1], reach + 7);
    }
    if (crossed(f)) {
      ink('#FFD92E', 2);
      circle(m[0], m[1], reach + 12);
    }
  };
  const nameFleet = (f) => {
    const [m, reach, low] = f.box;
    ink(COL[f.side]);
    label(f, `${f.name} ${f.ships.length - 1}`, m[0], m[1], reach, low);
  };

  const draw = () => {
    g.globalAlpha = 1;
    g.clearRect(0, 0, wide, high);
    g.font = "700 15px Lekton, 'Lucida Console', monospace";
    for (const [a, b] of W.links) {
      const [s, t] = [W.stars[a], W.stars[b]],
        same = s.own && s.own === t.own,
        cut = same && !(s.linked && t.linked);
      ink(same ? COL[s.own] : '#fff', same ? 1.6 : 1, same ? 0.9 : 0.4, cut ? [3, 5] : []);
      line(see(s.p), see(t.p));
    }
    for (const s of W.stars) drawStar(s);
    taken = [];
    for (const f of W.fleets) {
      f.box = null;
      drawFleet(f);
      if (f.box) taken.push([f.box[0][0] - f.box[1], f.box[0][1] - f.box[2], f.box[1] * 2, f.box[2] * 2]);
    }
    for (const s of W.stars) {
      const [x, y] = see(s.p);
      taken.push([x - 8, y - 8, 16, 16]);
    }
    for (const s of W.shots) {
      ink(COL[s.side], 1.1, 0.85);
      line(see(s.a ?? s.b), see(s.b));
    }
    for (const b of W.bursts) {
      const [x, y] = see(b.p),
        n = b.big ? 12 : 5,
        r = (b.big ? 40 : 11) * (0.3 + b.t * 2);
      ink(COL[b.side], 1.4, Math.max(0, 1 - b.t / 0.55));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + 0.3;
        line([x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55], [x + Math.cos(a) * r, y + Math.sin(a) * r]);
      }
    }
    for (const f of W.fleets) if (f.box) nameFleet(f);
    for (const s of W.stars) nameStar(s);
    // where the next click would send the fleets selected
    if (hover && chosen.size) {
      const t = target(...hover);
      if (t && !(t.fleet && t.fleet.side === 'us')) {
        ink('#FFD92E', 1.5, 0.9);
        circle(t.x, t.y, 27);
      }
    }
    g.globalAlpha = 1;
  };

  // ---------- orders
  const mine = () => W.fleets.filter((f) => f.side === 'us' && f.lead);
  const target = (x, y) => {
    let best = null,
      d = 24;
    for (const s of W.stars) {
      const [a, b] = see(s.p),
        e = Math.hypot(a - x, b - y);
      if (e < d) [best, d] = [{ star: s, x: a, y: b }, e];
    }
    for (const f of W.fleets) {
      if (!f.lead) continue;
      const [a, b] = see(f.mid ?? f.pos),
        e = Math.hypot(a - x, b - y) - 4;
      if (e < d) [best, d] = [{ fleet: f, x: a, y: b }, e];
    }
    if (best) return best;
    d = 12;
    for (const [a, b, L] of W.links) {
      const [p, q] = [see(W.stars[a].p), see(W.stars[b].p)],
        v = [q[0] - p[0], q[1] - p[1]],
        t = ((x - p[0]) * v[0] + (y - p[1]) * v[1]) / (v[0] ** 2 + v[1] ** 2);
      if (t < 0.12 || t > 0.88) continue;
      const e = Math.hypot(p[0] + v[0] * t - x, p[1] + v[1] * t - y);
      if (e < d) [best, d] = [{ link: { a, b, s: L * t }, x: p[0] + v[0] * t, y: p[1] + v[1] * t }, e];
    }
    return best;
  };
  const tap = (x, y, more) => {
    const t = target(x, y),
      f = t?.fleet;
    if (!t) chosen.clear();
    else if (f?.side === 'us') {
      if (more) chosen.has(f) ? chosen.delete(f) : chosen.add(f);
      else chosen = new Set(chosen.has(f) && chosen.size === 1 ? [] : [f]);
    } else if (chosen.size) send([...chosen], t.star ? t.star.i : f ? spot(f) : t.link);
  };
  let press = null;
  canvas.addEventListener('pointerdown', (e) => {
    press = { x: e.offsetX, y: e.offsetY, yaw, tilt, slide, pan: e.button === 2, moved: false };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    hover = e.pointerType === 'mouse' ? [e.offsetX, e.offsetY] : null;
    if (!press) return;
    const [dx, dy] = [e.offsetX - press.x, e.offsetY - press.y];
    if (Math.hypot(dx, dy) > 6) press.moved = true;
    if (press.moved && press.pan) slide = [press.slide[0] + dx, press.slide[1] + dy];
    else if (press.moved) {
      yaw = press.yaw + dx * 0.008;
      tilt = Math.max(-0.2, Math.min(1.45, press.tilt + dy * 0.006));
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (press && !press.moved && !press.pan) tap(e.offsetX, e.offsetY, e.shiftKey);
    press = null;
    bars();
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const was = near,
        at = [e.offsetX - wide / 2, e.offsetY - high / 2];
      near = Math.max(0.6, Math.min(4, near * Math.exp(-e.deltaY * 0.0012)));
      slide = slide.map((s, i) => at[i] - ((at[i] - s) * near) / was);
    },
    { passive: false },
  );
  canvas.addEventListener('pointercancel', () => (press = null));
  canvas.addEventListener('pointerleave', () => (hover = null));

  // ---------- the buttons round it
  const button = (label, pressed, act) => ({ label, pressed, act });
  let shown = '';
  // buttons are only made anew when something about them has changed, so that a click is never lost
  const fill = (el, list) => {
    if (el.querySelectorAll('button').length !== list.length) {
      for (const b of el.querySelectorAll('button')) b.remove();
      el.append(...list.map(() => Object.assign(document.createElement('button'), { type: 'button' })));
    }
    const all = el.querySelectorAll('button');
    list.forEach((o, i) => {
      const b = all[i];
      if (b.textContent !== o.label) b.textContent = o.label;
      if (o.pressed !== undefined) b.setAttribute('aria-pressed', String(o.pressed));
      else b.removeAttribute('aria-pressed');
      b.onclick = () => {
        o.act();
        bars();
      };
    });
  };
  const bars = () => {
    for (const f of chosen) if (!W.fleets.includes(f)) chosen.delete(f);
    const l = mine();
    fill($('fleets'), [
      ...l.map((f) => button(`${f.name} ${f.ships.length - 1}`, chosen.has(f), () => (chosen.has(f) ? chosen.delete(f) : chosen.add(f)))),
      ...(l.length > 1 ? [button('All', undefined, () => (chosen = new Set(l)))] : []),
    ]);
    $('flow').hidden = !!fight.fixed;
    fill(
      $('flow'),
      Object.entries(FLOWS).map(([k, name]) => button(name, W.flow === k, () => (W.flow = flowing = k))),
    );
    const say = [
      fight.fixed ? '' : `Small ships ${count('us')} of ${room('us')}`,
      ...W.due.filter((d) => d.side === 'us').map((d) => `${d.name} is back in ${Math.ceil(d.t)} s`),
    ].join('\n');
    if (say !== shown) $('side').textContent = shown = say;

    $('over').hidden = !W.over;
    if (W.over) $('result').textContent = W.over === 'won' ? 'You won' : 'You lost';
    $('pause').setAttribute('aria-pressed', String(paused));
    $('fast').setAttribute('aria-pressed', String(fast));
  };

  const restart = () => {
    begin(fight);
    W.flow = flowing;
    chosen = new Set(mine().slice(0, 1));
    fit();
    bars();
  };
  const open = () => {
    fight = FIGHTS.find((i) => i.id === location.hash.slice(1)) ?? FIGHTS[0];
    yaw = 0;
    tilt = 0.42;
    near = 1;
    slide = [0, 0];
    $('name').textContent = fight.name;
    $('idea').textContent = fight.idea;
    $('try').textContent = fight.try;
    $('jump').value = fight.id;
    for (const a of $('list').querySelectorAll('a')) a.toggleAttribute('aria-current', a.hash === '#' + fight.id);
    restart();
  };
  for (const i of FIGHTS) {
    $('list').append(Object.assign(document.createElement('a'), { href: '#' + i.id, textContent: i.name }));
    $('jump').append(new Option(i.name, i.id));
  }
  $('jump').onchange = () => (location.hash = $('jump').value);
  $('again').onclick = $('again2').onclick = restart;
  $('pause').onclick = () => {
    paused = !paused;
    bars();
  };
  $('fast').onclick = () => {
    fast = !fast;
    bars();
  };
  addEventListener('hashchange', open);
  addEventListener('keydown', (e) => {
    if (e.target.matches?.('button, select, a')) return;
    if (e.key === ' ') {
      e.preventDefault();
      $('pause').click();
    } else if (/^[1-9]$/.test(e.key) && mine()[e.key - 1]) {
      chosen = new Set([mine()[e.key - 1]]);
      bars();
    }
  });
  const watch = new ResizeObserver(fit);
  open();
  watch.observe(canvas);

  let last = performance.now(),
    drawn = 0;
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!paused) for (let i = 0; i < (fast ? 2 : 1); i++) step(dt);
    draw();
    if (now - drawn > 150) {
      drawn = now;
      bars();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
