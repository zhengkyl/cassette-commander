// ---------- drawing the war and giving orders
{
  const $ = (id) => document.getElementById(id),
    canvas = $('map'),
    g = canvas.getContext('2d'),
    TAU = Math.PI * 2,
    COL = { us: '#00F5A0', them: '#FF1230', '': '#FFFFFF' },
    NOUN = { small: 'small', line: 'line', big: 'big', guns: 'guns', mines: 'mines', shield: 'shield' };
  let idea,
    on = true, // whether the idea's rules are
    mixed = [], // the rules ticked in the sandbox
    chosen = new Set(), // the fleets selected
    site = null, // the star selected
    mode = '', // what the next click on a star does, if not move
    paused = false,
    fast = false,
    yaw = 0,
    tilt = 0.42,
    size = 12,
    mid = [0, 0, 0],
    wide = 0,
    high = 0,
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
    return [wide / 2 + x * k * size, high / 2 - y * k * size, k];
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

  const drawStar = (s) => {
    const [x, y, k] = see(s.p),
      col = COL[s.own];
    ink('#fff');
    g.beginPath();
    g.arc(x, y, 3.2 * k, 0, TAU);
    g.fill();
    ink(col, s.own ? 2 : 1, s.own ? 1 : 0.5);
    circle(x, y, 10 * k);
    if (s.home) circle(x, y, 14 * k);
    if (s.hold > 0) {
      ink(COL[s.taker], 3);
      circle(x, y, 10 * k, 0, TAU * s.hold);
    }
    if (W.rules.grow && s.own && s.make > 0) {
      ink(col, 2.5, 1, [3, 3]);
      circle(x, y, 18 * k, 0, TAU * s.make);
    }
    if (s.fort) {
      const full = s.fort.hp / s.fort.max,
        c = COL[s.fort.side];
      if (s.fort.kind === 'guns') {
        ink(c, 2.5);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU;
          line([x + Math.cos(a) * 17, y + Math.sin(a) * 17], [x + Math.cos(a) * 24, y + Math.sin(a) * 24]);
        }
        circle(x, y, 28, 0, TAU * full);
      } else if (s.fort.kind === 'mines') {
        ink(c);
        for (let i = 0; i < s.fort.hp; i++) {
          const a = i * 2.4,
            r = 18 + (i % 3) * 7;
          g.fillRect(x + Math.cos(a) * r - 1.5, y + Math.sin(a) * r - 1.5, 3, 3);
        }
      } else {
        ink('#8CD2FF', 1 + 4 * full);
        circle(x, y, 27);
      }
    }
    if (s === site) {
      ink('#fff', 1.5);
      const r = 20;
      for (const [i, j] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        g.beginPath();
        g.moveTo(x + i * r, y + j * (r - 6));
        g.lineTo(x + i * r, y + j * r);
        g.lineTo(x + i * (r - 6), y + j * r);
        g.stroke();
      }
    }
  };
  const nameStar = (s) => {
    const [x, y] = see(s.p);
    ink('#fff');
    label(s, s.name, x, y, s.fort ? 28 : s.home ? 14 : 10);
  };

  const drawFleet = (f) => {
    const col = COL[f.side],
      hidden = W.rules.fog && !f.seen,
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
    if (hidden) {
      ink(col, 2);
      circle(m[0], m[1], 9);
      text('?', m[0], m[1] + 5, 'center');
      return;
    }
    let low = m[1],
      reach = 0;
    for (const s of f.ships) {
      if (!s.pos) continue;
      const [x, y, k] = see(s.pos),
        r = KIND[s.kind].size * k * Math.max(0.8, Math.min(1.25, size / 13));
      low = Math.max(low, y + r);
      reach = Math.max(reach, Math.abs(x - m[0]) + r);
      if (f.charge > 0 || (W.rules.run && f.run > 5)) {
        ink(col, 1, 0.7);
        const tail = see(add(s.pos, f.from ?? [0, 0, 0], Math.min(2.4, f.run / 9 + f.charge)));
        line([x, y], tail);
      }
      ink(col, 1.3, f.rout ? 0.5 : 1);
      if (f.cargo) {
        g.strokeRect(x - 3.5, y - 3.5, 7, 7);
        continue;
      }
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      if (f.side === 'us') g.fill();
      else {
        g.fillStyle = '#000';
        g.fill();
        g.stroke();
      }
      if (s.lead) {
        ink('#fff', 1.6);
        circle(x, y, r + 4);
      }
    }
    if (f.cargo) return;
    if (chosen.has(f)) {
      ink('#FFD92E', 1.6, 1, [4, 4]);
      circle(m[0], m[1], reach + 7);
    }
    ink(col, 1, f.rout ? 0.6 : 1);
    f.box = [m, reach, low - m[1]];
    const bar = W.rules.tired ? 1 - f.tired : W.rules.nerve ? Math.max(0, f.nerve) : null;
    if (bar !== null) {
      ink('#fff', 1, 0.35);
      line([m[0] - 24, low + 6], [m[0] + 24, low + 6]);
      ink(bar < 0.35 ? '#FF5A00' : '#fff', 3);
      line([m[0] - 24, low + 6], [m[0] - 24 + 48 * bar, low + 6]);
    }
    if (W.rules.missiles) {
      ink(col);
      for (let i = 0; i < Math.floor(f.salvos); i++) g.fillRect(m[0] - 9 + i * 7, low + 4, 4, 7);
    }
    if (crossed(f)) {
      ink('#FFD92E', 2);
      circle(m[0], m[1], reach + 12);
    }
  };

  const nameFleet = (f) => {
    const [m, reach, low] = f.box,
      bar = W.rules.tired || W.rules.nerve || W.rules.missiles;
    ink(COL[f.side], 1, f.rout ? 0.6 : 1);
    label(f, f.name === 'New ships' ? `${f.ships.length}` : `${f.name} ${f.ships.length}`, m[0], m[1], reach, low + (bar ? 12 : 0));
  };

  const draw = () => {
    g.globalAlpha = 1;
    g.clearRect(0, 0, wide, high);
    g.font = "700 15px Lekton, 'Lucida Console', monospace";
    for (const [a, b] of W.links) {
      const [s, t] = [W.stars[a], W.stars[b]],
        same = s.own && s.own === t.own;
      ink(same ? COL[s.own] : '#fff', same ? 1.6 : 1, same ? 0.9 : 0.4);
      line(see(s.p), see(t.p));
    }
    for (const s of W.stars) drawStar(s);
    for (const h of W.hulks) {
      const [x, y] = see(h.p);
      ink(h.side ? COL[h.side] : '#a8a8a8', 1.2);
      line([x - 3, y - 3], [x + 3, y + 3]);
      line([x - 3, y + 3], [x + 3, y - 3]);
    }
    taken = [];
    for (const f of W.fleets) {
      f.box = null;
      drawFleet(f);
      if (f.box) taken.push([f.box[0][0] - f.box[1], f.box[0][1] - f.box[2], f.box[1] * 2, f.box[2] * 2 + (W.rules.tired || W.rules.nerve || W.rules.missiles ? 10 : 0)]);
    }
    for (const s of W.stars) {
      const [x, y] = see(s.p);
      taken.push([x - 8, y - 8, 16, 16]);
    }
    for (const s of W.shots) {
      ink(COL[s.side], 1.1, 0.85);
      line(see(s.a ?? s.b), see(s.b));
    }
    for (const m of W.salvos) {
      if (!m.p) continue;
      const [x, y] = see(m.p);
      ink(COL[m.side]);
      for (let i = 0; i < m.n; i++) g.fillRect(x + Math.cos(i * 2.4) * (3 + i), y + Math.sin(i * 2.4) * (3 + i), 2.5, 2.5);
    }
    for (const b of W.bursts) {
      const [x, y] = see(b.p),
        n = b.huge ? 16 : b.big ? 10 : 5,
        r = (b.huge ? 60 : b.big ? 34 : 11) * (0.3 + b.t * (b.huge ? 1 : 2));
      ink(b.huge ? '#FFD92E' : COL[b.side], 1.4, Math.max(0, 1 - b.t / (b.huge ? 1.2 : 0.5)));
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
        ink(mode ? '#FFD92E' : '#fff', 1.5, 0.9);
        circle(t.x, t.y, 20);
      }
    }
    g.globalAlpha = 1;
  };

  // ---------- orders
  const mine = () => W.fleets.filter((f) => f.side === 'us' && !f.cargo);
  const target = (x, y) => {
    let best = null,
      d = 24;
    for (const s of W.stars) {
      const [a, b] = see(s.p),
        e = Math.hypot(a - x, b - y);
      if (e < d) [best, d] = [{ star: s, x: a, y: b }, e];
    }
    for (const f of W.fleets) {
      if (f.cargo) continue;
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
  const place = (f) => (f.at !== null ? f.at : { a: f.seg[0], b: f.seg[1], s: f.s });
  const tap = (x, y) => {
    const t = target(x, y);
    for (const f of chosen) if (!W.fleets.includes(f)) chosen.delete(f);
    if (!t) {
      chosen.clear();
      site = null;
      mode = '';
      return;
    }
    if (mode && (t.star || t.fleet?.at != null)) {
      const to = t.star?.i ?? t.fleet.at;
      if (mode === 'sting') sting('us', to);
      else for (const f of chosen) launch(f, to);
      mode = '';
      return;
    }
    if (t.fleet?.side === 'us') {
      const only = chosen.has(t.fleet) && chosen.size === 1;
      chosen = new Set(only ? [] : [t.fleet]);
      site = null;
      return;
    }
    if (chosen.size) {
      const to = t.star ? t.star.i : t.fleet ? place(t.fleet) : t.link;
      for (const f of chosen) if (!f.rout) send(f, to);
      return;
    }
    if (t.star) site = t.star;
  };
  let press = null;
  canvas.addEventListener('pointerdown', (e) => {
    press = { x: e.offsetX, y: e.offsetY, yaw, tilt, moved: false };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    hover = e.pointerType === 'mouse' ? [e.offsetX, e.offsetY] : null;
    if (!press) return;
    const [dx, dy] = [e.offsetX - press.x, e.offsetY - press.y];
    if (Math.hypot(dx, dy) > 6) press.moved = true;
    if (press.moved) {
      yaw = press.yaw + dx * 0.008;
      tilt = Math.max(-0.2, Math.min(1.45, press.tilt + dy * 0.006));
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (press && !press.moved) tap(e.offsetX, e.offsetY);
    press = null;
    bars();
  });
  canvas.addEventListener('pointercancel', () => (press = null));
  canvas.addEventListener('pointerleave', () => (hover = null));

  // ---------- the buttons round it
  const POWER = { C: 'Claws, hit harder', L: 'Legs, fly faster', B: 'Back, repairs', H: 'Head, builds faster', T: 'Tail, stings' };
  const button = (label, pressed, off, act) => ({ label, pressed, off, act });
  let shown = '';
  // buttons are only made anew when something about them has changed, so that a click is never lost
  const fill = (el, list) => {
    const was = [...el.children];
    if (was.length !== list.length) {
      el.replaceChildren(...list.map(() => Object.assign(document.createElement('button'), { type: 'button' })));
    }
    list.forEach((o, i) => {
      const b = el.children[i];
      if (b.textContent !== o.label) b.textContent = o.label;
      if (o.pressed !== undefined) b.setAttribute('aria-pressed', String(o.pressed));
      else b.removeAttribute('aria-pressed');
      b.disabled = !!o.off;
      b.onclick = () => {
        o.act();
        bars();
      };
    });
  };
  const bars = () => {
    for (const f of chosen) if (!W.fleets.includes(f)) chosen.delete(f);
    const l = mine(),
      sel = [...chosen];
    fill($('fleets'), [
      ...l.map((f) =>
        button(`${f.name} ${f.ships.length}${f.rout ? ', running' : ''}`, chosen.has(f), false, () => {
          if (chosen.has(f)) chosen.delete(f);
          else chosen.add(f);
          site = null;
        }),
      ),
      ...(l.length > 1 ? [button('All', undefined, false, () => (chosen = new Set(l)))] : []),
    ]);
    const acts = [];
    if (W.rules.lead)
      acts.push(
        button('Aim at the lead', sel.length > 0 && sel.every((f) => f.aim), !sel.length, () => {
          const to = !sel.every((f) => f.aim);
          for (const f of sel) f.aim = to;
        }),
      );
    if (W.rules.missiles)
      acts.push(button('Missiles', mode === 'missiles', !sel.some((f) => f.salvos >= 1 && f.at !== null), () => (mode = mode === 'missiles' ? '' : 'missiles')));
    if (W.rules.fog) acts.push(button('Send a decoy', undefined, !sel.some((f) => f.at !== null && !f.fake) || l.some((f) => f.fake), () => {
      const d = decoy(sel.find((f) => f.at !== null && !f.fake));
      if (d) chosen = new Set([d]);
    }));
    if (W.rules.parts) {
      const ready = holds('us', 'T') && W.sting.us <= 0;
      acts.push(button(holds('us', 'T') && W.sting.us > 0 ? `Sting in ${Math.ceil(W.sting.us)} s` : 'Sting', mode === 'sting', !ready, () => (mode = mode === 'sting' ? '' : 'sting')));
    }
    if (W.rules.spend)
      for (const what of Object.keys(PRICE)) {
        const off = !site || site.own !== 'us' || W.ore.us < PRICE[what] || (FORT[what] && site.fort);
        acts.push(button(`${NOUN[what]} ${PRICE[what]}`, undefined, off, () => build(site, what)));
      }
    const whole = sel.length === 1 && sel[0].at !== null && sel[0].ships.length > 3 && !sel[0].fake && !sel[0].rout && !foes(sel[0]).length;
    acts.push(button('Split', undefined, !whole, () => halve(sel[0])));
    fill($('acts'), acts);

    const lines = [];
    if (W.rules.spend || W.rules.convoys) lines.push(`Ore ${Math.floor(W.ore.us)}` + (W.rules.spend ? (site?.own === 'us' ? `, building at ${site.name}` : ', click a star of yours to build') : ''));
    if (W.idea.goal) lines.push(`Stars ${W.stars.filter((s) => s.own === 'us').length} to ${W.stars.filter((s) => s.own === 'them').length}, first to ${W.idea.goal}`);
    if (W.rules.parts)
      for (const [k, what] of Object.entries(POWER)) {
        const all = W.stars.filter((s) => s.name[0] === k),
          us = all.filter((s) => s.own === 'us').length,
          them = all.filter((s) => s.own === 'them').length;
        if (all.length) lines.push(`${what}: ${holds('us', k) ? 'yours' : holds('them', k) ? 'theirs' : `${us} of ${all.length}` + (them ? `, they have ${them}` : '')}`);
      }
    if (mode) lines.push(mode === 'sting' ? 'Click a star to sting' : 'Click a neighbouring star');
    const say = lines.join('\n');
    if (say !== shown) $('side').textContent = shown = say;

    $('over').hidden = !W.over;
    if (W.over) $('result').textContent = W.over === 'won' ? 'You won' : 'You lost';
    $('pause').setAttribute('aria-pressed', String(paused));
    $('fast').setAttribute('aria-pressed', String(fast));
    $('rule').setAttribute('aria-pressed', String(on));
    $('rule').textContent = on ? 'Idea on' : 'Idea off, as it is now';
    $('rule').hidden = !!idea.mix;
  };

  const restart = () => {
    const rules = idea.mix ? mixed : on ? idea.rules : idea.rules.slice(1).filter((r) => r === 'sizes' && idea.id !== 'defences');
    begin(idea, rules);
    // a defence that is not there cannot be compared, so without the idea the stars are bare
    if (!on && !idea.mix) for (const s of W.stars) if (idea.id === 'defences') s.fort = null;
    idea.start?.();
    const first = mine()[0];
    chosen = new Set(first && !W.rules.spend ? [first] : []);
    site = W.rules.spend ? home('us') : null;
    mode = '';
    fit();
    bars();
  };
  const open = () => {
    idea = IDEAS.find((i) => i.id === location.hash.slice(1)) ?? IDEAS[0];
    on = true;
    yaw = 0;
    tilt = 0.42;
    mixed = [...idea.rules];
    $('name').textContent = idea.name;
    $('idea').textContent = idea.idea;
    $('try').textContent = idea.try;
    $('catch').textContent = 'The catch: ' + idea.catch[0].toLowerCase() + idea.catch.slice(1);
    $('jump').value = idea.id;
    for (const a of $('list').querySelectorAll('a')) a.toggleAttribute('aria-current', a.hash === '#' + idea.id);
    $('rules').hidden = !idea.mix;
    ticks();
    restart();
  };
  const ticks = () =>
    fill(
      $('rules'),
      idea.mix
        ? Object.entries(RULES).map(([r, name]) =>
            button(name, mixed.includes(r), false, () => {
              mixed = mixed.includes(r) ? mixed.filter((x) => x !== r) : [...mixed, r];
              ticks();
              restart();
            }),
          )
        : [],
    );

  let group;
  for (const i of IDEAS) {
    if (i.group !== group) {
      $('list').append(Object.assign(document.createElement('h2'), { textContent: i.group }));
      $('jump').append(Object.assign(document.createElement('optgroup'), { label: i.group }));
      group = i.group;
    }
    $('list').append(Object.assign(document.createElement('a'), { href: '#' + i.id, textContent: i.name }));
    $('jump').lastChild.append(new Option(i.name, i.id));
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
  $('rule').onclick = () => {
    on = !on;
    restart();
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
