// ---------- inside a system: planets on level orbits over the gravity mesh, and fleets that come from anywhere
const sag = (x, y) => -0.5 - 5 / (1.4 + Math.hypot(x, y)) - B.planets.reduce((n, p) => n + (p.pull * 0.35) / (1 + Math.hypot(x - p.pos[0], y - p.pos[1])), 0);
const BALL = 3; // how big the ball is that you pick a side on
// a circle round any axis
const wheel = (c, axis, r, n = 40) => {
  const u = square(axis, [1, 0.3, 0.2]),
    v = cross(axis, u);
  return Array.from({ length: n }, (_, i) => see(add(add(c, u, Math.cos((i / n) * TAU) * r), v, Math.sin((i / n) * TAU) * r)));
};
// the part of a course that is still to come
const ahead = (plan) => plan.path.slice(Math.max(0, Math.round((B.t - plan.since) / TICK)));

const systemView = (how) => {
  let aiming = null, // {to, dir, x, y, moved} while you hold a target
    ideas = [], // the courses the leads selected would take
    thought = { t: 0 };
  // the first fleet comes in from the side you pick, and the others spread out round the far side
  const dirs = (list, to, dir) => {
    if (!to.v && !to.R) return list.map(() => [0, 0, 1]);
    if (to.R && to.own === 'us') return list.map((f) => unit(sub(f.pos, to.pos)));
    if (list.length === 1) return [dir ?? unit(sub(list[0].pos, to.pos))];
    const first = dir ?? weakSides(to)[0] ?? unit(sub(list[0].pos, to.pos)),
      side = square(first, [0, 0, 1]);
    return list.map((_, i) => (i === 0 ? first : i === 1 ? mul(first, -1) : side));
  };
  const plan = (list, to, dir) => {
    if (!B.rules.gravity) return [];
    return courses(list, to, dirs(list, to, dir));
  };
  // which way you mean by a place on the ball: the near half out to its rim, and the far half beyond that
  const pointing = (to, x, y) => {
    const [cx, cy] = see(to.pos),
      R = BALL * eye.size * eye.near,
      d = Math.hypot(x - cx, y - cy),
      a = Math.min(Math.PI, (d / R) * (Math.PI / 2)),
      s = d > 1 ? Math.sin(a) / d : 0;
    return unit(unturn([(x - cx) * s, -(y - cy) * s, -Math.cos(a)]));
  };
  const target = (x, y) => {
    let best = null,
      d = 24;
    for (const o of [...B.planets, ...B.fleets]) {
      const [a, b] = see(o.pos),
        e = Math.hypot(a - x, b - y) - (o.v ? 6 : 0);
      if (e < d) [best, d] = [{ ...(o.v ? { fleet: o } : { planet: o }), to: o, x: a, y: b }, e];
    }
    if (best) return best;
    const p = ground(x, y);
    return p && len(p) < EDGE + 1 && len(p) > 2 ? { to: { pos: p }, x, y } : null;
  };
  const say = (c) => `${c.cost.toFixed(1)} fuel, ${Math.round(c.T)} s${c.past ? `, swings past ${c.past.name}` : ''}`;

  return {
    tilt: 0.55,
    points: () => Array.from({ length: 24 }, (_, i) => mul(flat((i / 24) * TAU), EDGE - 0.5)),
    begin: () => {
      engage(how);
      aiming = null;
      ideas = [];
    },
    step: fight,
    over: () => B.over,
    leads: () => fleetsOf('us'),
    target,
    send: (list, t, dir) => sendAll(list, t.to, dirs(list, t.to, dir)),
    // holding an enemy fleet or planet picks the side to come in from
    hold: (t) => (aiming = (t.fleet && t.fleet.side !== 'us') || (t.planet && t.planet.own !== 'us') ? { ...t, dir: null } : null),
    swing: (x, y) => (aiming.dir = pointing(aiming.to, x, y)),
    drop: (list) => {
      const { to, dir } = aiming;
      aiming = null;
      sendAll(list, to, dirs(list, to, dir));
    },
    acts: (chosen) => {
      const every = (is) => chosen.size > 0 && [...chosen].every(is),
        set = (what) => () => chosen.forEach((f) => Object.assign(f, what));
      return [
        ...(how.rules.shapes ? Object.entries(SHAPES).map(([k, s]) => ({ name: s.name, on: every((f) => f.shape === k), set: set({ shape: k }) })) : []),
        ...(how.rules.gravity
          ? [
              { name: 'Save fuel', on: every((f) => f.thrifty), set: () => set({ thrifty: !every((f) => f.thrifty) })() },
              { name: 'Fly past', on: every((f) => !f.stay), set: () => set({ stay: !every((f) => f.stay) })() },
            ]
          : []),
      ];
    },
    say: () => [
      `Planets ${B.planets.filter((p) => p.own === 'us').length} to ${B.planets.filter((p) => p.own === 'them').length}`,
      ...(B.shut?.us ? ['Your road is cut, so no ships are coming'] : []),
      ...(ideas[0] ? [say(ideas[0])] : ideas.length && ideas[0] === null && thought.to && !thought.on ? ['Not enough fuel for that'] : []),
    ],

    draw: (chosen, hover) => {
      ink(COL.mesh, 1, 0.45);
      const R = EDGE;
      for (let i = -R; i <= R; i += 2)
        for (const over of [0, 1]) {
          const w = Math.sqrt(R * R - i * i),
            l = [];
          for (let k = -14; k <= 14; k++) {
            const t = (k / 14) * w;
            l.push(see(over ? [t, i, sag(t, i)] : [i, t, sag(i, t)]));
          }
          trace(l);
        }
      ink(COL.planet, 1, 0.45);
      for (const p of B.planets) hoop([0, 0, 0], p.R);
      for (const side of ['us', 'them']) {
        const at = gate(side);
        ink(COL[side], 2, 1, B.shut?.[side] ? [3, 5] : []);
        line(see(at), see(mul(at, 1.12)));
      }

      const [sx, sy, sk] = see([0, 0, 0]);
      ink('#fff');
      spot(sx, sy, 10 * sk);
      taken.push([sx - 10, sy - 10, 20, 20]);
      for (const p of B.planets) {
        const [x, y, k] = see(p.pos);
        ink(COL.planet);
        spot(x, y, 6 * k);
        if (B.rules.belts) {
          // its axis, and the two edges of the belt that its guns cover
          const { belt } = GUNS[p.level],
            col = p.own ? COL[p.own] : '#fff';
          ink(COL.planet, 1.4, 0.9);
          line(see(add(p.pos, p.axis, -1.5)), see(add(p.pos, p.axis, 1.5)));
          if (p.own && p.hp > 0) {
            ink(col, 1.2, 0.7);
            for (const s of [-1, 1]) trace(wheel(add(p.pos, p.axis, Math.sin(belt) * 1.9 * s), p.axis, Math.cos(belt) * 1.9), true);
          }
        }
        if (p.own) drawDefence(x, y, k, 10, p.level + 1, p.hp / GUNS[p.level].hp, COL[p.own]);
        else {
          ink('#fff', 1, 0.6);
          for (let i = 0; i <= p.level; i++) circle(x, y, (10 + i * 5) * k);
        }
        if (p.hold > 0) {
          ink(COL[p.taker], 3);
          circle(x, y, 10 * k, p.hold);
        }
        taken.push([x - 14, y - 14, 28, 28]);
      }

      const boxes = [];
      for (const f of B.fleets) {
        const m = see(f.pos),
          mine = chosen.has(f),
          col = COL[f.side];
        // how far above or below the planets it is
        const foot = [f.pos[0], f.pos[1], 0];
        if (Math.abs(f.pos[2]) > 0.6) {
          ink(col, 1, 0.5);
          line(m, see(foot));
          hoop(foot, 0.35, 12);
        }
        if (f.plan?.path) {
          ink(mine ? COL.order : col, 1.5, mine ? 0.95 : 0.4, [6, 5]);
          const l = ahead(f.plan).map(see);
          trace(l);
          // where they will meet, since what it is going to is moving too
          if (mine && l.length) circle(...l.at(-1).slice(0, 2), 7);
        } else if (f.plan) {
          ink(mine ? COL.order : col, 1.5, mine ? 0.95 : 0.4, [6, 5]);
          line(m, see(f.plan.to.pos));
        }
        // the outline of its shape
        if (B.rules.shapes) {
          ink(col, 1, 0.55);
          const rim = (x, r) => wheel(add(f.pos, f.axis, x), f.axis, r, 28),
            a = f.shape === 'cone' ? rim(-1.1, 1.35) : f.shape === 'cylinder' ? rim(-1.6, 0.95) : null;
          if (f.shape === 'cone') {
            const tip = see(add(f.pos, f.axis, 1.6));
            trace(a, true);
            for (let i = 0; i < 28; i += 7) line(a[i], tip);
          } else if (f.shape === 'cylinder') {
            const b = rim(1.6, 0.95);
            trace(a, true);
            trace(b, true);
            for (let i = 0; i < 28; i += 7) line(a[i], b[i]);
          } else circle(m[0], m[1], (0.8 + 0.24 * Math.sqrt(f.ships.length)) * eye.size * eye.near);
        }
        for (const s of f.ships) drawShip(s, f.side);
        if (mine) {
          ink(COL.order, 1.6, 1, [4, 4]);
          circle(m[0], m[1], 17);
        }
        const low = Math.max(20, 1.3 * eye.size * eye.near);
        if (B.rules.gravity && f.side === 'us') {
          ink('#fff', 1, 0.35);
          line([m[0] - 20, m[1] + low], [m[0] + 20, m[1] + low]);
          ink(f.fuel < 2.5 ? COL.planet : COL.order, 3);
          line([m[0] - 20, m[1] + low], [m[0] - 20 + (40 * f.fuel) / TANK, m[1] + low]);
        }
        boxes.push([f, m, low]);
        taken.push([m[0] - low * 0.8, m[1] - low * 0.8, low * 1.6, low * 1.6 + 6]);
      }
      drawShots(B.shots, B.bursts);

      // what an order would do: the side you come in from, and the course there
      const list = [...chosen],
        t = aiming ?? (hover && list.length ? target(...hover) : null);
      if (t && t.fleet?.side !== 'us' && list.length) {
        const key = [t.to.name ?? t.to.pos.map((x) => x.toFixed(0)), aiming?.dir?.map((x) => x.toFixed(1)), ...list.map((f) => f.name + f.stay + f.thrifty)].join();
        if (key !== thought.key || performance.now() - thought.t > 400) {
          ideas = plan(list, t.to, aiming?.dir);
          thought = { key, t: performance.now(), to: t.to, on: list[0].with?.to === t.to };
        }
        ink(COL.order, 1.5, 0.9);
        for (const c of ideas) {
          if (!c) continue;
          ink(COL.order, 1.5, 0.9);
          trace(c.path.map(see));
          circle(...see(c.path.at(-1)).slice(0, 2), 7);
        }
        // and what it is aimed at gets there by its own way
        if (ideas[0] && (t.fleet || t.planet)) {
          ink('#fff', 1.2, 0.6, [2, 5]);
          trace(track(t.to, Math.round(ideas[0].T / TICK)).map(see));
        }
        const at = t.to.pos;
        if (t.fleet || t.planet?.own !== 'us') {
          if (t.fleet || t.planet) {
            for (const w of weakSides(t.to)) {
              const near = dot(turn(add(at, w)).map((v, i) => v - turn(at)[i]), [0, 0, -1]) > 0;
              ink(COL.planet, near ? 1.8 : 1.2, near ? 1 : 0.45, near ? [] : [3, 4]);
              for (const a of [0.15, 0.4, 0.65, 0.9]) trace(wheel(add(at, w, Math.cos(a) * BALL), w, Math.sin(a) * BALL, 28), true);
            }
            const [x, y] = see(at);
            ink('#fff', 1, 0.5);
            circle(x, y, BALL * eye.size * eye.near);
            dirs(list, t.to, aiming?.dir).forEach((d) => {
              const [a, b] = [see(add(at, d, BALL)), see(add(at, d, 1.2))];
              ink(COL.order, 2.5);
              line(a, b);
              spot(a[0], a[1], 5);
            });
          }
        }
      } else {
        ideas = [];
        thought = { t: 0 };
      }

      for (const [f, m, low] of boxes) {
        ink(COL[f.side]);
        label(f, `${f.name} ${f.ships.length - 1}`, m[0], m[1], 20, low + (B.rules.gravity && f.side === 'us' ? 4 : 0));
      }
      for (const p of B.planets) {
        const [x, y, k] = see(p.pos);
        ink('#fff');
        label(p, p.name, x, y, (8 + p.level * 5) * k, undefined, 1);
      }
    },
  };
};
