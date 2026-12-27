// ---------- a path that you shape before you send it. Clicking adds points, dragging moves them, and the handles of a
// point bend the path there. A path under way can be picked up again the same way
const HANDLE = 20; // how many ticks away from its point a handle is, at the speed the fleet has there

const drafting = ({ scale, soon, drawPass }) => {
  let list = [], // the leads it is for
    points = [], // what is asked for, as `chain` takes it
    cs = [], // the courses through them, one for each lead
    at = -1, // the point selected
    drag = null, // {kind, i, off} while something is held
    changed = false, // whether it is any different from what they do already
    stale = false, // whether the courses have to be worked out again
    good = { points: [], changed: false }, // how it was when there was last a way through all the points
    failed = false; // whether there was none for the last change, which is then not made

  const clear = () => {
      [points, cs, at, drag, changed, stale, good, failed] = [[], [], -1, null, false, false, { points: [], changed: false }, false];
    },
    room = () => Math.max(9, Math.min(14, eye.wide / 60)),
    touched = () => ([changed, stale] = [true, true]),
    // only the last point can be something that ends the trip
    final = ({ to }) => fleetTo(to) || !!to.adrift,
    level = (x, y, z) => {
      const was = eye.mid;
      eye.mid = add(was, [0, 0, -z]);
      const p = ground(x, y);
      eye.mid = was;
      return p && [p[0], p[1], z];
    },
    // a place that a fleet can be at
    fit = (p) => {
      const R = Math.hypot(p[0], p[1]),
        [low, high] = SYS.lane;
      return R < low || R > high ? [...mul([p[0], p[1], 0], Math.max(low, Math.min(high, R)) / Math.max(R, 1)).slice(0, 2), p[2]] : p;
    },
    mid = (i) => i >= 0 && i < points.length - 1;

  // ---------- picking up what they do already
  const load = () => {
    clear();
    const plans = list.map((f) => f.in === SYS && f.plan);
    if (!plans.length || plans.some((p) => !p || p.to !== plans[0].to)) return;
    B = SYS;
    points = still(plans[0]).map(({ point }) => point);
    good = { points, changed: false };
    cs = plans.map((plan) => {
      const now = (SYS.t - plan.since) / SYS.tick,
        end = plan.path.length - 1,
        on = Array.from({ length: Math.max(2, Math.ceil(end - now) + 1) }, (_, i) => onCourse(plan, Math.min(end, now + i)));
      return { path: on.map((o) => o.p), vel: on.map((o) => o.v), n: on.length - 1, bad: [], marks: still(plan).map(({ mark }) => mark) };
    });
  };
  // the leads selected can change. The path stays as long as any of them is still there
  const sync = (now) => {
    if (now.length === list.length && now.every((f, i) => f === list[i])) return;
    const kept = changed && now.some((f) => list.includes(f));
    list = now;
    kept ? (stale = true) : load();
  };
  const work = () => {
    if (!stale || !points.length) return;
    stale = false;
    // while a point is dragged only the first of them follows it, and the rest catch up when you let go
    const next = drag ? [chain(list[0], points)] : chains(list, points);
    failed = next.some((c) => !c);
    if (failed) {
      ({ points, changed } = good);
      at = Math.min(at, points.length - 1);
      // the leads can be others than those there was a way for
      if (cs.length !== next.length) stale = points.length > 0 && !drag;
    } else [cs, good] = [next, { points, changed }];
  };
  // a point changed or taken away. The old list stays as it was, for the courses that go by it
  const change = (i, p) => {
    points = p ? points.map((q, j) => (j === i ? p : q)) : points.filter((_, j) => j !== i);
    touched();
  };

  // ---------- what is under the pointer: a handle, a point, or the path
  const handles = () => {
    const m = mid(at) && cs[0]?.marks[at];
    if (!m) return [];
    const H = HANDLE * SYS.tick,
      out = m.pass ? cs[0].vel[m.n + 1] : m.v,
      [x, y] = see(m.pos);
    return [
      { kind: 'out', p: see(add(m.pos, out, H)) },
      ...(m.pass ? [] : [{ kind: 'in', p: see(add(m.pos, m.v, -H)) }]),
      ...(m.pass || Math.cos(eye.tilt) < 0.25 ? [] : [{ kind: 'rise', p: [x, y - 34] }]),
    ];
  };
  const under = (x, y) => {
    const c = cs[0];
    if (!c || !points.length) return null;
    const near = ([a, b], r = room()) => Math.hypot(a - x, b - y) < r,
      h = handles().find(({ p }) => near(p));
    if (h) return { kind: h.kind, i: at };
    const i = c.marks.findIndex((m) => near(see(m.pos)));
    if (i >= 0) return { kind: 'point', i };
    let best = null,
      d = 9;
    for (let n = 3; n < c.n - 3; n++) {
      const [a, b] = see(c.path[n]),
        far = Math.hypot(a - x, b - y);
      if (far < d) [best, d] = [n, far];
    }
    return best && { kind: 'path', n: best };
  };

  const press = (x, y) => {
    const u = under(x, y);
    if (!u) return false;
    if (u.kind === 'path') {
      // a new point keeps the path as it is, until it is moved
      const c = cs[0],
        i = c.marks.findIndex((m) => m.n > u.n);
      points = [...points.slice(0, i), { to: { pos: c.path[u.n] }, at: 0, v: c.vel[u.n], fresh: true }, ...points.slice(i)];
      at = i;
      touched();
      work();
      if (failed) return true;
    } else at = u.i;
    const kind = u.kind === 'path' ? 'point' : u.kind,
      [a, b] = kind === 'point' ? see(cs[0].marks[at].pos) : handles().find((h) => h.kind === kind).p;
    return (drag = { kind, i: at, off: [a - x, b - y], slides: !!(points[at].to.body || fleetTo(points[at].to)) });
  };
  const pull = (x, y) => {
    if (!drag) return;
    const { kind, i, off } = drag,
      p = points[i],
      m = cs[0].marks[i],
      [a, b] = [x + off[0], y + off[1]],
      far = (q) => Math.hypot(see(q)[0] - a, see(q)[1] - b);
    if (kind === 'rise') {
      const most = 200 * SYS.size.k,
        z = level(a, b + 34, 0) && Math.max(-most, Math.min(most, p.to.pos[2] + (see(m.pos)[1] - 34 - b) / (scale() * Math.cos(eye.tilt))));
      if (z !== null) change(i, { ...p, to: { pos: [p.to.pos[0], p.to.pos[1], z] } });
    } else if (kind !== 'point') {
      const w = level(a, b, m.pos[2]);
      if (!w) return;
      const v = mul(sub(w, m.pos), (kind === 'in' ? -1 : 1) / (HANDLE * SYS.tick)),
        most = 2.5 * Math.sqrt(SYS.thrust * 62 * SYS.size.k);
      change(i, m.pass ? { ...p, turn: unit(sub(v, m.pass.v)) } : { ...p, fresh: false, v: len(v) > most ? mul(unit(v), most) : v });
    } else {
      if (drag.slides) {
        // along its orbit, or the way an enemy goes, is when to meet it. Further off it lets go of it
        const from = Math.max(0, m.n - 90),
          way = track(p.to, FARTHEST).slice(from, m.n + 90),
          best = way.reduce((k, q, j) => (far(q) < far(way[k]) ? j : k), 0);
        if (far(way[best]) < room() * 1.8) return change(i, { ...p, at: from + best });
        drag.slides = false;
      }
      const body = SYS.bodies.find((o) => !o.adrift && far(o.pos) < room() && ![points[i - 1], points[i + 1]].some((q) => q?.to === o) && !(i === 0 && list.some((f) => f.in === o.field))),
        place = !p.to.body && !fleetTo(p.to), // it was a place already
        w = level(a, b, place ? p.to.pos[2] : 0);
      if (body) change(i, { to: body, at: 0 });
      else if (w) change(i, { to: { pos: fit(w) }, at: place ? p.at : 0, v: place && !p.fresh ? p.v : null });
    }
  };
  const release = () => {
    drag = null;
    if (changed) stale = true;
  };

  // ---------- changes
  const insert = (t) => {
    const p = { to: t.to.in && t.to.in !== SYS ? t.to.in.planet : t.to, at: t.when ? Math.round((t.when - SYS.t) / SYS.tick) : 0 },
      last = points.at(-1);
    if (last?.to === p.to || (!last && list.some((f) => f.in === p.to.field))) return;
    // past the end of a trip there is nothing, so a new end takes its place
    points = last && final(last) ? [...points.slice(0, -1), p] : [...points, p];
    touched();
    work();
    if (!failed) at = points.length - 1;
  };
  const remove = () => {
    if (!points.length) return;
    change(at < 0 ? points.length - 1 : at);
    at = Math.min(at, points.length - 1);
    if (!points.length) [cs, good] = [[], { points, changed }];
  };
  const bad = () => cs.some((c) => c.bad.length);
  const send = () => {
    work();
    if (!changed || !points.length || bad() || cs.length !== list.length) return false;
    list.forEach((f, i) => {
      f.stay = false;
      dispatch(f, cs[i].to, cs[i].dir, cs[i]);
    });
    list = [];
    clear();
    return true;
  };

  // when to look ahead to: what you point at on the path, or else the point you are at, or the end
  const focus = (hover) => {
    const u = !drag && hover && under(...hover);
    return u?.kind === 'path' ? u.n : (cs[0]?.marks[u?.kind === 'point' ? u.i : at]?.n ?? cs[0]?.n ?? 0);
  };
  const time = (n, x, y) => {
    ink('#fff', 1, 1);
    g.fillText(soon(n * SYS.tick), x + 13, y - 9);
  };
  const draw = (hover, t) => {
    work();
    const c = cs[0];
    if (!c || !points.length) return;
    for (const { path, bad } of drag && changed ? [c] : cs) {
      ink(COL.order, 1.8, 0.95);
      trace(path.map(see));
      ink(COL.them, 3.5, 1);
      for (const [a, b] of bad) trace(path.slice(a, b + 1).map(see));
    }
    const u = !drag && hover && under(...hover),
      end = see(c.marks.at(-1).pos);
    // where a click would add to it
    if (t && !u && !drag) {
      ink(COL.order, 1.2, 0.6, [2, 5]);
      line(end, [t.x, t.y]);
      circle(t.x, t.y, 6);
    }
    c.marks.forEach((m, i) => {
      const [x, y] = see(m.pos),
        { to } = points[i],
        on = i === at;
      if (to.body && !to.adrift) {
        ink(COL.planet, 2, 1);
        trace(Array.from({ length: 25 }, (_, j) => see(bodyAt(to, SYS.t + (j / 24) * m.n * SYS.tick))));
        spot(x, y, 6);
        if (on && m.pass) drawPass({ ...m.pass, n: m.n }, 1);
      } else if (m.pos[2]) {
        ink(COL.order, 1, 0.6, [3, 4]);
        line([x, y], see([m.pos[0], m.pos[1], 0]));
      }
      if (on)
        for (const { kind, p } of handles()) {
          ink(COL.order, 1.2, 0.9);
          line([x, y], p);
          if (kind === 'rise') {
            g.beginPath();
            for (const [a, b] of [[0, -8], [6, 2], [-6, 2]]) g.lineTo(p[0] + a, p[1] + b);
            g.fill();
          } else spot(p[0], p[1], 5);
        }
      ink(COL.order, 2, 1);
      if (to.body || fleetTo(to)) circle(x, y, 10);
      else g.fillRect(x - 5, y - 5, 10, 10);
      if (on) {
        ink('#fff', 1.6, 1);
        to.body || fleetTo(to) ? circle(x, y, 14) : g.strokeRect(x - 8, y - 8, 16, 16);
      }
      if (!(on && m.pass)) time(m.n, x, y);
    });
    if (u?.kind === 'path') {
      const [x, y] = see(c.path[u.n]);
      ink('#000', 1, 1);
      spot(x, y, 5);
      ink('#fff', 1.6, 1);
      circle(x, y, 5);
      time(u.n, x, y);
    }
  };

  return {
    sync,
    draw,
    focus,
    press,
    pull,
    release,
    insert,
    remove,
    send,
    busy: () => points.length > 0,
    changed: () => changed,
    // back to what they do already
    undo: () => {
      const was = changed;
      load();
      return was;
    },
    drop: () => {
      list = [];
      clear();
    },
    trouble: () => (bad() ? 'The red part has no clear way. Move a point or add one' : null),
    failed: () => failed,
    acts: () => {
      const p = points[at];
      return [
        ...(p ? [{ name: 'Remove point', set: remove }] : []),
        ...(p?.turn || (p?.v && !p.fresh) ? [{ name: 'Smooth', set: () => change(at, { ...p, v: null, turn: null }) }] : []),
        ...(p?.at ? [{ name: 'As soon as possible', set: () => change(at, { ...p, at: 0 }) }] : []),
      ];
    },
    when: () => {
      const i = at < 0 ? points.length - 1 : at,
        n = cs[0]?.marks[i]?.n ?? 0;
      return { value: n, most: Math.max(LONGEST, (cs[0]?.n ?? 0) + 60), held: !!points[i].at, name: soon(n * SYS.tick), set: (n) => change(i, { ...points[i], at: n }) };
    },
  };
};
