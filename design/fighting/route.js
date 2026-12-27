// ---------- a course through several points, each passed at its own moment. A point is {to, at, v, turn}: where it is
// (a place, a planet or an enemy fleet), the soonest it may be passed in ticks from now, and, if you set them, how fast
// and which way it goes through a place, or which way it leaves a planet. Anything not set is worked out, to be quick and smooth
const FARTHEST = LONGEST * 4; // ticks in the longest one

// the points of a course that are still to come, counted from now. One that was sent without any has its end, and the
// planet it swings past
const still = ({ points, marks, pass, path, vel, to, since }) => {
  const now = (B.t - since) / B.tick,
    n = path.length - 1,
    all = points ?? [...(pass ? [{ to: pass.body, at: 0 }] : []), { to, at: 0 }],
    on = marks ?? [...(pass ? [{ n: pass.n, pos: pass.pos, v: vel[pass.n], pass }] : []), { n, pos: path[n], v: vel[n], pass: null }];
  return all.map((p, i) => ({ point: { ...p, at: p.at && Math.max(0, Math.round(p.at - now)) }, mark: { ...on[i], n: Math.max(1, Math.round(on[i].n - now)) }, left: on[i].n - now })).filter(({ left }, i) => left > 3 || i === all.length - 1);
};
// `beside` is how far to one side of each place it goes, so that fleets that fly together do not overlap
const chain = (f, points, beside = 0) => {
  B = SYS;
  const g = outside(f),
    last = points.length - 1,
    there = points.map(({ to }) => (to.body || fleetTo(to) ? track(to, FARTHEST + 2) : null)),
    place = (i, n) => (i < 0 ? g.pos : (there[i]?.[Math.min(n, FARTHEST)] ?? add(points[i].to.pos, square(unit(points[i].to.pos), [0, 0, 1]), beside))),
    planet = (i) => i >= 0 && i < last && points[i].to.body,
    speeds = points.map((p, i) => p.v ?? (i < last && !there[i] ? [0, 0, 0] : null)),
    when = points.map(() => 0),
    dirs = [],
    ways = [];
  // where a leg ends, and how fast, if it gets there at tick n
  const end = (i, tick) => {
    const n = Math.min(tick, FARTHEST), // nothing is known after that
      { to } = points[i],
      from = place(i - 1, when[i - 1] ?? 0);
    if (i < last) return { p: place(i, n), v: speeds[i] };
    const way = (ways[i] = unit(sub(place(i, n), from)));
    dirs[i] = there[i] ? unit(add(mul(way, -1), [0, 0, f.lift])) : sub(place(i, n), to.pos);
    return meet(null, to, dirs[i], way, there[i], n);
  };
  // how a leg begins: as a planet throws it, or as it came
  const start = (i, from, to, T) => {
    if (!from.pass) return from.v;
    const { v, by, most } = from.pass,
      { turn } = points[i - 1];
    return turn ? add(v, towards(unit(by), turn, most), len(by)) : leaving(from.pass, to, T);
  };
  const cap = (i) => SYS.thrust * (planet(i - 1) ? FLING : 1);
  // the soonest a leg can end, in parts of a tick, so that it changes evenly as things are moved about
  const soon = (i, from, spare = 1) => {
    let was = Infinity;
    for (let m = 5; m <= LONGEST; m++) {
      const T = m * SYS.tick,
        to = end(i, from.n + m),
        push = effort(from.p, start(i, from, to, T), to, T) / cap(i) / spare;
      if (push <= 1) return was < Infinity && was > 1 ? m - (1 - push) / (was - push) : m;
      was = push;
    }
    return LONGEST + was; // worse the further off it is
  };
  // how a fleet that got to a point leaves it. The speed it comes to a planet with is whatever it is by then
  const beyond = (i, from, n) => {
    const p = place(i, n);
    if (!planet(i)) return { p, v: speeds[i], n };
    const T = (n - from.n) * SYS.tick,
      v0 = start(i, from, { p, v: null }, T),
      v = add(mul(sub(p, from.p), 1.5 / T), v0, -0.5);
    return { p, n, pass: passing(points[i].to, p, v) };
  };
  const wait = (i, n) => Math.max(n, points[i].at || 0);
  // when it gets to each point, with the speeds as they are. The quickest speeds are only just possible, so there is a
  // little to spare here. Without that, a point moved by a hair could cost a long way round
  const run = () => {
    const states = [{ p: g.pos, v: g.v, n: 0 }];
    for (let i = 0; i <= last; i++) {
      const from = states[i];
      when[i] = Math.min(FARTHEST, wait(i, Math.ceil(from.n + Math.min(LONGEST, soon(i, from, 1.1)) - 1e-6)));
      states.push(i < last ? beyond(i, from, when[i]) : null);
    }
    return states;
  };
  // through a place it goes halfway between the way it came and the way it leaves, as fast as makes both legs quickest
  let states = run();
  if (speeds.some((v, i) => v && !points[i].v))
    for (let round = 0; round < 3; round++) {
      for (let i = 0; i < last; i++) {
        if (points[i].v || there[i]) continue;
        const way = unit(add(unit(sub(place(i, 0), place(i - 1, when[i - 1] ?? 0))), unit(sub(place(i + 1, when[i + 1]), place(i, 0))))),
          cost = (s) => {
            speeds[i] = mul(way, s);
            // a leg with time to spare is made as gentle as it can be instead
            const leg = (k, from) => {
              const n = from.n + soon(k, from),
                late = wait(k, n),
                T = (late - from.n) * SYS.tick,
                to = end(k, Math.round(late));
              return [late, late - from.n + 20 * (late > n ? effort(from.p, start(k, from, to, T), to, T) / cap(k) : 1)];
            };
            const [n, a] = leg(i, states[i]);
            return a + leg(i + 1, { p: place(i, 0), v: speeds[i], n: Math.ceil(n) })[1];
          };
        // the best of a few speeds, and then the best near that
        const most = 1.5 * Math.sqrt(SYS.thrust * Math.max(apart(place(i, 0), states[i].p), apart(place(i, 0), place(i + 1, when[i + 1])))),
          tried = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => cost((k / 7) * most)),
          best = tried.indexOf(Math.min(...tried));
        let [low, high] = [Math.max(0, best - 1), Math.min(7, best + 1)].map((k) => (k / 7) * most);
        for (let k = 0; k < 8; k++) {
          const [a, b] = [low + (high - low) * 0.38, low + (high - low) * 0.62];
          cost(a) <= cost(b) ? (high = b) : (low = a);
        }
        speeds[i] = mul(way, ((low + high) / 2) * 0.96);
      }
      states = run();
    }

  // the legs themselves, with the pull of the star, and round whatever is in the way
  const path = [g.pos],
    vel = [g.v],
    marks = [],
    bad = [];
  let from = { p: g.pos, v: g.v, n: 0 },
    peak = 0;
  for (let i = 0; i <= last; i++) {
    const { to } = points[i],
      goal = i < last && to.body ? { ...to, field: null, past: to } : to;
    let n = Math.max(from.n + 5, wait(i, from.n + when[i] - (when[i - 1] ?? 0))),
      leg = null;
    const attempt = (n, bow) => {
      const e = end(i, n),
        v = start(i, from, e, (n - from.n) * SYS.tick),
        c = solve({ p: from.p, v }, e, n - from.n, bow);
      return c && { ...c, n, v };
    };
    const open = (c) => c && clear(c.path, goal, from.n, i ? points[i - 1].to : null);
    for (let m = n; m < n + 40 && m - from.n < LONGEST; m += 2) {
      const c = attempt(m, [0, 0, 0]);
      leg = c ?? leg;
      if (!c || c.peak <= cap(i) * 1.15) break;
    }
    if (n >= FARTHEST) return null;
    // straight through the star there is no telling where it would end up, so it is only drawn
    const none = !leg;
    if (none) {
      const m = Math.min(LONGEST, n - from.n),
        on = sub(end(i, n).p, from.p);
      leg = { path: Array.from({ length: m + 1 }, (_, j) => add(from.p, on, j / m)), vel: Array(m + 1).fill(mul(on, 1 / (m * SYS.tick))), peak: 0, n: from.n + m, v: from.v ?? on };
    }
    if (none || !open(leg)) {
      const way = unit(sub(leg.path.at(-1), from.p)),
        up = square(way, [0, 0, 1]),
        side = cross(way, up),
        round = [1.2, 2.2, 3.4].flatMap((k) => [0, 1, 2, 3, 4, 5, 6, 7].map((a) => mul(add(mul(up, Math.cos((a * Math.PI) / 4)), side, Math.sin((a * Math.PI) / 4)), k * SYS.inner)));
      let found = null;
      for (let m = leg.n; m < leg.n + 40 && m - from.n < LONGEST && !found; m += 8) found = round.map((b) => attempt(m, b)).filter((c) => open(c) && c.peak <= cap(i) * 1.3).sort((a, b) => a.peak - b.peak)[0];
      if (!found) bad.push([from.n, leg.n]);
      leg = found ?? leg;
    }
    n = leg.n;
    if (from.pass) vel[from.n] = mul(add(vel[from.n], leg.v), 0.5);
    path.push(...leg.path.slice(1));
    vel.push(...leg.vel.slice(1));
    peak = Math.max(peak, leg.peak);
    const p = path[n],
      pass = planet(i) ? passing(to, p, vel[n]) : null;
    marks.push({ n, pos: p, v: vel[n], pass });
    from = { p, v: vel[n], n, pass };
  }
  const { n } = from;
  // where the star is in the way, it goes by a point of its own beside it
  if (bad.length && !points.some((p) => p.own))
    for (const k of [1, -1]) {
      const more = points.flatMap((p, i) => {
        const leg = bad.find(([, end]) => end === marks[i].n);
        if (!leg) return [p];
        const near = path.slice(leg[0], leg[1] + 1).reduce((a, b) => (len(b) < len(a) ? b : a)),
          by = len(near) > SYS.inner * 0.1 ? unit(near) : unit(cross([0, 0, 1], sub(marks[i].pos, path[leg[0]])));
        return len(near) < SYS.inner * 1.1 ? [{ to: { pos: mul(by, k * SYS.inner * 2.2) }, at: 0, own: true }, p] : [p];
      });
      const c = more.length > points.length && chain(f, more, beside);
      if (c && !c.bad.length) return { ...c, points, marks: c.marks.filter((_, i) => !more[i].own) };
    }
  return { path, vel, n, T: n * SYS.tick, tick: SYS.tick, bow: [0, 0, 0], to: points[last].to, dir: dirs[last], way: ways[last], peak, points, marks, bad, again: (f) => chain(f, still(f.plan).map(({ point }) => point), beside) };
};
// several fleets through the same points, together
const chains = (list, points) => {
  const beside = (i) => 7 * Math.ceil(i / 2) * (i % 2 ? 1 : -1),
    all = list.map((f, i) => chain(f, points, beside(i)));
  if (list.length < 2 || all.some((c) => !c)) return all;
  // whoever is quicker waits for the others at every point, which can take a few goes to settle
  let now = all;
  for (let go = 0; go < 4 && points.some((_, i) => now.some((c) => c.marks[i].n !== now[0].marks[i].n)); go++) {
    const late = points.map((p, i) => ({ ...p, at: Math.max(...now.map((c) => c.marks[i].n)) })),
      next = list.map((f, i) => chain(f, late, beside(i)));
    if (next.some((c) => !c)) break;
    now = next;
  }
  return now.map((c) => ({ ...c, points }));
};
