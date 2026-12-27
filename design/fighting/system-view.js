// ---------- a system, from all of it down to one battle. Far out, fleets are marks and planets are dots.
// Close to a planet its battlefield fades in: every ship, the shapes they fly in, and the sides to attack from
const BALL = 3, // how big the ball is that you pick a side on
  FAR_BALL = 44, // and with the whole system in view, in pixels
  CLOSE = 20; // pixels to a unit, right in a battle
// a circle round any axis
const wheel = (c, axis, r, n = 40, from = [1, 0.3, 0.2]) => {
  const u = square(axis, from),
    v = cross(axis, u);
  return Array.from({ length: n }, (_, i) => see(add(add(c, u, Math.cos((i / n) * TAU) * r), v, Math.sin((i / n) * TAU) * r)));
};
// part of a circle, starting at a place on it, the way of the axis
const arc = (axis, r, from, part, n = 14) => {
  const u = square(axis, from),
    w = cross(axis, u);
  return Array.from({ length: n + 1 }, (_, i) => see(add(mul(u, Math.cos((i / n) * TAU * part) * r), w, Math.sin((i / n) * TAU * part) * r)));
};
// a line that dies away towards its far end
const fading = (points, a) => {
  for (let i = 1; i < points.length; i++) {
    g.globalAlpha = a * (1 - (i - 1) / (points.length - 1));
    line(points[i - 1], points[i]);
  }
};
// the part of a course that is still to come, and a dot for every so many seconds of it
const rest = (f) => [f.pos, ...f.plan.path.slice(Math.ceil((B.t - f.plan.since) / B.tick) + 1)];
const beads = (path) => {
  const every = B.star ? Math.round((2.5 * SYS.size.pace) / B.tick) : 10;
  for (let i = path.length - 1; i > 0; i -= every) spot(...see(path[i]).slice(0, 2), 2);
};
// a round grid whose brighter rings are orbits. It sinks under whatever is in the middle, and a little under each body
const grid = (rings, orbits, edge, dip, a) => {
  const at = (R, x, y) => see([x * R, y * R, dip(x * R, y * R)]),
    ring = (R) => trace(Array.from({ length: 96 }, (_, i) => flat((i / 96) * TAU)).map(([x, y]) => at(R, x, y)), true);
  ink(COL.mesh, 1, 0.24 * a);
  rings.forEach(ring);
  for (let i = 0; i < 32; i++) {
    const [x, y] = flat((i / 32) * TAU);
    trace(Array.from({ length: 21 }, (_, j) => (i % 2 ? 0.3 : 0.05) + (j / 20) * (i % 2 ? 0.7 : 0.95)).map((s) => at(s * edge, x, y)));
  }
  ink(COL.mesh, 1.4, 0.5 * a);
  orbits.forEach(ring);
};
const DUST = Array.from({ length: 260 }, () => [unit([Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]), 0.15 + Math.random() * 0.4]);

const systemView = () => {
  let size = SIZES[1],
    spotOn = null, // what the view follows: {body} or {fleet}, or the star
    apartBy = [0, 0, 0], // how far the middle of the view is from it
    zoom = null, // {near, on} the zoom it is going to, and what stays still on the screen meanwhile. With no `on`, the middle goes to what it follows
    reach = new Map(), // for each enemy on its way, the soonest that the leads selected could catch it
    battles = [], // the ones that are coming
    routing = false, // time stops while you choose where fleets go, or which side to come in from
    flowing = 1, // how much of its speed time has, so that it stops and starts gently
    aiming = null, // {to, dir, off} while you hold a target, or {lift} while you raise or lower a place
    ideas = [], // [{f, c, ...}] the courses the leads selected would take
    thought = {}, // what they were for
    marks = [], // where the marks of fleets and planets are on the screen
    // how far ahead you are looking, in ticks. It goes to when you would get to what you point at, and stays there until
    // you point at something else
    ahead = { to: 0, at: 0 },
    later = [], // the marks of where things will be
    // the trip you are choosing: the `goal`, the `sides` you picked for some leads, who else goes along (`joined`), the
    // soonest it may end as `at`, and what that comes to: `ideas`, the courses, that all end `n` ticks from now. Nothing
    // is sent while it is `changed`. When it is not, it is what the leads selected are doing already
    trip = null,
    crew = [], // the leads it is for
    looked = false, // whether they were looked up already
    seen = -1, // the time of the last picture
    pulling = null; // {f, from, x, y} while you turn the side that a fleet comes in from, or {y, z} for the height of a place

  const scale = () => eye.size * eye.near,
    // how far in the view is, from 0 where fleets are marks to 1 where they are ships
    close = () => Math.max(0, Math.min(1, Math.log(scale() / 4) / Math.log(9 / 4))),
    // the battlefield you are in
    here = () => (close() > 0.5 && spotOn?.body && SYS.bodies.includes(spotOn.body) ? spotOn.body.field : null),
    mine = () => fields().some((z) => fought(z) && z.fleets.some((f) => f.side === 'us')),
    // time goes faster the further out you are
    pace = () => {
      const far = Math.max(0, Math.min(1, Math.log(CLOSE / 1.6 / scale()) / Math.log(CLOSE / 1.6 / eye.size)));
      return size.pace ** (far * (mine() ? 0.6 : 1));
    };

  // ---------- the camera
  const at = () => {
    if (spotOn?.fleet) {
      const f = spotOn.fleet;
      if (f.lead.hp <= 0) spotOn = null;
      else if (f.in !== SYS) spotOn = { body: f.in.planet };
      else return f.pos;
    }
    if (spotOn?.body && !SYS.bodies.includes(spotOn.body)) spotOn = null;
    return spotOn?.body?.pos ?? [0, 0, 0];
  };
  // follow something else. That never moves the view by itself
  const follow = (what) => {
    const was = add(at(), apartBy);
    spotOn = what;
    apartBy = sub(was, at());
  };
  // all of it is drawn at a size that goes with the zoom, so moving the middle towards a point as much as the zoom
  // grows keeps that point exactly where it is on the screen
  const glide = (dt) => {
    if (zoom) {
      const was = eye.near,
        { near, on } = zoom,
        done = Math.abs(Math.log(near / was)) < 0.004;
      eye.near = done ? near : was * Math.exp(Math.log(near / was) * Math.min(1, dt * (on ? 14 : 3.4)));
      if (on) {
        const still = sub(on(), at());
        apartBy = add(still, sub(apartBy, still), was / eye.near);
        if (done) zoom = null;
      } else {
        const left = 1 / was - 1 / near;
        apartBy = mul(apartBy, Math.abs(left) * near > 0.03 ? Math.min(1, Math.max(0, (1 / eye.near - 1 / near) / left)) : Math.exp(-dt * 6));
        if (done && len(apartBy) * scale() < 1) zoom = null;
      }
      // up close it goes along with whatever is there, and far out with the star
      if (close() < 0.1 && spotOn && on && near < was) follow(null);
      const by = close() > 0.15 && !spotOn && SYS.bodies.find((b) => apart(b.pos, add(at(), apartBy)) < EDGE * 2);
      if (by) follow({ body: by });
    }
    // zooming all the way out brings the star back to the middle. Otherwise the view can go anywhere in the system
    const mid = add(at(), apartBy),
      most = SYS.outer * (zoom?.on && zoom.near < eye.near ? 1 - 1 / eye.near : 1);
    if (len(mid) > most && !(zoom && !zoom.on)) apartBy = sub(mul(mid, most / len(mid)), at());
    eye.mid = add(at(), apartBy);
  };
  const fly = (t) => {
    if (t.body || t.fleet) follow(t.fleet ? { fleet: t.fleet } : { body: t.body });
    zoom = { near: CLOSE / eye.size };
  };
  const out = () => {
    follow(null);
    zoom = { near: 1 };
  };
  const wheelTo = (x, y, by) => {
    const near = Math.max(1, Math.min(34 / eye.size, (zoom?.on ? zoom.near : eye.near) * by)),
      z = here(),
      m = z ? null : (nearest(x, y, 24, 'body') ?? nearest(x, y, 24)),
      // up close, a fleet or the planet
      o = z
        ? within(z, () => {
            const on = (p, r) => Math.hypot(see(p)[0] - x, see(p)[1] - y) < r;
            return z.fleets.find((f) => on(f.pos, 26)) ?? (z.core && on([0, 0, 0], GLOBE * scale() + 24) ? z.planet : null);
          })
        : m && (m.body ?? (m.fleet.in === SYS ? m.fleet : m.fleet.in.planet));
    // what is under the pointer: a planet, a fleet, or else the level it lies on
    if (o) {
      const last = () => (fleetTo(o) ? (o.lead.hp > 0 ? whole(o) : null) : SYS.bodies.includes(o) ? o.pos : null);
      zoom = { near, on: () => last() ?? eye.mid };
      // going in, it goes along with that from now on
      if (by > 1) follow(fleetTo(o) && o.in === SYS ? { fleet: o } : { body: fleetTo(o) ? o.in.planet : o });
    } else {
      const p = z ? within(z, () => ground(x, y)) : ground(x, y),
        wide = eye.wide / scale(),
        spot = p && (z ? add(p, z.pos) : p),
        flat = add(eye.mid, unturn([(x - eye.wide / 2) / scale(), (eye.high / 2 - y) / scale(), 0])),
        // it moves along with what the view follows now, whatever it follows later
        body = spotOn?.body ?? spotOn?.fleet,
        base = () => body?.pos ?? [0, 0, 0],
        rel = sub(spot && apart(spot, eye.mid) < wide ? spot : flat, base());
      zoom = { near, on: () => add(base(), rel) };
    }
  };
  const pan = (dx, dy) => {
    zoom = null;
    apartBy = add(apartBy, unturn([-dx / scale(), dy / scale(), 0]));
  };
  // draws, or works something out, with a battlefield's own middle as the middle
  const within = (z, act) => {
    const was = [eye.mid, B];
    eye.mid = sub(eye.mid, z.pos);
    B = z;
    const x = act();
    [eye.mid, B] = was;
    return x;
  };

  // ---------- what is under the pointer
  const nearest = (x, y, room, kind) => {
    let best = null;
    for (const m of marks) {
      if (kind && !m[kind]) continue;
      const d = Math.hypot(m.x - x, m.y - y) - (m.fleet ? 3 : 0);
      if (d < room) [best, room] = [m, d];
    }
    return best;
  };
  const target = (x, y, chosen) => {
    const z = here(),
      dot = (to) => {
        const [a, b] = see(to.pos);
        return Math.hypot(a - x, b - y) < 16 ? { lift: to, to, z, x: a, y: b } : null;
      },
      places = (space) => [...chosen].filter((f) => f.in === space && f.plan && !fleetTo(f.plan.to) && !f.plan.to.body).map((f) => f.plan.to);
    if (z)
      return within(z, () => {
        for (const to of places(z)) if (dot(to)) return dot(to);
        let best = null,
          d = 26;
        for (const o of [...(z.core ? [z.core] : []), ...z.fleets]) {
          const [a, b] = see(o.pos),
            e = Math.hypot(a - x, b - y) - (o.core ? GLOBE * scale() - 10 : 8);
          if (e < d) [best, d] = [{ ...(o.core ? { core: o, body: z.planet } : { fleet: o }), to: o, z, x: a, y: b }, e];
        }
        if (best) return best;
        const p = ground(x, y);
        return p && len(p) < 12 && len(p) > 4 ? { to: { pos: p }, z, x, y } : null;
      });
    // a battle that is coming can be joined, at the time it starts
    if (close() < 0.5)
      for (const b of battles) {
        const [a, c] = see(b.pos);
        if (Math.hypot(a - x, c - y) < 16) return { to: b.to, ...(b.to.field ? { body: b.to } : { fleet: b.to, when: SYS.t + b.left }), battle: b, x: a, y: c };
      }
    // the ball at the end of a trip, unless you point at where it is going to as it is now
    const c = trip && close() < 0.5 && ballAt(),
      m = nearest(x, y, 24);
    if (c && !(m?.body === trip.to && Math.hypot(m.x - x, m.y - y) < 12)) {
      const f = handleAt(x, y);
      if (f) {
        const [a, b] = handle(trip.ideas.find((i) => i.f === f).dir);
        return { turns: f, to: trip.goal, x: a, y: b };
      }
      if (Math.hypot(c[0] - x, c[1] - y) < FAR_BALL) return { ball: true, to: trip.goal, x: c[0], y: c[1] };
    }
    if (m) return { ...m, to: m.body ?? m.fleet };
    // while you choose, where something will be by then is as good
    if (trip?.changed) for (const g of later) if (Math.hypot(g.x - x, g.y - y) < 16) return { ...g, to: g.body ?? g.fleet };
    // the way an enemy is going is as good to point at as the enemy: that is where to meet it
    let on = null,
      d = 14;
    if (close() < 0.5)
      for (const e of SYS.fleets) {
        const first = reach.get(e)?.n;
        if (e.side === 'us' || !e.plan || !first) continue;
        const now = (SYS.t - e.plan.since) / SYS.tick;
        for (let i = 0; i < e.plan.path.length - 1 - now; i += 2) {
          const [a, c] = see(onCourse(e.plan, now + i).p),
            far = Math.hypot(a - x, c - y);
          if (far < d) [on, d] = [{ e, i: Math.max(i, first), now }, far];
        }
      }
    if (on) {
      const [a, c] = see(onCourse(on.e.plan, on.now + on.i).p);
      return { fleet: on.e, to: on.e, when: SYS.t + on.i * SYS.tick, x: a, y: c };
    }
    const p = close() < 0.5 && ground(x, y);
    return p && len(p) < SYS.lane[1] && len(p) > SYS.lane[0] ? { to: { pos: p }, x, y } : null;
  };

  // ---------- orders. The first fleet comes in from the side you pick, and the others spread out round the far side
  const spread = (list, to, dir) => {
    if (!fleetTo(to) && !to.core) {
      const u = unit(to.pos),
        far = B.star ? 7 : 2.8;
      return list.map((f, i) => mul(square(u, [0, 0, 1]), Math.ceil(i / 2) * (i % 2 ? far : -far)));
    }
    if (friendly({ side: 'us' }, to)) return list.map((f) => unit(sub(f.pos, to.pos)));
    if (list.length === 1) return [dir ?? unit(sub(list[0].pos, to.pos))];
    const first = dir ?? weakSides(to)[0] ?? unit(sub(list[0].pos, to.pos)),
      side = square(first, [0, 0, 1]);
    return list.map((_, i) => [first, mul(first, -1), side, mul(side, -1), cross(first, side)][i % 5]);
  };
  // the same sides, but none so close together that you can't tell them apart
  const fan = (dirs) => {
    const l = [];
    for (let dir of dirs) {
      for (let i = 0; i < 6; i++) {
        const near = l.find((d) => between(d, dir) < 0.55);
        if (near) dir = towards(near, square(near, dir), 0.6);
      }
      l.push(dir);
    }
    return l;
  };
  // the ways for some fleets to get somewhere across the system, all at once. `sides` are the ones already picked
  const planFor = (list, goal, sides = new Map(), was) => {
    B = SYS;
    const to = goal.in && goal.in !== SYS ? goal.in.planet : goal,
      go = list.filter((f) => f.in !== to.field),
      ghosts = go.map(outside),
      left = to.plan ? Math.floor(to.plan.path.length - 1 - (SYS.t - to.plan.since) / SYS.tick) - 6 : LONGEST;
    if (!go.length) return null;
    const own = to.field ? fan(ghosts.map((f) => entry(f, to))) : spread(ghosts, to),
      picks = go.map((f, i) => sides.get(f) ?? { dir: own[i] }),
      slowest = (ways) => Math.max(...ways.map((w) => w.n));
    let ways = waysTo(go, to, picks, was);
    // with no time to go round a fleet, they slip to that side of it as they get there
    if (slowest(ways) > left && fleetTo(to) && picks.some((p) => p.firm)) ways = waysTo(go, to, picks.map(({ dir }) => ({ dir })), was);
    const low = slowest(ways);
    // an enemy that they can't catch on its way is met where it is going
    if (low > left) return !sides.size && to.plan?.to.field ? planFor(list, to.plan.to) : null;
    return low < Infinity ? { goal, to, ways, low } : null;
  };
  const ideasOf = ({ goal, to, ways }, n) => arriveAt(ways, n).map((c, i) => ({ f: ways[i].f, z: SYS, to, dir: c?.dir ?? ways[i].dir, c, next: to !== goal ? { to: goal, dir: ways[i].dir } : null }));
  // what an order would do: a course for each fleet, in its battlefield or across the system to it
  const offer = (list, t, dir, was) => {
    const old = (f) => was.find((i) => i.f === f && i.c)?.c,
      side = (f) => was.find((i) => i.f === f)?.dir;
    if (t.z) {
      const all = within(t.z, () => (dir || was.length !== list.length ? spread(list.map((f) => (f.in === t.z ? f : { ...f, pos: sub(whole(f), t.z.pos) })), t.to, dir) : list.map(side))),
        near = list.filter((f) => f.in === t.z),
        at = (f) => all[list.indexOf(f)],
        cs = within(t.z, () => courses(near, t.to, near.map(at), near.map(old)));
      return list.map((f) => {
        if (f.in === t.z) return { f, z: t.z, to: t.to, dir: at(f), c: cs[near.indexOf(f)], on: f.with?.to === t.to };
        const body = t.z.planet;
        return { f, z: SYS, to: body, dir: at(f), next: { to: t.to, dir: at(f) }, c: passage(f, body, fleetTo(t.to) || t.to.core ? unit(add(at(f), entry(outside(f), body))) : null, { was: old(f) }) };
      });
    }
    const plan = planFor(list, t.to);
    return plan ? ideasOf(plan, Math.max(plan.low, t.when ? Math.round((t.when - SYS.t) / SYS.tick) : 0)) : list.map((f) => ({ f, z: SYS, c: null }));
  };
  // which order this is, whatever way it is pointed at
  const about = (list, t) => [t.to.name || t.to.pos.map((x) => Math.round(x * scale())), !!t.z, t.when && Math.round(t.when / SYS.tick / 4), ...list.map((f) => f.name)].join();
  // what was shown is what happens
  const go = (list, t, dir) => {
    const plans = thought.key === about(list, t) && ideas.length ? ideas : offer(list, t, dir, []);
    for (const { f, z, to, dir, c, next } of plans) {
      if (z !== SYS) {
        within(z, () => order(f, to, dir, c));
        // told to go somewhere empty, it waits there
        f.stay = !fleetTo(to) && !to.core;
      } else if (c) {
        f.stay = false;
        dispatch(f, to, dir, c, next);
      }
    }
    ideas = [];
    thought = {};
  };

  // ---------- a trip across the system. You pick where, from which side and who goes together, and it goes once you say so
  const ticksLeft = (f) => f.plan.path.length - 1 - (SYS.t - f.plan.since) / SYS.tick;
  // your fleets that are on their way there already. They wait for each other unless you say not to
  const mates = () => SYS.fleets.filter((f) => f.side === 'us' && !crew.includes(f) && f.plan?.to === trip.to).map((f) => ({ f, left: ticksLeft(f), on: trip.joined.get(f) ?? ticksLeft(f) > trip.low / 2 }));
  // works out the courses. Everyone gets there when the slowest can, and nobody on their way is told to hurry
  const settle = () => {
    const along = mates().filter((m) => m.on),
      ideas = ideasOf(trip, Math.round(Math.max(trip.low, trip.at, ...along.map((m) => m.left)))),
      n = Math.max(...ideas.map((i) => i.c?.n ?? 0)),
      early = along.filter((m) => m.left < n - 1).map(({ f }) => ({ ...ideasOf({ ...trip, ways: waysTo([f], trip.to, [f.plan]) }, n)[0], next: f.next, mate: true }));
    Object.assign(trip, { t: SYS.t, n, ideas: [...ideas, ...early] });
  };
  const plan = (list, goal, { sides = new Map(), joined = new Map(), at = 0, ways } = {}) => {
    // if there is no way there from a side, it stays as it was
    const p = planFor(list, goal, sides, ways) ?? (sides.size && trip?.goal === goal ? null : undefined);
    if (p === null) return Object.assign(trip, { t: SYS.t, stuck: true });
    trip = p ? { ...p, sides, joined, at, changed: true } : null;
    if (trip) settle();
  };
  // changes something about the trip, and keeps the rest
  const alter = (list, more) => plan(list, more.goal ?? trip.goal, { ...trip, ...more });
  const join = (f) => {
    // who goes along now stays as it is
    const joined = new Map(mates().map((m) => [m.f, m.on]));
    alter(crew, { joined: joined.set(f, !joined.get(f)) });
  };
  // what they are doing already, if that is one thing
  const lookUp = (list) => {
    const plans = list.map((f) => f.in === SYS && f.plan),
      to = plans[0]?.to;
    if (!plans.every((p) => p && p.to === to)) return null;
    const ideas = plans.map((plan, i) => {
        const now = (SYS.t - plan.since) / SYS.tick,
          end = plan.path.length - 1,
          path = Array.from({ length: Math.max(2, Math.ceil(end - now) + 1) }, (_, i) => onCourse(plan, Math.min(end, now + i)).p),
          pass = plan.pass && plan.pass.n > now ? { ...plan.pass, n: plan.pass.n - now } : null;
        return { f: list[i], z: SYS, to: plan.to, dir: plan.dir, c: { ...plan, path, n: path.length - 1, T: (path.length - 1) * SYS.tick, pass } };
      }),
      n = Math.max(...ideas.map((i) => i.c.n)),
      along = SYS.fleets.filter((f) => !list.includes(f) && f.plan?.to === to);
    // the sides they come in from, and who gets there at the same time
    return { goal: to, to, low: 0, at: 0, n, ideas, sides: new Map(list.map((f) => [f, f.plan])), joined: new Map(along.map((f) => [f, Math.abs(ticksLeft(f) - n) < 2])), t: SYS.t, changed: false };
  };
  // keeps the trip up with the leads selected, and with time, which takes a moment to stop
  const keepUp = (list) => {
    if (crew.length !== list.length || crew.some((f, i) => f !== list[i])) {
      const go = trip?.changed && list.some((f) => crew.includes(f)) && trip;
      [crew, trip, looked] = [list, null, false];
      if (go) plan(list, go.goal, go);
    }
    if (trip?.changed) trip.t !== SYS.t && alter(list, {});
    else if (SYS.t !== seen) [trip, looked] = [null, false];
    else if (!looked && list.length && close() < 0.5) [trip, looked] = [lookUp(list), true];
    seen = SYS.t;
  };
  const leave = () => {
    if (!trip?.changed) return false;
    B = SYS;
    for (const { f, to, dir, c, next } of trip.ideas) {
      if (!c) continue;
      f.stay = false;
      dispatch(f, to, dir, c, next);
    }
    trip = null;
    return true;
  };
  // where they will be when they get there
  const arriving = () => see(trip.ideas.find((i) => i.c)?.c.path.at(-1) ?? [NaN, NaN, NaN]);
  const choosing = (chosen) => !!aiming || (chosen.size > 0 && (close() < 0.5 || !!trip?.changed));
  const undo = () => {
    if (!trip?.changed) return false;
    [trip, looked] = [null, false];
    return true;
  };
  // which way you mean by a place on a ball of a size, from its middle: the near half out to its rim, and the far half
  // from there on
  const pointing = ([x, y], R) => {
      const d = Math.hypot(x, y) / R,
        a = d < 1 ? Math.asin(d) : Math.min(1, d / 2) * Math.PI,
        s = d > 0.01 ? Math.sin(a) / (d * R) : 0;
      return unit(unturn([x * s, -y * s, -Math.cos(a)]));
    },
    // and the place that means a direction
    pointer = (dir, R) => {
      const [x, y, z] = turn(add(eye.mid, dir)),
        across = Math.hypot(x, y),
        d = z < 0 ? across : (2 * (Math.PI - Math.asin(Math.min(1, across)))) / Math.PI;
      return across > 0.01 ? [(x / across) * d * R, (-y / across) * d * R] : [0, z < 0 ? 0 : 2 * R];
    };
  // the ball round where a trip ends, unless that is an empty place
  const ballAt = () => ((trip.to.body || fleetTo(trip.to)) && trip.ideas.some((i) => i.c) ? see(track(trip.to, trip.n + 1)[trip.n]) : null),
    HANDLE = FAR_BALL * 1.35, // how far out the marks are that you turn
    handle = (dir) => {
      const [x, y] = ballAt(),
        [a, b] = turn(add(eye.mid, dir));
      return [x + a * HANDLE, y - b * HANDLE];
    },
    handleAt = (x, y) => trip.ideas.filter((i) => i.c && !i.mate).map(({ f, dir }) => [f, Math.hypot(handle(dir)[0] - x, handle(dir)[1] - y)]).filter(([, d]) => d < 16).sort((a, b) => a[1] - b[1])[0]?.[0];
  const face = (f, dir) => alter(crew, { sides: new Map(trip.sides).set(f, { dir, firm: true }) });

  // ---------- the whole system
  // a ring shared out by who is stronger
  const shares = (x, y, r, { us, them }, wide, a, dash = []) => {
    ink(COL.them, wide, a, dash);
    circle(x, y, r);
    ink('#000', wide + 1, a);
    circle(x, y, r, us / (us + them));
    ink(COL.us, wide, a, dash);
    circle(x, y, r, us / (us + them));
  };
  // seconds, at the speed time goes now
  const soon = (secs) => `${Math.max(1, Math.round(secs / pace()))} s`;
  // where everything will be when you get there
  const drawLater = (chosen, a) => {
    const n = ahead.at,
      t = SYS.t + n * SYS.tick,
      there = new Map();
    later = [];
    const hollow = (f, x, y) => {
      ink(COL[f.side], 1.2, 0.75 * a, [2, 2]);
      trace([[x, y - 6], [x + 4.5, y], [x, y + 6], [x - 4.5, y]], true);
      if (f.side !== 'us') later.push({ fleet: f, x, y });
    };
    for (const f of SYS.fleets) {
      if (chosen.has(f)) continue;
      const left = f.plan ? f.plan.path.length - 1 - (SYS.t - f.plan.since) / SYS.tick : Infinity;
      if (left <= n && f.plan.to.field) {
        there.set(f.plan.to, [...(there.get(f.plan.to) ?? []), f]);
        continue;
      }
      const [x, y] = see(track(f, Math.ceil(n) + 1)[Math.round(n)]);
      hollow(f, x, y);
    }
    for (const b of SYS.bodies) {
      const p = bodyAt(b, t),
        [x, y] = see(p),
        // the stretch of its orbit until then
        part = Array.from({ length: 17 }, (_, i) => see(bodyAt(b, SYS.t + (i / 16) * n * SYS.tick)));
      // a planet they swing past is shown when they do
      if (b.adrift || ideas.some((i) => i.c?.pass?.body === b)) continue;
      ink(COL.planet, 1.2, 0.45 * a);
      trace(part);
      ink(b.field.core.own ? COL[b.field.core.own] : COL.planet, 1.5, 0.9 * a, [3, 3]);
      circle(x, y, 8);
      later.push({ body: b, x, y });
      ink('#fff', 1, 0.6 * a);
      // the window says its name when the trip ends there
      if (b !== trip?.to) g.fillText(b.name, x + 13, y + 5);
      const l = [...b.field.fleets.filter((f) => !chosen.has(f)), ...(there.get(b) ?? [])];
      l.forEach((f, i) => hollow(f, x + (i - (l.length - 1) / 2) * 13, y + 20));
    }
  };
  // a planet where it will be when a fleet swings past it
  const drawPass = ({ body, n, pos }, a) => {
    const [x, y] = see(pos);
    ink(COL.planet, 2, a);
    trace(Array.from({ length: 25 }, (_, i) => see(bodyAt(body, SYS.t + (i / 24) * n * SYS.tick))));
    spot(x, y, 6);
    ink(COL.order, 1.5, a);
    circle(x, y, 10);
    ink('#fff', 1, a);
    g.fillText(`${body.name}, ${soon(n * SYS.tick)}`, x + 15, y + 19);
  };
  const drawComing = (b, a) => {
    const [x, y] = see(b.pos);
    if (x !== x) return;
    shares(x, y, 11, b.sides, 2.4, a, [3, 2]);
    ink('#fff', 1, a);
    g.fillText(soon(b.left), x + 16, y - 7);
    taken.push([x - 12, y - 12, 24, 24]);
  };
  const mark = (f, x, y, chosen, a) => {
    ink(COL[f.side], 1.5, a);
    g.beginPath();
    for (const [dx, dy] of [[0, -7], [5, 0], [0, 7], [-5, 0]]) g.lineTo(x + dx, y + dy);
    g.closePath();
    f.side === 'us' ? g.fill() : g.stroke();
    if (chosen.has(f)) {
      ink(COL.order, 1.5, a, [4, 4]);
      circle(x, y, 12);
    }
    marks.push({ fleet: f, x, y });
    taken.push([x - 8, y - 8, 16, 16]);
  };
  const drawSystem = (chosen, busy, a) => {
    const { k } = size,
      well = (x, y) => -45 * k * Math.exp(-Math.hypot(x, y) / (24 * k));
    grid([12, 34, 120, 163, 262, 330].map((R) => R * k), SYS.bodies.filter((b) => !b.adrift).map((b) => b.R), 330 * k, well, 0.35 + 0.65 * a);
    const [sx, sy, sk] = see([0, 0, 0]);
    ink('#fff');
    spot(sx, sy, Math.max(3, Math.min(400, Math.max(7, 7 * scale()) * sk)));

    // fleets on their way, or waiting out in the open
    for (const f of SYS.fleets) {
      const on = chosen.has(f),
        full = on && !busy;
      ink(on ? COL.order : COL[f.side], 1.5, full ? 0.95 : 0.4);
      if (f.plan) {
        const l = rest(f),
          { to } = f.plan;
        trace(l.map(see));
        // the stretch where it can be caught, from the soonest on
        const first = reach.get(f)?.n;
        if (first && a) {
          const open = l.slice(first).map(see),
            [x, y] = open[0] ?? [NaN, NaN];
          ink(COL.them, 2.4, a);
          trace(open);
          ink(COL.order, 2, a);
          line([x - 5, y - 5], [x + 5, y + 5]);
          line([x - 5, y + 5], [x + 5, y - 5]);
        }
        if (full) {
          beads(l);
          if (!fleetTo(to) && !to.body) {
            const p = see(to.pos);
            spot(p[0], p[1], 5);
            ink(COL.order, 1, 0.6, [3, 4]);
            line(p, see([to.pos[0], to.pos[1], 0]));
          }
        }
      } else if (full) trace(wheel([0, 0, 0], f.ring.n, f.ring.R, 72), true);
      else fading(arc(f.ring.n, f.ring.R, f.pos, 0.1), 0.4);
      const [x, y] = see(f.pos);
      if (x === x) mark(f, x, y, chosen, 1);
    }

    for (const b of SYS.bodies) {
      const [x, y, q] = see(b.pos),
        z = b.field;
      if (x !== x) continue;
      const big = GLOBE * scale() * q;
      marks.push({ body: b, x, y });
      if (z.core && b.field !== here()) {
        ink(COL.planet);
        spot(x, y, Math.max(4, big));
        taken.push([x - 12, y - 12, 24, 24]);
        if (z.core.own) {
          ink(COL[z.core.own], 2, a);
          circle(x, y, Math.max(9, big + 5));
        }
      }
      if (!a) continue;
      // a fight is a ring that is shared out by who is stronger there
      const r = 17,
        [us, them] = ['us', 'them'].map((s) => weight(fleetsIn(z, s)) + (z.core?.own === s && z.core.hp > 0 ? 6 : 0));
      if (fought(z)) shares(x, y, r * (1 + 0.12 * Math.sin(performance.now() / 160)), { us, them }, 3, a);
      // who is there, yours first
      ['us', 'them'].forEach((s, row) => {
        const l = fleetsIn(z, s),
          up = row && fleetsIn(z, 'us').length ? 1 : 0;
        l.forEach((f, i) => mark(f, x + (i - (l.length - 1) / 2) * 16, y + r + 13 + up * 19, chosen, a));
      });
      ink('#fff', 1, a);
      if (b.name) g.fillText(b.name, x + r + 5, y + 5);
    }
  };

  // ---------- one battlefield
  const drawField = (z, chosen, t, over, a) => {
    const s = scale(),
      moons = z.bodies,
      shade = (n) => n * a;
    if (z.core) grid([3.2, 5, 6.5, EDGE], moons.length ? moons.map((m) => m.R) : [9], EDGE, (x, y) => -3 * Math.exp(-Math.hypot(x, y) / 2.4) - moons.reduce((n, m) => n + 0.5 * Math.exp(-Math.hypot(x - m.pos[0], y - m.pos[1])), 0), a);
    else {
      ink(COL.mesh, 1, shade(0.4));
      hoop([0, 0, 0], EDGE);
      hoop([0, 0, 0], EDGE / 2);
    }
    for (const m of moons) {
      const [x, y, k] = see(m.pos);
      ink(COL.planet, 1, a);
      spot(x, y, 0.4 * s * k);
    }
    const deep = (p) => turn(p)[2],
      mid = deep([0, 0, 0]),
      boxes = [];
    const drawPlanet = () => {
      const p = z.core,
        [x, y, k] = see(p.pos),
        R = GLOBE * s * k,
        // only the half of a circle on it that faces you
        half = (c, r) => {
          const l = wheel(c, p.axis, r, 48),
            u = square(p.axis, [1, 0.3, 0.2]),
            v = cross(p.axis, u),
            on = l.map((_, i) => deep(add(add(c, u, Math.cos((i / 48) * TAU) * r), v, Math.sin((i / 48) * TAU) * r)) < mid);
          l.forEach((q, i) => on[i] && line(q, l[(i + 1) % 48]));
        },
        { belt } = GUNS[p.level];
      ink('#000', 1, a);
      spot(x, y, R);
      ink(COL.planet, 1.8, a);
      circle(x, y, R);
      line(see(mul(p.axis, GLOBE)), see(mul(p.axis, GLOBE + 0.9)));
      line(see(mul(p.axis, -GLOBE)), see(mul(p.axis, -GLOBE - 0.9)));
      // the belt that its guns cover
      ink(p.own ? COL[p.own] : COL.planet, 1.3, shade(p.own && p.hp > 0 ? 0.9 : 0.4));
      for (const e of [-1, 1]) half(mul(p.axis, Math.sin(belt) * GLOBE * e), Math.cos(belt) * GLOBE);
      if (p.own) {
        for (let i = 0; i <= p.level; i++) {
          const part = Math.max(0, Math.min(1, (p.hp / GUNS[p.level].hp) * (p.level + 1) - i));
          ink(COL[p.own], 1, shade(0.35));
          circle(x, y, R + 6 + i * 5);
          ink(COL[p.own], 2.4, a);
          if (part) circle(x, y, R + 6 + i * 5, part);
        }
      }
      if (p.hold > 0) {
        ink(COL[p.taker], 4, a);
        circle(x, y, R + 6, p.hold);
      }
      taken.push([x - R, y - R, R * 2, R * 2]);
      ink('#fff', 1, a);
      label(p, p.name, x, y, R + 8 + p.level * 5, undefined, 1);
    };
    const drawFleet = (f) => {
      const m = see(f.pos),
        on = chosen.has(f),
        col = COL[f.side],
        full = on || over?.to === f,
        foot = [f.pos[0], f.pos[1], 0];
      // how far above or below the level it is
      if (Math.abs(f.pos[2]) > 0.6) {
        const down = see(foot);
        ink(col, 1, shade(0.6));
        if (full) line(m, down);
        else fading([0, 1, 2, 3, 4].map((i) => see(add(foot, [0, 0, f.pos[2]], (i / 4) * 0.4))), shade(0.6));
        g.globalAlpha = shade(0.6);
        spot(down[0], down[1], 2);
      }
      if (f.plan) {
        const l = rest(f),
          { to } = f.plan;
        ink(on ? COL.order : col, 1.5, shade(on && !t ? 0.95 : 0.35));
        trace(l.map(see));
        if (on && !t) {
          beads(l);
          const e = see(l.at(-1));
          circle(e[0], e[1], 7);
          if (!fleetTo(to) && !to.core) {
            // a place has a height, which you can change
            const p = see(to.pos);
            spot(p[0], p[1], 5);
            ink(COL.order, 1, shade(0.6), [3, 4]);
            line(p, see([to.pos[0], to.pos[1], 0]));
          }
        }
      } else if (f.ring && z.pull) {
        // the ring it goes round. While a new course is shown, it steps back for it
        ink(on ? COL.order : col, 1, shade(0.5));
        if (full && !t) trace(wheel([0, 0, 0], f.ring.n, f.ring.R, 72), true);
        else fading(arc(f.ring.n, f.ring.R, f.pos, 0.2), shade(0.55));
      }
      // the outline of its shape
      ink(col, 1, shade(0.55));
      const rim = (x, r) => wheel(add(f.pos, f.axis, x), f.axis, r, 28, f.u),
        e = f.shape === 'cone' ? rim(-1.1, 1.35) : f.shape === 'cylinder' ? rim(-1.6, 0.95) : null;
      if (f.shape === 'cone') {
        const tip = see(add(f.pos, f.axis, 1.6));
        trace(e, true);
        for (let i = 0; i < 28; i += 7) line(e[i], tip);
      } else if (f.shape === 'cylinder') {
        const b = rim(1.6, 0.95);
        trace(e, true);
        trace(b, true);
        for (let i = 0; i < 28; i += 7) line(e[i], b[i]);
      } else circle(m[0], m[1], (0.8 + 0.24 * Math.sqrt(f.ships.length)) * s * m[2]);
      if (a > 0.4) for (const x of f.ships) drawShip(x, f.side);
      if (on) {
        ink(COL.order, 1.6, a, [4, 4]);
        circle(m[0], m[1], 17);
      }
      const low = Math.max(20, 1.3 * s);
      boxes.push([f, m, low]);
      taken.push([m[0] - low * 0.8, m[1] - low * 0.8, low * 1.6, low * 1.6 + 6]);
    };
    // what is behind the planet is hidden by it
    for (const f of z.fleets) if (z.core && deep(f.pos) > mid) drawFleet(f);
    if (z.core) drawPlanet();
    for (const f of z.fleets) if (!z.core || deep(f.pos) <= mid) drawFleet(f);
    if (a > 0.4) drawShots(z.shots, z.bursts);
    return () => {
      for (const [f, m, low] of boxes) {
        ink(COL[f.side], 1, a);
        label(f, `${f.name} ${f.ships.length - 1}`, m[0], m[1], 20, low);
      }
    };
  };
  // a ball round something, with where it is weak on it, and the sides that fleets come in from
  const drawBall = (o, at, R, weak, a = 1) => {
    const mid = turn(at)[2],
      wide = weak.length && softness(o);
    for (const w of weak) {
      const near = turn(add(at, w))[2] < mid;
      ink(COL.planet, near ? 1.8 : 1.2, (near ? 1 : 0.45) * a, near ? [] : [3, 4]);
      for (const part of [0.15, 0.43, 0.71, 1]) trace(wheel(add(at, w, Math.cos(part * wide) * R), w, Math.sin(part * wide) * R, 28), true);
    }
    const [x, y, k] = see(at);
    ink('#fff', 1, 0.5 * a);
    circle(x, y, R * scale() * k);
  };
  // where something will be weak, n ticks from now. A fleet on its way points where it goes
  const weakThen = (o, n) => {
    if (!fleetTo(o) || !o.plan) return weakSides(o);
    const [p, q] = track(o, n + 1).slice(n);
    return weakSides({ ...o, axis: unit(sub(q, p)) });
  };
  const drawSides = (a) => {
    const { to, n, ideas } = trip,
      at = track(to, n + 1)[n],
      [x, y, k] = see(at),
      o = to.field?.core ?? to,
      several = ideas.length > 1;
    drawBall(o, at, FAR_BALL / (scale() * k), o.own === 'us' ? [] : weakThen(o, n), 0.8 * a);
    for (const { f, dir, c, mate } of [...ideas, ...mates().filter((m) => !ideas.some((i) => i.f === m.f)).map(({ f }) => ({ f, dir: f.plan.dir, c: f.plan, mate: true }))]) {
      if (!c) continue;
      const [hx, hy] = handle(dir),
        far = turn(add(eye.mid, dir))[2] > 0,
        // an arrow from the mark to the ball
        to = (s) => [x + (hx - x) * s, y + (hy - y) * s],
        [tx, ty] = to(0.62),
        l = Math.max(1, Math.hypot(hx - x, hy - y)),
        [ux, uy] = [(hx - x) / l, (hy - y) / l];
      ink(mate ? COL.us : COL.order, 2, (far ? 0.55 : 1) * a, far ? [3, 3] : []);
      line([hx, hy], [tx, ty]);
      line([tx, ty], [tx + ux * 6 - uy * 4, ty + uy * 6 + ux * 4]);
      line([tx, ty], [tx + ux * 6 + uy * 4, ty + uy * 6 - ux * 4]);
      g.setLineDash([]);
      const r = mate ? 6 : 8;
      trace([[hx, hy - r], [hx + r * 0.75, hy], [hx, hy + r], [hx - r * 0.75, hy]], true);
      if (!mate) g.fill();
      if (several || mate) {
        g.textAlign = ux < 0 ? 'right' : 'left';
        g.fillText(f.name, hx + (ux < 0 ? -11 : 11), hy + 5);
        g.textAlign = 'left';
      }
    }
  };

  return {
    tilt: 0.6,
    deep: true,
    points: () => Array.from({ length: 24 }, (_, i) => mul(flat((i / 24) * TAU), 300 * size.k)),
    begin: () => {
      openSystem(size);
      Object.assign(eye, { deep: true, far: 1100 * size.k, near: 1, slide: [0, 0] });
      [spotOn, zoom, aiming, ideas, thought, marks, battles, reach, later] = [null, null, null, [], {}, [], [], new Map(), []];
      ahead = { to: 0, at: 0 };
      [trip, crew, looked, seen, pulling] = [null, [], false, -1, null];
      apartBy = [0, 0, 0];
    },
    step: (dt, chosen) => {
      routing = choosing(chosen);
      flowing = routing ? Math.max(0, flowing - dt * 6) : Math.min(1, flowing + dt * 3);
      if (flowing) passTime(dt * pace() * flowing);
    },
    glide,
    over: () => SYS.over,
    leads: () => fleets().filter((f) => f.side === 'us').sort((a, b) => FORCES.findIndex((x) => x[1] === a.name) - FORCES.findIndex((x) => x[1] === b.name)),
    target,
    fly,
    out,
    wheel: wheelTo,
    pan,
    // far out a click picks where to go, and the same place again sends them there
    send: (list, t) => {
      if (close() > 0.5) return go(list, t);
      keepUp(list);
      const [x, y] = trip ? arriving() : [];
      // a click on the ball turns the nearest of them there, and one in its middle sends them
      if (t.ball && Math.hypot(t.at[0] - t.x, t.at[1] - t.y) > 14) {
        const p = [t.at[0] - t.x, t.at[1] - t.y],
          dir = pointing(p, FAR_BALL);
        return face(trip.ideas.filter((i) => !i.mate).sort((a, b) => between(a.dir, dir) - between(b.dir, dir))[0].f, dir);
      }
      if (t.turns) return;
      if (trip?.changed && (t.to === trip.goal || t.to === trip.to || Math.hypot(t.x - x, t.y - y) < 16)) return leave();
      // it is on its way there already
      if (trip && t.to === trip.goal && !t.when) return;
      plan(list, t.to, { at: t.when ? Math.round((t.when - SYS.t) / SYS.tick) : 0 });
    },
    picks: () => close() < 0.5,
    confirm: leave,
    back: undo,
    // for the little window at the end of a trip
    trip: () => {
      if (!trip || (close() > 0.5 && !trip.changed)) return null;
      const { goal, to, ideas, n, changed } = trip,
        ball = close() < 0.5 && ballAt(),
        [x, y] = ball || arriving(),
        [a, b] = see(whole(ideas[0].f)),
        own = ideas.filter((i) => i.c && !i.mate),
        pass = own.find((i) => i.c.pass)?.c.pass,
        along = mates(),
        dirs = [...own.map((i) => i.dir), ...along.filter((m) => m.on).map((m) => m.f.plan.dir)],
        o = to.field?.core ?? to,
        weak = ball && o.own !== 'us' ? weakThen(o, n) : [],
        slow = ideas.filter((i) => i.mate && i.c).map((i) => i.f.name),
        notes = [
          trip.stuck && 'No way to that side in time',
          pass && `Past ${pass.body.name}`,
          weak.length && own.every((i) => weak.some((w) => between(w, i.dir) < softness(o))) && (o.core ? 'Out of its guns' : 'On its weak side'),
          ball && dirs.some((d) => dirs.some((e) => opposed(d, e))) && 'Crossfire',
          slow.length && `${slow.join(' and ')} will wait`,
        ].filter(Boolean);
      return {
        x,
        y,
        room: ball ? HANDLE + 14 : 18,
        side: [x < a ? -1 : 1, y < b ? -1 : 1],
        text: [`${goal.name || to.name ? `${goal.name || to.name} in ` : ''}${soon(n * SYS.tick)}`, ...notes].join('\n'),
        with: along.map(({ f, on }) => ({ name: `With ${f.name}`, on, set: () => join(f) })),
        can: changed,
      };
    },
    // holding an enemy fleet or planet up close picks the side to come in from. The ball goes along with it, so that
    // the side you picked stays picked
    hold: (t, x, y) => {
      if (close() < 0.5) {
        // the marks round the ball turn, and a place has a height
        if (t.turns) return (pulling = { f: t.turns, from: pointer(trip.ideas.find((i) => i.f === t.turns).dir, HANDLE), x, y });
        const [a, b] = trip && !ballAt() ? arriving() : [];
        return Math.hypot(a - x, b - y) < 16 ? (pulling = { y, z: trip.to.pos[2] }) : null;
      }
      if (t.lift) return (aiming = { lift: t.lift, z: t.z, from: t.lift.pos[2], y });
      if (t.z && ((t.fleet && t.fleet.side !== 'us') || (t.core && t.core.own !== 'us'))) aiming = { ...t, dir: null, off: [x - t.x, y - t.y], from: [x, y] };
      return aiming;
    },
    swing: (x, y, list) => {
      if (pulling) {
        const { f, from, x: was, y: high, z } = pulling;
        if (f) return face(f, pointing([from[0] + x - was, from[1] + y - high], HANDLE));
        const [a, b] = trip.to.pos,
          most = 200 * size.k;
        return alter(list, { goal: { pos: [a, b, Math.max(-most, Math.min(most, z + (high - y) / (scale() * Math.max(0.3, Math.cos(eye.tilt)))))] } });
      }
      if (!aiming.lift) return (aiming.dir = pointing([x - aiming.from[0] + aiming.off[0], y - aiming.from[1] + aiming.off[1]], BALL * scale()));
      const to = aiming.lift,
        most = 9;
      to.pos = [to.pos[0], to.pos[1], Math.max(-most, Math.min(most, aiming.from + (aiming.y - y) / (scale() * Math.max(0.3, Math.cos(eye.tilt)))))];
      for (const f of list) if (f.plan?.to === to) within(f.in, () => amend(f));
    },
    // says 'click' if it was only that
    drop: (list, moved) => {
      if (pulling) {
        pulling = null;
        return moved ? null : 'click';
      }
      const t = aiming;
      aiming = null;
      if (!t.lift) go(list, t, t.dir);
    },
    acts: (chosen) => {
      const first = [...chosen][0],
        away = first && !(here() && first.in === here());
      return [
        ...(here() ? Object.entries(SHAPES).map(([k, s]) => ({ name: s.name, on: chosen.size > 0 && [...chosen].every((f) => f.shape === k), set: () => chosen.forEach((f) => (f.shape = k)) })) : []),
        ...(away ? [{ name: `Go to ${first.name}`, set: () => fly({ fleet: first }) }] : []),
        ...(eye.near > 1.3 ? [{ name: 'Zoom out', set: out }] : []),
        ...(routing && first ? [{ name: 'Cancel', set: () => undo() || chosen.clear() }] : []),
      ];
    },
    looks: () => SIZES.map((s) => ({ name: s.name, on: s === size, set: () => ((size = s), 'restart') })),
    say: () => {
      const c = ideas.filter((i) => i.c),
        secs = c.length && Math.max(...c.map((i) => i.c.T));
      return [
        `Planets ${fields().filter((z) => z.core?.own === 'us').length} to ${fields().filter((z) => z.core?.own === 'them').length}`,
        flowing ? `Time ×${Math.round(pace() * 2) / 2}` : 'Time stopped while you choose',
        ...(secs ? (routing ? [] : [`${soon(secs)} away`]) : ideas.length && !ideas.every((i) => i.on) ? ['No way there from here yet'] : []),
      ];
    },

    draw: (chosen, hover) => {
      routing = choosing(chosen);
      marks = [];
      const near = close(),
        a = 1 - near;
      for (const [d, bright] of DUST) {
        const x = turn(add(d, eye.mid));
        if (x[2] < 0.2) continue;
        ink('#fff', 1, bright);
        g.fillRect(eye.wide / 2 + (x[0] / x[2]) * 700, eye.high / 2 - (x[1] / x[2]) * 700, 1.3, 1.3);
      }

      // what an order would do is shown for what you point at, unless they are on their way there already
      B = SYS;
      const list = [...chosen];
      battles = coming();
      // one enemy at a time, since it takes a moment to work out
      const who = list.map((f) => f.name).join(),
        moving = SYS.fleets.filter((e) => e.side !== 'us' && e.plan);
      for (const e of reach.keys()) if (!moving.includes(e) || reach.get(e).who !== who) reach.delete(e);
      for (const r of reach.values()) if (r.n) r.n = Math.max(1, Math.round((r.at - SYS.t) / SYS.tick));
      const next = close() < 0.5 && list.length ? moving.filter((e) => reach.get(e)?.when !== SYS.t).sort((d, e) => (reach.get(d)?.t ?? 0) - (reach.get(e)?.t ?? 0))[0] : null;
      if (next && reach.get(next)?.when !== SYS.t && performance.now() - (reach.get(next)?.t ?? 0) > 250) {
        const n = soonest(next, list, reach.get(next)?.n);
        reach.set(next, { n, at: SYS.t + n * SYS.tick, when: SYS.t, t: performance.now(), who });
      }
      keepUp(list);
      B = SYS;
      const under = aiming ?? (hover && !pulling && !trip?.changed ? target(...hover, chosen) : null),
        yours = under?.fleet?.side === 'us',
        same = under && list.every((f) => f.plan?.to === under.to || (f.in === SYS && f.plan && f.next?.to === under.to) || (under.body && !under.z && f.in === under.body.field)),
        t = under && !under.lift && !yours && list.length && (aiming || !same) ? under : null;
      if (t) {
        // the same courses as a moment ago for as long as they work, so that they do not swap about
        const key = about(list, t),
          kept = key === thought.key,
          now = performance.now(),
          turned = aiming?.dir && thought.dir && between(aiming.dir, thought.dir) > 0.5;
        // with time stopped there is nothing new to work out until you point at something else
        if (kept ? turned || (now - thought.t > 90 && (SYS.t !== thought.at || aiming)) : t.z || now - (thought.t ?? 0) > 60) {
          ideas = offer(list, t, aiming?.dir, kept && !turned ? ideas : []);
          thought = { key, at: SYS.t, t: now, dir: turned || !thought.dir || !kept ? aiming?.dir : thought.dir };
        }
      } else {
        ideas = trip && a ? trip.ideas : [];
        thought = {};
      }

      B = SYS;
      if (routing && list.length && a) {
        // it looks ahead to when you would get there, once the pointer rests on something for a moment
        const n = Math.max(0, ...ideas.map((i) => (i.c && i.z === SYS ? i.c.n : 0))),
          now = performance.now();
        if (n && n !== ahead.next) [ahead.next, ahead.since] = [n, now];
        if (n && now - ahead.since > (trip ? 0 : 110)) ahead.to = n;
        ahead.at += (ahead.to - ahead.at) * (Math.abs(ahead.to - ahead.at) < 0.3 ? 1 : 0.16);
        if (ahead.at > 5) drawLater(chosen, a * Math.min(1, ahead.at / 25));
      } else if (!list.length) {
        ahead = { to: 0, at: 0 };
        later = [];
      }
      drawSystem(chosen, !!t || !!trip, a);
      const names = near ? SYS.bodies.filter((b) => {
        const [x, y] = see(b.pos),
          r = EDGE * scale() * 1.3;
        return x > -r && x < eye.wide + r && y > -r && y < eye.high + r;
      }).map((b) => [b.field, within(b.field, () => drawField(b.field, chosen, t, under, near))]) : [];
      // a fleet out in the open, up close
      if (near)
        for (const f of SYS.fleets) {
          const s = see(f.pos);
          if (!(s[0] > -100 && s[0] < eye.wide + 100)) continue;
          g.globalAlpha = near;
          for (const x of f.ships) drawShip(x, f.side);
        }

      for (const { z, c, mate } of ideas) {
        if (!c) continue;
        within(z, () => {
          ink(mate ? COL.us : COL.order, 1.5, 0.9);
          trace(c.path.map(see));
          beads(c.path);
          const e = see(c.path.at(-1));
          if (ideas !== trip?.ideas || !ballAt()) circle(e[0], e[1], 7);
          if (z === SYS && !fleetTo(c.to) && !c.to.body && c.to.pos[2]) {
            ink(COL.order, 1, 0.6, [3, 4]);
            line(e, see([c.to.pos[0], c.to.pos[1], 0]));
          }
        });
      }
      const swung = new Map(ideas.filter((i) => i.c?.pass).map((i) => [i.c.pass.body, i.c.pass]));
      if (a) for (const pass of swung.values()) drawPass(pass, a);
      if (a && trip && ballAt()) drawSides(a);
      if (a) for (const b of battles) if (b.to !== trip?.to) drawComing(b, a);
      // when they would get there
      const far = ideas.filter((i) => i.c && i.z === SYS);
      if (far.length && a && ideas !== trip?.ideas) {
        const { c } = far.reduce((d, e) => (d.c.n > e.c.n ? d : e)),
          [x, y] = see(c.path.at(-1));
        ink(COL.order, 1, a);
        g.textAlign = 'right';
        g.fillText(soon(c.T), x - 12, y - 8);
        g.textAlign = 'left';
      }
      if (t?.z && (t.fleet || (t.core && t.core.own !== 'us')))
        within(t.z, () => {
          // what it is aimed at gets there by its own way
          const first = ideas.find((i) => i.c && i.z === t.z);
          if (first && t.fleet) {
            ink('#fff', 1.2, 0.6, [2, 5]);
            trace(track(t.to, first.c.n).map(see));
          }
          drawBall(t.to, t.to.pos, t.to.core ? 4 : BALL, weakSides(t.to));
          for (const { dir } of ideas) {
            const [a, b] = [1, 0.55].map((s) => see(add(t.to.pos, dir, (t.to.core ? 4 : BALL) * s)));
            ink(COL.order, 2.5);
            line(a, b);
            spot(a[0], a[1], 5);
          }
        });
      for (const [z, name] of names) within(z, name);
    },
  };
};
