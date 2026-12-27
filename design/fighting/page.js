// ---------- the page round the map: which war is on, orders, and buttons
{
  const $ = (id) => document.getElementById(id),
    PAGES = [
      { ...BATTLE, view: systemView() },
      { ...SECTOR, view: sectorView },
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
    if (t && !view.hold && t.fleet?.side !== 'us') {
      ink(COL.order, 1.5, 0.9);
      circle(t.x, t.y, t.star || t.fleet ? 27 : 8);
    }
    g.globalAlpha = 1;
  };

  // ---------- the mouse. Left turns the view and gives orders, right moves it, and the wheel zooms
  const tap = (x, y, more) => {
    const t = view.target(x, y, chosen),
      f = t?.fleet;
    if (!t) view.busy?.() || chosen.clear();
    else if (f?.side === 'us') {
      if (more) chosen.has(f) ? chosen.delete(f) : chosen.add(f);
      else chosen = new Set(chosen.has(f) && chosen.size === 1 ? [] : [f]);
    } else if (chosen.size && view.send([...chosen], t) === true) chosen.clear();
  };
  let press = null,
    waiting = 0;
  canvas.addEventListener('pointerdown', (e) => {
    press = { x: e.offsetX, y: e.offsetY, ...eye, at: [e.offsetX, e.offsetY], pan: e.button === 2, moved: false };
    press.aim = !!view.hold && !press.pan && chosen.size > 0 && !!view.hold(e.offsetX, e.offsetY, [...chosen]);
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
    if (did === true) chosen.clear();
    else if (did === 'click' && press && !press.moved && !press.pan) {
      // where a double-click goes somewhere, a click waits a moment to be sure that it is only one
      const { offsetX: x, offsetY: y, shiftKey } = e;
      clearTimeout(waiting);
      if (view.fly && chosen.size && !view.shapes?.() && view.target(x, y, chosen)?.fleet?.side !== 'us') waiting = setTimeout(() => (tap(x, y, shiftKey), bars()), 230);
      else tap(x, y, shiftKey);
    }
    press = null;
    bars();
  });
  canvas.addEventListener('dblclick', (e) => {
    clearTimeout(waiting);
    const t = !(chosen.size && view.shapes?.()) && view.target(e.offsetX, e.offsetY, chosen);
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
      const { name, on, set, off, main } = list[i];
      b.disabled = !!off;
      b.title = off || '';
      b.classList.toggle('main', !!main);
      if (b.textContent !== name) b.textContent = name;
      if (on === undefined) b.removeAttribute('aria-pressed');
      else b.setAttribute('aria-pressed', String(on));
      b.onclick = (e) => {
        if (set() === 'restart') restart();
        bars();
        // after a click the keys are for the map again
        if (e.detail) b.blur();
      };
    });
  };
  let shown = '';
  const bars = () => {
    const l = view.leads();
    for (const f of chosen) if (!l.includes(f)) chosen.delete(f);
    fill($('fleets'), [
      ...l.map((f) => ({ name: `${f.name} ${f.ships.length - 1}`, on: chosen.has(f), set: () => (chosen.has(f) ? chosen.delete(f) : chosen.add(f)) })),
      ...(l.length > 1 ? [{ name: 'All', set: () => (chosen = new Set(l)) }] : []),
    ]);
    const acts = view.acts(chosen);
    // the row keeps its place when it is empty, so that the map does not change size under the pointer
    $('acts').hidden = !acts.length && !view.deep;
    $('word').textContent = view.word ?? '';
    fill($('acts'), acts);
    const when = view.when?.(chosen);
    $('when').hidden = !when;
    if (when) {
      $('later').max = when.most;
      if (document.activeElement !== $('later') || !when.held) $('later').value = when.value;
      $('later').oninput = () => {
        when.set(+$('later').value);
        bars();
      };
      $('then').textContent = when.name;
    }
    $('ways').hidden = !view.ways;
    fill($('ways'), view.ways?.() ?? []);
    if (view.try && $('try').textContent !== view.try()) $('try').textContent = view.try();
    $('looks').hidden = !view.looks;
    fill($('looks'), view.looks?.() ?? []);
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
    view = page.view;
    Object.assign(eye, { yaw: 0, tilt: view.tilt, near: 1, slide: [0, 0], deep: false, far: 70 });
    $('name').textContent = page.name;
    $('idea').textContent = page.idea;
    $('try').textContent = page.try;
    $('jump').value = page.id;
    for (const a of $('list').querySelectorAll('a')) a.toggleAttribute('aria-current', a.hash === '#' + page.id);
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
    if (e.target.matches?.('button, select, a')) return;
    const l = view.leads();
    if (e.key === 'Escape') view.back?.() ? bars() : chosen.size && view.deep ? (chosen.clear(), bars()) : view.out?.();
    else if (e.key === 'Enter' && view.confirm?.()) {
      chosen.clear();
      bars();
    } else if (['Backspace', 'Delete'].includes(e.key) && view.erase) {
      e.preventDefault();
      view.erase();
      bars();
    } else if (e.key === 'f' && chosen.size) view.fly?.({ fleet: [...chosen][0] });
    else if (e.key === ' ') {
      e.preventDefault();
      $('pause').click();
    } else if (/^[1-9]$/.test(e.key) && l[e.key - 1]) {
      chosen = new Set([l[e.key - 1]]);
      bars();
    }
  });
  show();
  new ResizeObserver(frame).observe(canvas);

  let last = performance.now(),
    drawn = 0;
  const tick = (now) => {
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); // the first frame can be older than the page
    last = now;
    if (!paused) for (let i = 0; i < (fast ? 2 : 1); i++) view.step(dt, chosen);
    view.glide?.(dt);
    draw();
    if (now - drawn > 150) {
      drawn = now;
      bars();
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
