// ---------- the page round the map: which war is on, orders, and buttons
{
  const $ = (id) => document.getElementById(id),
    PAGES = [
      { ...BATTLE, view: systemView() },
      { ...SECTOR, view: sectorView },
      { ...LOOK },
    ];
  let view,
    chosen = new Set(), // the leads selected
    paused = false,
    fast = false,
    hover = null;

  const frame = () => fit(view.points());
  const draw = () => {
    g.globalAlpha = 1;
    g.clearRect(0, 0, eye.wide, eye.high);
    g.font = "700 15px Lekton, 'Lucida Console', monospace";
    taken = [];
    view.draw(chosen, hover);
    // where the next click would send the leads selected
    const t = hover && chosen.size && view.target(...hover, chosen);
    canvas.style.cursor = t && (t.fleet || t.body || t.star || t.sync || t.to?.link) ? 'pointer' : '';
    if (t && !view.hold && t.fleet?.side !== 'us') {
      ink(COL.order, 1.5, 0.9);
      circle(t.x, t.y, t.r ?? (t.star || t.fleet ? 27 : 8));
    }
    g.globalAlpha = 1;
    place();
  };

  // ---------- the window with the order: a sentence, and what the word you are on could be
  const ball = $('ball'),
    pen = ball.getContext('2d');
  // the same buttons for as long as there are as many, so that a click is never lost
  const buttons = (el, list, make, each) => {
    if (el.children.length !== list.length || list.some((x, i) => el.children[i].localName !== make(x).localName)) el.replaceChildren(...list.map(make));
    list.forEach((x, i) => each(el.children[i], x));
  };
  const say = (el, text) => el.textContent !== text && (el.textContent = text);
  const element = (tag, ...kids) => {
    const e = document.createElement(tag);
    e.append(...kids);
    return e;
  };
  // after a click the keys are for the map again
  const clicked = (b, e, act) => {
    act();
    bars();
    if (e.detail) b.blur();
  };
  const place = () => {
    const o = view.order?.() ?? null;
    $('order').hidden = !o;
    if (!o) return;
    buttons(
      $('words'),
      o.words,
      (w) => element(w.set ? 'button' : 'span'),
      (b, w) => {
        say(b, w.text);
        b.classList.toggle('ask', !!w.ask);
        if (w.set) b.onclick = (e) => clicked(b, e, w.set);
      },
    );
    say($('step'), o.step);
    say($('notes'), o.notes);
    $('sends').hidden = !o.back;
    $('send').hidden = !o.can;
    ball.hidden = !o.ball;
    buttons(
      $('rows'),
      o.rows,
      () => element('button', element('b'), element('span'), element('small')),
      (b, r) => {
        [r.name, r.time ?? '', r.note ?? ''].forEach((x, i) => say(b.children[i], x));
        b.disabled = !r.can;
        r.on === undefined ? b.removeAttribute('aria-pressed') : b.setAttribute('aria-pressed', String(r.on));
        b.onpointerenter = b.onfocus = () => r.point?.(true);
        b.onpointerleave = b.onblur = () => r.point?.(false);
        b.onclick = (e) => clicked(b, e, r.set);
      },
    );
    if (!o.ball) return;
    const d = Math.min(2, devicePixelRatio || 1),
      [w, h] = [ball.offsetWidth, ball.offsetHeight];
    if (ball.width !== w * d) [ball.width, ball.height] = [w * d, h * d];
    pen.setTransform(d, 0, 0, d, 0, 0);
    pen.clearRect(0, 0, w, h);
    pen.translate(w / 2, h / 2);
    pen.font = g.font;
    drawOn(pen, view.drawSides);
  };
  const onBall = (e) => [e.offsetX - ball.offsetWidth / 2, e.offsetY - ball.offsetHeight / 2];
  ball.onpointerdown = (e) => {
    ball.setPointerCapture(e.pointerId);
    view.grab(...onBall(e));
  };
  ball.onpointermove = (e) => view.twist?.(...onBall(e));
  ball.onpointerup = ball.onpointercancel = () => view.release();
  const leave = () => {
    if (!view.confirm?.()) return false;
    chosen.clear();
    bars();
    return true;
  };
  $('send').onclick = leave;
  $('back').onclick = (e) => clicked($('back'), e, view.back);

  // fleets that stay together are picked together
  const together = (f) => view.band?.(f) ?? [f],
    pick = (all) => {
      const on = all.every((f) => chosen.has(f));
      for (const f of all) on ? chosen.delete(f) : chosen.add(f);
    };

  // ---------- the mouse. Left turns the view and gives orders, right moves it, and the wheel zooms
  const tap = (x, y, more) => {
    const t = view.target(x, y, chosen),
      f = t?.fleet;
    if (!t) return view.making?.() || chosen.clear();
    if (view.making?.()) view.send([...chosen], t);
    else if (f?.side === 'us') {
      const all = together(f);
      if (more) pick(all);
      else chosen = new Set(chosen.has(f) && chosen.size === all.length ? [] : all);
    } else if (chosen.size) {
      acted = performance.now();
      view.send([...chosen], t);
    }
  };
  let acted = 0, // when a click last gave an order
    press = null,
    waiting = 0;
  canvas.addEventListener('pointerdown', (e) => {
    press = { x: e.offsetX, y: e.offsetY, ...eye, at: [e.offsetX, e.offsetY], pan: e.button === 2, moved: false };
    const t = view.hold && !press.pan && chosen.size && view.target(e.offsetX, e.offsetY, chosen);
    press.aim = !!t && !!view.hold(t, e.offsetX, e.offsetY);
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    hover = e.pointerType === 'mouse' ? [e.offsetX, e.offsetY] : null;
    if (!press) return;
    const [dx, dy] = [e.offsetX - press.x, e.offsetY - press.y];
    if (Math.hypot(dx, dy) > 6) press.moved = true;
    if (press.aim) {
      if (press.moved) view.swing(e.offsetX, e.offsetY, [...chosen]);
    } else if (press.moved && press.pan && view.pan) {
      view.pan(e.offsetX - press.at[0], e.offsetY - press.at[1]);
      press.at = [e.offsetX, e.offsetY];
    } else if (press.moved && press.pan) eye.slide = [press.slide[0] + dx, press.slide[1] + dy];
    else if (press.moved) {
      eye.yaw = press.yaw + dx * 0.008;
      eye.tilt = Math.max(-0.2, Math.min(1.5, press.tilt + dy * 0.006));
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    const did = press?.aim ? view.drop([...chosen], press.moved) : 'click';
    if (did === 'click' && press && !press.moved && !press.pan) {
      // where a double-click goes somewhere, a click waits a moment to be sure that it is only one
      const { offsetX: x, offsetY: y, shiftKey } = e;
      clearTimeout(waiting);
      if (view.fly && chosen.size && !view.picks() && view.target(x, y, chosen)?.fleet?.side !== 'us') waiting = setTimeout(() => (tap(x, y, shiftKey), bars()), 230);
      else tap(x, y, shiftKey);
    }
    press = null;
    bars();
  });
  canvas.addEventListener('dblclick', (e) => {
    clearTimeout(waiting);
    const t = performance.now() - acted > 500 && view.target(e.offsetX, e.offsetY, chosen);
    if (t) view.fly?.(t);
  });
  canvas.addEventListener('pointercancel', () => (press = null));
  canvas.addEventListener('pointerleave', () => (hover = null));
  $('field').addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      if (view.wheel) return view.wheel(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.003));
      const was = eye.near,
        at = [e.offsetX - eye.wide / 2, e.offsetY - eye.high / 2];
      eye.near = Math.max(0.6, Math.min(5, was * Math.exp(-e.deltaY * 0.0012)));
      eye.slide = eye.slide.map((s, i) => at[i] - ((at[i] - s) * eye.near) / was);
    },
    { passive: false },
  );

  // ---------- the buttons
  // they are only made anew when there are more or fewer of them, so that a click is never lost
  const fill = (el, list) => {
    if (el.querySelectorAll('button').length !== list.length) {
      for (const b of el.querySelectorAll('button')) b.remove();
      el.append(...list.map(() => Object.assign(document.createElement('button'), { type: 'button' })));
    }
    el.querySelectorAll('button').forEach((b, i) => {
      const { name, on, set } = list[i];
      if (b.textContent !== name) b.textContent = name;
      if (on === undefined) b.removeAttribute('aria-pressed');
      else b.setAttribute('aria-pressed', String(on));
      b.onclick = (e) => clicked(b, e, () => set() === 'restart' && restart());
    });
  };
  const bands = () => view.leads().map(together).filter((all, i, l) => l.findIndex((a) => a[0] === all[0]) === i);
  let shown = '';
  const bars = () => {
    const l = view.leads();
    for (const f of chosen) if (!l.includes(f)) chosen.delete(f);
    fill($('fleets'), [
      ...bands().map((all) => ({ name: all.map((f) => `${f.name} ${f.ships.length - 1}`).join(' + '), on: chosen.has(all[0]), set: () => pick(all) })),
      ...(l.length > 1 ? [{ name: 'All', set: () => (chosen = new Set(l)) }] : []),
    ]);
    const acts = view.acts(chosen);
    // the row keeps its place when it is empty, so that the map does not change size under the pointer
    $('acts').hidden = !acts.length && !view.deep;
    $('word').textContent = view.word ?? '';
    fill($('acts'), acts);
    $('looks').hidden = !view.looks;
    fill($('looks'), view.looks?.() ?? []);
    $('supply').hidden = !view.ways;
    fill($('supply'), view.ways?.() ?? []);
    $('middles').hidden = !view.ways;
    fill($('middles'), MIDDLES.map((m) => ({ name: m.name, on: m === MARKS.stop, set: () => void (MARKS.stop = m) })));
    fill($('colors'), COLOURS.map((c) => ({ name: c.name, on: c === colours, set: () => wear(c) })));
    const say = view.say().join('\n');
    if (say !== shown) $('side').textContent = shown = say;
    const over = view.over();
    $('over').hidden = !over;
    if (over) $('result').textContent = over === 'won' ? 'You won' : 'You lost';
    $('pause').setAttribute('aria-pressed', String(paused));
    $('fast').setAttribute('aria-pressed', String(fast));
  };

  const restart = () => {
    view.begin();
    chosen = new Set(view.deep ? [] : view.leads().slice(0, 1));
    frame();
    bars();
  };
  const show = () => {
    const page = PAGES.find((i) => i.id === location.hash.slice(1)) ?? PAGES[0];
    // the sheet has no fight on it, and the one you were in waits
    document.body.classList.toggle('reading', !page.view);
    $('sheet').hidden = !!page.view;
    $('field').hidden = !page.view;
    $('name').textContent = page.name;
    $('idea').textContent = page.idea;
    $('try').textContent = page.try;
    $('jump').value = page.id;
    for (const a of $('list').querySelectorAll('a')) a.toggleAttribute('aria-current', a.hash === '#' + page.id);
    if (!page.view) return sheet.show();
    if (view === page.view) return bars();
    view = page.view;
    Object.assign(eye, { yaw: 0, tilt: view.tilt, near: 1, slide: [0, 0], deep: false, far: 70 });
    restart();
  };
  for (const i of PAGES) {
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
  addEventListener('hashchange', show);
  addEventListener('keydown', (e) => {
    if ($('field').hidden) return;
    if (e.key !== 'Escape' && e.target.matches?.('button, select, a')) return;
    if (e.key === 'Escape') view.back?.() ? bars() : chosen.size && view.deep ? (chosen.clear(), bars()) : view.out?.();
    else if (e.key === 'Enter') leave();
    else if (e.key === 'f' && chosen.size) view.fly?.({ fleet: [...chosen][0] });
    else if (e.key === ' ') {
      e.preventDefault();
      $('pause').click();
    } else if (/^[1-9]$/.test(e.key) && bands()[e.key - 1]) {
      chosen = new Set(bands()[e.key - 1]);
      bars();
    }
  });
  show();
  document.fonts?.ready.then(() => $('sheet').hidden || sheet.show());
  new ResizeObserver(() => $('field').hidden || frame()).observe(canvas);
  new ResizeObserver(() => $('sheet').hidden || sheet.show()).observe(document.querySelector('main'));

  let last = performance.now(),
    drawn = 0;
  const tick = (now) => {
    requestAnimationFrame(tick); // first, so that an error in one frame does not stop the game
    if ($('field').hidden) return void (last = now);
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); // the first frame can be older than the page
    last = now;
    if (!paused) for (let i = 0; i < (fast ? 2 : 1); i++) view.step(dt, chosen);
    view.glide?.(dt);
    draw();
    if (now - drawn > 150) {
      drawn = now;
      bars();
    }
  };
  requestAnimationFrame(tick);
}
