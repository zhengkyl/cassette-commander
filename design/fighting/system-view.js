// ---------- inside a system: planets on level orbits over the gravity mesh, and fleets that come from anywhere
const sag = (x, y) => -0.5 - 5 / (1.4 + Math.hypot(x, y)) - B.planets.reduce((n, p) => n + (p.pull * 0.35) / (1 + Math.hypot(x - p.pos[0], y - p.pos[1])), 0);
const BALL = 3; // how big the ball is that you pick a side on
// a circle round any axis
const wheel = (c, axis, r, n = 40, from = [1, 0.3, 0.2]) => {
  const u = square(axis, from),
    v = cross(axis, u);
  return Array.from({ length: n }, (_, i) => see(add(add(c, u, Math.cos((i / n) * TAU) * r), v, Math.sin((i / n) * TAU) * r)));
};
// the part of a course that is still to come, and a dot for every second of it
const ahead = (f) => [f.pos, ...f.plan.path.slice(Math.ceil((B.t - f.plan.since) / TICK) + 3)];
const beads = (path, from = 0) => {
  for (let i = path.length - 1 - from; i > 0; i -= 1 / TICK) spot(...see(path[i]).slice(0, 2), 2.2);
};

// ---------- how loud the lines are that only say where things are. Whatever is selected or pointed at always gets them in full.
// `orbit` and `ring` are the planets' and fleets' ways round, `stalk` is height, and `part` is how much of each is drawn
const LOOKS = [
  { name: 'As it was', mesh: 0.45, orbit: 0.45, ring: 0.16, stalk: 0.5, part: 1 },
  { name: 'Faded', mesh: 0.28, orbit: 0.2, ring: 0.1, stalk: 0.22, part: 1 },
  { name: 'Short arcs', mesh: 0.28, orbit: 0.9, ring: 0.6, stalk: 0.6, part: 0.2 },
  { name: 'In the grid', round: true, mesh: 0.24, orbit: 0.5, ring: 0.6, stalk: 0.6, part: 0.2 },
];
let look = LOOKS[3];
// a line that dies away towards its far end
const fading = (points, a) => {
  for (let i = 1; i < points.length; i++) {
    g.globalAlpha = a * (1 - (i - 1) / (points.length - 1));
    line(points[i - 1], points[i]);
  }
};
// part of a circle, starting at a place on it. It goes the way of the axis, or the other way for a negative part
const arc = (c, axis, r, from, part, n = 14) => {
  const u = square(axis, from),
    w = cross(axis, u);
  return Array.from({ length: n + 1 }, (_, i) => see(add(add(c, u, Math.cos((i / n) * TAU * part) * r), w, Math.sin((i / n) * TAU * part) * r)));
};
// a round grid whose rings are the orbits, level but for a well under the star and a dip under each planet
const dip = (x, y) => -5 * Math.exp(-Math.hypot(x, y) / 1.5) - B.planets.reduce((n, p) => n + 0.16 * p.pull * Math.exp(-Math.hypot(x - p.pos[0], y - p.pos[1])), 0);
const roundGrid = () => {
  const ring = (R) => {
    const l = Array.from({ length: 96 }, (_, i) => flat((i / 96) * TAU)).map(([x, y]) => see([x * R, y * R, dip(x * R, y * R)]));
    trace(l, true);
  };
  ink(COL.mesh, 1, look.mesh);
  for (const R of [0.7, 1.6, 2.7, 5.4, 10, EDGE]) ring(R);
  for (let i = 0; i < 32; i++) {
    const [x, y] = flat((i / 32) * TAU),
      l = [];
    for (let R = i % 2 ? 4 : 0.7; R <= EDGE + 0.01; R += 0.7) l.push(see([x * R, y * R, dip(x * R, y * R)]));
    trace(l);
  }
  ink(COL.mesh, 1.4, look.orbit);
  for (const p of B.planets) ring(p.R);
};
const squareGrid = () => {
  ink(COL.mesh, 1, look.mesh);
  for (let i = -EDGE; i <= EDGE; i += 2)
    for (const over of [0, 1]) {
      const w = Math.sqrt(EDGE * EDGE - i * i),
        l = [];
      for (let k = -14; k <= 14; k++) {
        const t = (k / 14) * w;
        l.push(see(over ? [t, i, sag(t, i)] : [i, t, sag(i, t)]));
      }
      trace(l);
    }
  ink(COL.planet, 1, look.orbit);
  for (const p of B.planets) {
    if (look.part === 1) hoop([0, 0, 0], p.R);
    // it trails behind the planet
    else fading(arc([0, 0, 0], [0, 0, 1], p.R, p.pos, -look.part), look.orbit);
  }
};

const systemView = () => {
  let aiming = null, // {to, dir, off} while you hold a target, or {lift} while you raise or lower a place
    ideas = [], // the courses the leads selected would take
    thought = {}; // what they were for
  // the first fleet comes in from the side you pick, and the others spread out round the far side
  const dirs = (list, to, dir) => {
    if (!to.v && !to.R) {
      const u = unit(to.pos);
      return list.map((f, i) => mul(square(u, [0, 0, 1]), i && (i === 1 ? 2.8 : -2.8)));
    }
    if (to.R && to.own === 'us') return list.map((f) => unit(sub(f.pos, to.pos)));
    if (list.length === 1) return [dir ?? unit(sub(list[0].pos, to.pos))];
    const first = dir ?? weakSides(to)[0] ?? unit(sub(list[0].pos, to.pos)),
      side = square(first, [0, 0, 1]);
    return list.map((_, i) => (i === 0 ? first : i === 1 ? mul(first, -1) : side));
  };
  // what was shown is what happens
  const go = (list, to, dir) => sendAll(list, to, thought.to === to && thought.sides.length === list.length ? thought.sides : dirs(list, to, dir), ideas);
  // which way you mean by a place on the ball, from its middle: the near half out to its rim, and the far half beyond that
  const pointing = ([x, y]) => {
    const R = BALL * eye.size * eye.near,
      d = Math.hypot(x, y),
      a = Math.min(Math.PI, (d / R) * (Math.PI / 2)),
      s = d > 1 ? Math.sin(a) / d : 0;
    return unit(unturn([x * s, -y * s, -Math.cos(a)]));
  };
  const target = (x, y, chosen) => {
    let best = null,
      d = 24;
    // the dot at the end of a course to somewhere empty can be taken hold of
    for (const f of chosen) {
      const to = f.plan?.to;
      if (!to || to.v || to.R) continue;
      const [a, b] = see(to.pos);
      if (Math.hypot(a - x, b - y) < 16) return { lift: to, to, x: a, y: b };
    }
    for (const o of [...B.planets, ...B.fleets]) {
      const [a, b] = see(o.pos),
        e = Math.hypot(a - x, b - y) - (o.v ? 6 : 0);
      if (e < d) [best, d] = [{ ...(o.v ? { fleet: o } : { planet: o }), to: o, x: a, y: b }, e];
    }
    if (best) return best;
    const p = ground(x, y);
    return p && len(p) < 12.5 && len(p) > 3.6 ? { to: { pos: p }, x, y } : null;
  };
  return {
    tilt: 0.55,
    points: () => Array.from({ length: 24 }, (_, i) => mul(flat((i / 24) * TAU), EDGE - 0.5)).concat([-1, 1].flatMap((k) => [0, 1, 2, 3].map((i) => add([0, 0, 9 * k], flat((i / 4) * TAU), 6)))),
    begin: () => {
      engage();
      aiming = null;
      ideas = [];
    },
    step: fight,
    over: () => B.over,
    leads: () => fleetsOf('us'),
    target,
    send: (list, t) => go(list, t.to),
    // holding an enemy fleet or planet picks the side to come in from
    // the ball goes along with it, so that the side you picked stays picked
    hold: (t, x, y) => {
      if (t.lift) return (aiming = { lift: t.lift, z: t.lift.pos[2], y });
      if ((t.fleet && t.fleet.side !== 'us') || (t.planet && t.planet.own !== 'us')) aiming = { ...t, dir: null, off: [x - t.x, y - t.y], from: [x, y] };
      return aiming;
    },
    swing: (x, y, list) => {
      if (!aiming.lift) return (aiming.dir = pointing([x - aiming.from[0] + aiming.off[0], y - aiming.from[1] + aiming.off[1]]));
      const to = aiming.lift;
      to.pos = [to.pos[0], to.pos[1], Math.max(-9, Math.min(9, aiming.z + (aiming.y - y) / (eye.size * eye.near * Math.max(0.3, Math.cos(eye.tilt)))))];
      for (const f of list) if (f.plan?.to === to) amend(f);
    },
    drop: (list) => {
      const { to, dir, lift } = aiming;
      aiming = null;
      if (!lift) go(list, to, dir);
    },
    acts: (chosen) => Object.entries(SHAPES).map(([k, s]) => ({ name: s.name, on: chosen.size > 0 && [...chosen].every((f) => f.shape === k), set: () => chosen.forEach((f) => (f.shape = k)) })),
    looks: () => LOOKS.map((l) => ({ name: l.name, on: l === look, set: () => (look = l) })),
    say: () => {
      const c = ideas.find(Boolean);
      return [
        `Planets ${B.planets.filter((p) => p.own === 'us').length} to ${B.planets.filter((p) => p.own === 'them').length}`,
        ...(B.shut.us ? ['Your road is cut, so no ships are coming'] : []),
        ...(c ? [`${Math.round(Math.max(...ideas.map((c) => c?.T ?? 0)))} s`] : ideas.length && !thought.on ? ['No way there from here yet'] : []),
      ];
    },

    draw: (chosen, hover) => {
      if (look.round) roundGrid();
      else squareGrid();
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
        // its axis, and the two edges of the belt that its guns cover
        const { belt } = GUNS[p.level];
        ink(COL.planet, 1.4, 0.9);
        line(see(add(p.pos, p.axis, -1.5)), see(add(p.pos, p.axis, 1.5)));
        if (p.own && p.hp > 0) {
          ink(COL[p.own], 1.2, 0.7);
          for (const s of [-1, 1]) trace(wheel(add(p.pos, p.axis, Math.sin(belt) * 1.9 * s), p.axis, Math.cos(belt) * 1.9), true);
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

      // what an order would do is shown for what you point at, unless they are on their way there already
      const list = [...chosen],
        over = aiming ?? (hover ? target(...hover, chosen) : null),
        t = over && !over.lift && over.fleet?.side !== 'us' && list.length && (aiming || !list.every((f) => f.plan?.to === over.to)) ? over : null;

      const boxes = [];
      for (const f of B.fleets) {
        const m = see(f.pos),
          mine = chosen.has(f),
          col = COL[f.side];
        // how far above or below the planets it is
        const foot = [f.pos[0], f.pos[1], 0],
          full = mine || over?.to === f;
        if (Math.abs(f.pos[2]) > 0.6) {
          const down = see(foot);
          ink(col, 1, full ? 0.6 : look.stalk);
          if (full || look.part === 1) line(m, down);
          else fading([0, 1, 2, 3, 4].map((i) => see(add(foot, [0, 0, f.pos[2]], (i / 4) * 0.4))), look.stalk);
          ink(col, 1, full ? 0.6 : look.stalk);
          if (look.part === 1) hoop(foot, 0.35, 12);
          else spot(down[0], down[1], 2);
        }
        if (f.plan) {
          const l = ahead(f),
            { to } = f.plan;
          ink(mine ? COL.order : col, 1.5, mine && !t ? 0.95 : 0.35);
          trace(l.map(see));
          if (mine && !t) {
            beads(f.plan.path.slice(-l.length));
            const [x, y] = see(l.at(-1));
            circle(x, y, 7);
            if (!to.v && !to.R) {
              // a place has a height, which you can change
              const at = see(to.pos);
              spot(at[0], at[1], 5);
              ink(COL.order, 1, 0.6, [3, 4]);
              line(at, see([to.pos[0], to.pos[1], 0]));
            }
          }
        } else if (f.ring) {
          // the ring it goes round, whichever way it leans
          const c = f.ring.planet?.pos ?? [0, 0, 0];
          ink(mine ? COL.order : col, 1, mine ? 0.55 : full ? 0.5 : look.ring);
          // while a new course is shown, the rings step back for it
          if ((full && !t) || look.part === 1) trace(wheel(c, f.ring.n, f.ring.R, 72), true);
          else fading(arc(c, f.ring.n, f.ring.R, sub(f.pos, c), look.part), look.ring);
        }
        // the outline of its shape
        ink(col, 1, 0.55);
        const rim = (x, r) => wheel(add(f.pos, f.axis, x), f.axis, r, 28, f.u),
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
        for (const s of f.ships) drawShip(s, f.side);
        if (mine) {
          ink(COL.order, 1.6, 1, [4, 4]);
          circle(m[0], m[1], 17);
        }
        const low = Math.max(20, 1.3 * eye.size * eye.near);
        boxes.push([f, m, low]);
        taken.push([m[0] - low * 0.8, m[1] - low * 0.8, low * 1.6, low * 1.6 + 6]);
      }
      drawShots(B.shots, B.bursts);

      // the side you come in from, and the course there
      if (t) {
        // the same courses as a moment ago for as long as they work, so that they do not swap about
        const key = [t.to.name, ...list.map((f) => f.name)].join(),
          same = t.to.name && key === thought.key,
          now = performance.now(),
          turned = aiming?.dir && thought.dir && between(aiming.dir, thought.dir) > 0.5;
        if (!same || turned || now - thought.t > 60) {
          // the sides stay put too, until you pick another
          const sides = same && !aiming?.dir ? thought.sides : dirs(list, t.to, aiming?.dir);
          ideas = courses(list, t.to, sides, same && !turned ? ideas : []);
          thought = { key, to: t.to, sides, t: now, dir: turned || !thought.dir || !same ? aiming?.dir : thought.dir, on: list.every((f) => f.with?.to === t.to) };
        }
        ink(COL.order, 1.5, 0.9);
        for (const c of ideas) {
          if (!c) continue;
          trace(c.path.map(see));
          beads(c.path);
          circle(...see(c.path.at(-1)).slice(0, 2), 7);
        }
        // and what it is aimed at gets there by its own way
        const first = ideas.find(Boolean);
        if (first && (t.fleet || t.planet)) {
          ink('#fff', 1.2, 0.6, [2, 5]);
          trace(track(t.to, Math.round(first.T / TICK)).map(see));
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
            thought.sides.forEach((d) => {
              const [a, b] = [see(add(at, d, BALL)), see(add(at, d, 1.2))];
              ink(COL.order, 2.5);
              line(a, b);
              spot(a[0], a[1], 5);
            });
          }
        }
      } else {
        ideas = [];
        thought = {};
      }

      for (const [f, m, low] of boxes) {
        ink(COL[f.side]);
        label(f, `${f.name} ${f.ships.length - 1}`, m[0], m[1], 20, low);
      }
      for (const p of B.planets) {
        const [x, y, k] = see(p.pos);
        ink('#fff');
        label(p, p.name, x, y, (8 + p.level * 5) * k, undefined, 1);
      }
    },
  };
};
