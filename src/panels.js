// ---------- panels
const SPEED = [
    ['Pause', 0],
    ['100×', 100],
    ['1k×', 1e3],
    ['10k×', 1e4],
    ['100k×', 1e5],
    ['1M×', 1e6],
  ],
  SLOW = 2;
const TURTLE =
  '<svg viewBox="0 0 22 14" aria-hidden="true"><path d="M3 10C3 5 6 2 10 2s7 3 7 8zM17 8l2-2h2v3l-4 1M5 10v3M14 10v3M3 10H1M7 10l1-4h4l1 4M8 6L7 3M12 6l1-3"/></svg>';
$('spd').innerHTML =
  SPEED.map(([n], i) => `<button type="button" data-i="${i}">${n}</button>`).join('') +
  `<button type="button" id="turtle" aria-label="Slow down for battles" title="Slow down for battles">${TURTLE}</button>`;
const put = (el, x) => {
  if (el.textContent !== x) el.textContent = x;
};
const store = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {}
};
const stored = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key)) || {};
  } catch (e) {
    return {};
  }
};
// turtle mode caps the speed while a battle is on, then lets it go again. Picking a speed mid-battle overrides it for that battle
const pace = () => (G.turtle && G.sp > SLOW && Object.keys(G.fights).some((id) => !G.skip[id]) ? SLOW : G.sp);
const lights = () => {
  const p = pace();
  $('spd')
    .querySelectorAll('[data-i]')
    .forEach((b, i) => b.setAttribute('aria-pressed', i === p));
  $('turtle').setAttribute('aria-pressed', G.turtle);
};
const speed = (i) => {
  if (i) G.keep = i;
  G.sp = i;
  if (i > SLOW) for (const id in G.fights) G.skip[id] = 1;
  lights();
};
$('spd').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'turtle') {
    G.turtle = !G.turtle;
    G.skip = {};
    lights();
  } else speed(+b.dataset.i);
};

// what is selected, bottom left
const doing = (l) => {
  const m = l.find((s) => s.mv),
    b = l[0].loc.b;
  return m ? 'To ' + placeName(m.loc) + ', ' + span(m.mv.t1 - G.t) : (b && G.fights[b] ? 'Fighting at ' : 'At ') + placeName(l[0].loc);
};
const holding = (b) => {
  if (!b.at) return { us: 'Yours', them: 'Enemy', '': 'Unclaimed' }[G.own[b.id]];
  const w = PLANETS.filter((p) => p.star === b.star),
    n = (x) => w.filter((p) => G.own[p.id] === x).length;
  return w.length + ' worlds, ' + n('us') + ' yours, ' + n('them') + ' enemy';
};
let shown = '';
const panel = () => {
  const l = chosen(),
    b = G.look && BODY[G.look];
  $('sel').hidden = !b && !l.length;
  if ($('sel').hidden) return;
  $('sname').style.color = $('hulls').style.color = b ? C.names : C[l[0].side];
  put($('sname'), b ? b.name : title(l));
  put($('sline'), b ? holding(b) : doing(l));
  // a fleet lists its squadrons, a squadron its ships
  const squads = [...new Set(l.map((s) => s.squad))],
    rows =
      squads.length > 1
        ? squads.map((q) => [SQUADS[q], l.filter((s) => s.squad === q)])
        : l.map((s) => [l.length > 1 ? s.name : 'Hull', [s]]);
  const key = rows.map(([n, m]) => n + m.map((s) => s.id)).join();
  if (key !== shown) $('hulls').innerHTML = rows.map(([n, m]) => `<span>${n}</span><i>${'<b></b>'.repeat(m.length)}</i>`).join('');
  shown = key;
  const bars = $('hulls').querySelectorAll('b');
  rows.flatMap((x) => x[1]).forEach((s, i) => bars[i].style.setProperty('--h', Math.round(s.hull) + '%'));
};
$('c0').onclick = flyOut;
$('c1').onclick = () => {
  const { s } = home();
  if (s) flyBody(s.id);
};
$('c2').onclick = () => {
  const { p } = home();
  if (p) flyBody(p.id);
};
$('fight').onclick = () => {
  const id = Object.keys(G.fights)[0];
  if (id) flyBody(id);
};
const hud = () => {
  const { s, p } = home(),
    id = Object.keys(G.fights)[0];
  put($('time'), stamp(G.t));
  lights();
  showLevel();
  panel();
  $('c1').hidden = !s;
  $('c2').hidden = !p;
  $('fight').hidden = !id;
  ball.hidden = !LAY.horizon;
  if (s) put($('c1'), '/ ' + s.name);
  if (p) put($('c2'), '/ ' + p.name.split(' ').pop());
  if (id) put($('fight'), 'Battle at ' + BODY[id].name);
  ['c0', 'c1', 'c2'].forEach((c, i) => $(c).classList.toggle('on', i === (p ? 2 : s ? 1 : 0)));
};
const ended = () => {
  $('end').hidden = !G.over;
  if (!G.over) return;
  const won = G.over === 'won',
    left = G.ships.some((s) => s.side === (won ? 'them' : 'us') && alive(s));
  put($('eh'), won ? 'You won the war' : 'You lost the war');
  put(
    $('ep'),
    stamp(G.t) +
      '. ' +
      PLANETS.filter((p) => G.own[p.id] === 'us').length +
      ' of ' +
      PLANETS.length +
      ' worlds are yours. ' +
      (left ? '' : won ? 'No enemy ship is left.' : 'None of your ships are left.'),
  );
  $('again').focus();
};
$('again').onclick = () => {
  begin();
  flyOut();
  cv.focus();
};

// colors
const paint = () => {
  for (const k of ['ui', 'names', 'bg', 'them']) document.documentElement.style.setProperty('--' + k, C[k]);
  dirty = true;
};
const swatches = () => {
  for (const [k] of ROLES) {
    $('colors')
      .querySelectorAll(`[data-k="${k}"][data-c]`)
      .forEach((b) => b.setAttribute('aria-pressed', b.dataset.c === C[k]));
    $('col-' + k).value = C[k].toLowerCase();
  }
};
const recolor = (k, c) => {
  C[k] = c.toUpperCase();
  paint();
  swatches();
  store('fleet-colors', C);
};
for (const [k, c] of Object.entries(stored('fleet-colors'))) if (k in C && /^#[0-9a-f]{6}$/i.test(c)) C[k] = c.toUpperCase();
const swatch =
  (k) =>
  ([name, c]) =>
    `<button type="button" class="sw" data-k="${k}" data-c="${c}" style="--c:${c}" aria-label="${name}" title="${name}"></button>`;
$('colors').innerHTML =
  ROLES.map(
    ([k, n]) =>
      `<div class="cr"><label for="col-${k}">${n}</label><span role="group" aria-label="${n}">${SWATCH.map(swatch(k)).join('')}</span><input type="color" id="col-${k}" data-k="${k}" title="Pick any color"></div>`,
  ).join('') +
  '<div class="cf"><button type="button" id="creset">Reset</button><button type="button" id="ccopy">Copy colors</button></div>';
$('colors').addEventListener('click', (e) => {
  const b = e.target.closest('.sw');
  if (b) recolor(b.dataset.k, b.dataset.c);
});
$('colors').addEventListener('input', (e) => {
  if (e.target.type === 'color') recolor(e.target.dataset.k, e.target.value);
});
$('creset').onclick = () => {
  for (const [k, , c] of ROLES) recolor(k, c);
};
$('ccopy').onclick = async () => {
  const b = $('ccopy'),
    done = (x) => {
      put(b, x);
      setTimeout(() => put(b, 'Copy colors'), 1500);
    };
  try {
    await navigator.clipboard.writeText(ROLES.map(([k, n]) => n + ' ' + C[k]).join('\n'));
    done('Copied');
  } catch (e) {
    done('Copy was blocked');
  }
};

// layers
const LNAMES = [
  ['infl', 'Influence'],
  ['axes', 'Axes'],
  ['sky', 'Background stars'],
  ['names', 'Names'],
  ['horizon', 'Galactic horizon'],
  ['mesh', 'Gravity mesh'],
  ['orbits', 'Planet orbits'],
  ['rings', 'Fleet orbits'],
  ['courses', 'Courses'],
  ['guides', 'Guide lines'],
];
{
  const o = stored('fleet-layers');
  for (const [k] of LNAMES) if (typeof o[k] === 'boolean') LAY[k] = o[k];
  if (o.strength >= 10 && o.strength <= 100) LAY.strength = o.strength;
}
$('layers').innerHTML = LNAMES.map(([k, n]) => `<button type="button" data-l="${k}" aria-pressed="${LAY[k]}">${n}</button>`).join('');
$('layers').firstChild.insertAdjacentHTML(
  'afterend',
  `<label id="str">Strength<input id="istr" type="range" min="10" max="100" value="${LAY.strength}"></label>`,
);
$('istr').oninput = (e) => {
  LAY.strength = +e.target.value;
  dirty = true;
  store('fleet-layers', LAY);
};
$('layers').onclick = (e) => {
  const b = e.target.closest('button'),
    k = b?.dataset.l;
  if (!k) return;
  LAY[k] = !LAY[k];
  b.setAttribute('aria-pressed', LAY[k]);
  dirty = true;
  store('fleet-layers', LAY);
  hud();
};

// open one panel and close the other, or with no name close both
const show = (id) => {
  for (const p of ['layers', 'colors']) {
    $(p).hidden = p !== id || !$(p).hidden;
    $(p + '-b').setAttribute('aria-expanded', !$(p).hidden);
  }
};
$('layers-b').onclick = () => show('layers');
$('colors-b').onclick = () => show('colors');
swatches();
paint();
