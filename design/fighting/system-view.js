// ---------- a system, from all of it down to one battle. Far out, fleets are marks and planets are dots.
// Close to a planet its battlefield fades in: every ship, the shapes they fly in, and the sides to attack from
const BALL = 3, // how big the ball is that you pick a side on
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
    // you point at something else. `held` is a time you picked yourself, `edge` is everywhere in reach by then
    ahead = { to: 0, at: 0, held: 0, edge: [], key: '' },
    later = [], // the marks of where things will be
    // the planet they swing past on the way. `at` is when, in ticks, and `on` is while you choose that, by sliding the
    // planet along its orbit. Once you pull away from the orbit you are choosing where they go from there
    via = null,
    editing = true; // whether clicks shape a path that you send yourself, or send fleets straight away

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
    for (const to of places(SYS)) if (dot(to)) return dot(to);
    // a battle that is coming can be joined, at the time it starts
    if (close() < 0.5)
      for (const b of battles) {
        const [a, c] = see(b.pos);
        if (Math.hypot(a - x, c - y) < 16) return { to: b.to, ...(b.to.field ? { body: b.to } : { fleet: b.to, when: SYS.t + b.left }), battle: b, x: a, y: c };
      }
    const m = nearest(x, y, 24);
    if (m) return { ...m, to: m.body ?? m.fleet };
    // once you have picked a time, so is where it will be by then
    if (ahead.held)
      for (const g of later)
        if (Math.hypot(g.x - x, g.y - y) < 16) return g.body ? { ...g, to: g.body } : { ...g, to: g.fleet, when: SYS.t + ahead.held * SYS.tick };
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

  // what you point at while a swing is planned: when to go by, or where to go after
  const beyond = (p, chosen) => {
    const spotAt = (i) => see(bodyAt(via.body, SYS.t + i * SYS.tick)),
      gone = (i) => Math.hypot(spotAt(i)[0] - p[0], spotAt(i)[1] - p[1]),
      room = Math.max(8, Math.min(16, eye.wide / 60));
    if (!p) via.on = true;
    else if (via.held && via.on) {
      let best = 0;
      for (let i = 0; i < LONGEST - 20; i++) if (gone(i) < gone(best)) best = i;
      via.on = gone(best) < room;
      if (via.on) via.at = best;
    } else via.on = gone(via.n) < room; // having left the orbit, it takes going back to the planet to slide it again
    if (!via.on && via.n) via.at = via.n;
    if (via.on) return { to: via.body, body: via.body, x: spotAt(via.at)[0], y: spotAt(via.at)[1] };
    const t = target(...p, chosen);
    return t?.to === via.body ? null : t;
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
    B = SYS;
    const to = t.to.in && t.to.in !== SYS ? t.to.in.planet : t.to,
      go = list.filter((f) => f.in !== to.field),
      ghosts = go.map(outside),
      dirs = to.field ? ghosts.map((f) => entry(f, to)) : spread(ghosts, to),
      when = t.when && Math.round((t.when - SYS.t) / SYS.tick);
    if (via?.on) {
      const together = Math.max(...go.map((f) => approach(f, via.body, via.at)?.n ?? 0));
      return go.map((f, i) => ({ f, z: SYS, to, dir: dirs[i], c: approach(f, via.body, together), next: null }));
    }
    const straight = via && !when ? courses(ghosts, to, dirs) : [],
      cs = editing ? chains(go, [{ to, at: when ?? 0 }]) : via ? swings(go, via.body, to, dirs, via.at, when) : when > 0 ? ghosts.map((f, i) => course(f, to, dirs[i], { when, was: old(go[i]) })) : courses(ghosts, to, dirs, go.map(old), ahead.held);
    return go.map((f, i) => {
      const c = cs[i] ?? (via || editing ? null : passage(f, to, dirs[i]));
      return { f, z: SYS, to, dir: dirs[i], c, straight: straight[i], next: to !== t.to ? { to: t.to, dir: dirs[i] } : null };
    });
  };
  // which order this is, whatever way it is pointed at
  const about = (list, t) => [t.to.name || t.to.pos.map((x) => Math.round(x * scale())), !!t.z, t.when && Math.round(t.when / SYS.tick / 4), ahead.held, via && [via.body.name, via.at, via.on], ...list.map((f) => f.name)].join();
  // what was shown is what happens
  const go = (list, t, dir) => {
    const plans = thought.key === about(list, t) && ideas.length ? ideas : offer(list, t, dir, []);
    let sent = false;
    for (const { f, z, to, dir, c, next } of plans) {
      if (z !== SYS) {
        within(z, () => order(f, to, dir, c));
        // told to go somewhere empty, it waits there
        f.stay = !fleetTo(to) && !to.core;
      } else if (c) {
        f.stay = false;
        dispatch(f, to, dir, c, next);
        sent = true;
      }
    }
    ideas = [];
    thought = {};
    if (sent) via = null;
    // across the system, a fleet that has been sent off is done with
    return sent && !t.z;
  };
  // which way you mean by a place on the ball, from its middle: the near half out to its rim, and the far half beyond that
  const pointing = ([x, y]) => {
    const R = BALL * scale(),
      d = Math.hypot(x, y),
      a = Math.min(Math.PI, (d / R) * (Math.PI / 2)),
      s = d > 1 ? Math.sin(a) / d : 0;
    return unit(unturn([x * s, -y * s, -Math.cos(a)]));
  };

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
    // going straight there steps back for what a swing can do
    for (const { line, faint } of ahead.edge) {
      ink(COL.order, 1.2, (faint ? 0.35 : 0.7) * a, [2, 4]);
      trace(line.map(see), true);
      if (faint) continue;
      g.globalAlpha = 0.05 * a;
      g.beginPath();
      for (const p of line) g.lineTo(...see(p).slice(0, 2));
      g.fill();
    }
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
      // the planet of a swing stays where it is passed
      if (b.adrift || b === via?.body) continue;
      ink(COL.planet, 1.2, 0.45 * a);
      trace(part);
      ink(b.field.core.own ? COL[b.field.core.own] : COL.planet, 1.5, 0.9 * a, [3, 3]);
      circle(x, y, 8);
      later.push({ body: b, x, y });
      ink('#fff', 1, 0.6 * a);
      g.fillText(b.name, x + 13, y + 5);
      const l = [...b.field.fleets.filter((f) => !chosen.has(f)), ...(there.get(b) ?? [])];
      l.forEach((f, i) => hollow(f, x + (i - (l.length - 1) / 2) * 13, y + 20));
    }
  };
  // a planet where it will be when a fleet goes by, and the ways it can throw it from there
  const drawPass = ({ body, n, pos, v, by, most }, a) => {
    const [x, y] = see(pos),
      long = 64 / scale(),
      level = Math.atan2(by[1], by[0]),
      ways = Array.from({ length: 21 }, (_, i) => see(add(pos, unit(add(v, flat(level + (i / 10 - 1) * most), len(by))), long)));
    ink(COL.order, 1, 0.14 * a);
    g.beginPath();
    g.moveTo(x, y);
    for (const [p, q] of ways) g.lineTo(p, q);
    g.fill();
    ink(COL.order, 1.2, 0.6 * a);
    trace([[x, y], ...ways], true);
    ink(COL.planet, 2, a);
    trace(Array.from({ length: 25 }, (_, i) => see(bodyAt(body, SYS.t + (i / 24) * n * SYS.tick))));
    spot(x, y, 6);
    ink(COL.order, 2, a);
    circle(x, y, 10);
    ink('#fff', 1, a);
    g.fillText(`${body.name}, ${soon(n * SYS.tick)}`, x + 15, y + 19);
  };
  const draft = drafting({ scale, soon: (secs) => soon(secs), drawPass });
  // a path is shaped far out, but once there is one, it can be worked on from anywhere
  const drawing = () => editing && draft.busy();
  const shaping = () => editing && (close() < 0.5 || draft.busy());
  const choosing = (chosen) => !!aiming || (chosen.size > 0 && (close() < 0.5 || (editing && draft.changed())));
  // what a click would add to the path. Your own fleets are not in the way of that
  const added = (x, y) => {
    if (close() > 0.5) return null;
    const t = target(x, y, new Set());
    if (t?.fleet?.side !== 'us' || (!draft.changed() && Math.hypot(t.x - x, t.y - y) < 12)) return t;
    const pos = ground(x, y);
    return pos && { to: { pos }, x, y };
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
          const { pass, since } = f.plan;
          if (pass && since + pass.n * SYS.tick > SYS.t) {
            ink(COL.planet, 1.5, 0.9, [3, 3]);
            circle(...see(pass.pos).slice(0, 2), 8);
          }
          if (!fleetTo(to) && !to.body) {
            const p = see(to.pos);
            ink(COL.order);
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
        ink(COL.planet, 1, b === via?.body ? 0.4 : 1);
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
  // the ball round what you point at: where it is weak, and the sides you would come in from
  const drawBall = (to) => {
    const at = to.pos,
      R = to.core ? 4 : BALL,
      mid = turn(at)[2];
    for (const w of weakSides(to)) {
      const near = turn(add(at, w))[2] < mid;
      ink(COL.planet, near ? 1.8 : 1.2, near ? 1 : 0.45, near ? [] : [3, 4]);
      for (const a of [0.15, 0.4, 0.65, 0.9]) trace(wheel(add(at, w, Math.cos(a) * R), w, Math.sin(a) * R, 28), true);
    }
    const [x, y, k] = see(at);
    ink('#fff', 1, 0.5);
    circle(x, y, R * scale() * k);
    for (const { dir } of ideas) {
      const [a, b] = [see(add(at, dir, R)), see(add(at, dir, R * 0.55))];
      ink(COL.order, 2.5);
      line(a, b);
      spot(a[0], a[1], 5);
    }
  };

  return {
    tilt: 0.6,
    deep: true,
    points: () => Array.from({ length: 24 }, (_, i) => mul(flat((i / 24) * TAU), 300 * size.k)),
    begin: () => {
      draft.drop();
      openSystem(size);
      Object.assign(eye, { deep: true, far: 1100 * size.k, near: 1, slide: [0, 0] });
      [spotOn, zoom, aiming, ideas, thought, marks, battles, reach, later, via] = [null, null, null, [], {}, [], [], new Map(), [], null];
      ahead = { to: 0, at: 0, held: 0, edge: [], key: '' };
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
    target: (x, y, chosen) => (chosen.size && shaping() ? added(x, y) : via ? beyond([x, y], chosen) : target(x, y, chosen)),
    fly,
    out,
    wheel: wheelTo,
    pan,
    send: (list, t) => {
      if (!shaping()) return go(list, t);
      draft.sync(list);
      draft.insert(t);
    },
    // a path that is not sent yet is not lost by a click on nothing
    busy: () => draft.changed(),
    shapes: () => editing,
    confirm: () => editing && draft.send(),
    erase: () => editing && draft.remove(),
    try: () => HOW[editing ? 'edit' : 'send'],
    ways: () =>
      [
        ['Shape a path, then send', true],
        ['Click to send', false],
      ].map(([name, on]) => ({
        name,
        on: editing === on,
        set: () => {
          editing = on;
          via = null;
          ahead.held = 0;
          draft.drop();
        },
      })),
    // holding an enemy fleet or planet up close picks the side to come in from. The ball goes along with it, so that
    // the side you picked stays picked
    hold: (x, y, list) => {
      if (shaping()) {
        draft.sync(list);
        if (draft.press(x, y)) return true;
        if (close() < 0.5) return null;
      }
      const chosen = new Set(list),
        t = via ? beyond([x, y], chosen) : target(x, y, chosen);
      if (!t) return null;
      if (close() < 0.5 && !t.lift) {
        // pulling on a planet swings past it. A planet they are already at has nothing to swing past
        const again = via?.on,
          body = again ? via.body : !via && t.body;
        if (!body || body.adrift || list.some((f) => f.in === body.field)) return null;
        via = { at: 0, n: 0, on: true, ...(again ? via : {}), body, again, held: [x, y] };
        return via;
      }
      if (t.lift) return (aiming = { lift: t.lift, z: t.z, from: t.lift.pos[2], y });
      if (t.z && ((t.fleet && t.fleet.side !== 'us') || (t.core && t.core.own !== 'us'))) aiming = { ...t, dir: null, off: [x - t.x, y - t.y], from: [x, y] };
      return aiming;
    },
    swing: (x, y, list) => {
      if (shaping() && !aiming) return draft.pull(x, y);
      if (via) {
        ahead.held = 0;
        return (via.held = [x, y]);
      }
      if (!aiming.lift) return (aiming.dir = pointing([x - aiming.from[0] + aiming.off[0], y - aiming.from[1] + aiming.off[1]]));
      const to = aiming.lift,
        most = aiming.z ? 9 : 200 * size.k;
      to.pos = [to.pos[0], to.pos[1], Math.max(-most, Math.min(most, aiming.from + (aiming.y - y) / (scale() * Math.max(0.3, Math.cos(eye.tilt)))))];
      for (const f of list) if (f.plan?.to === to) within(f.in, () => amend(f));
    },
    // says 'click' if it was only that, and true if they were sent
    drop: (list, moved) => {
      if (shaping() && !aiming) return draft.release();
      if (via) {
        const { held, again } = via,
          t = moved && beyond(held, new Set(list));
        via.held = null;
        if (!moved && !again) {
          via = null;
          return 'click';
        }
        // let go of on its orbit, the planet waits there until you click where to go
        return !!t && !via.on && go(list, t);
      }
      const t = aiming;
      aiming = null;
      if (!t.lift) go(list, t, t.dir);
    },
    acts: (chosen) => {
      if (chosen.size && shaping() && draft.busy()) {
        const wrong = draft.trouble();
        return [
          ...(draft.changed() ? [{ name: 'Send', main: true, off: wrong, set: () => draft.send() && chosen.clear() }] : []),
          ...draft.acts(),
          { name: 'Cancel', set: () => draft.undo() || chosen.clear() },
        ];
      }
      const first = [...chosen][0],
        away = first && !(here() && first.in === here());
      return [
        ...(here() ? Object.entries(SHAPES).map(([k, s]) => ({ name: s.name, on: chosen.size > 0 && [...chosen].every((f) => f.shape === k), set: () => chosen.forEach((f) => (f.shape = k)) })) : []),
        ...(away ? [{ name: `Go to ${first.name}`, set: () => fly({ fleet: first }) }] : []),
        ...(eye.near > 1.3 ? [{ name: 'Zoom out', set: out }] : []),
        ...(routing && first ? [{ name: 'Cancel', set: () => chosen.clear() }] : []),
        ...(via ? [{ name: 'Go straight', set: () => (via = null) }] : []),
        ...(ahead.held ? [{ name: 'As soon as possible', set: () => (ahead.held = 0) }] : []),
      ];
    },
    // the time you look ahead to, for the slider: how far along it is, and what it says. With a swing it is when to go by
    when: (chosen) =>
      chosen.size && shaping() && draft.busy()
        ? draft.when()
        : routing && via
        ? { value: via.n, most: LONGEST - 20, held: true, name: soon(via.n * SYS.tick), set: (n) => (via.at = n) }
        : routing && chosen.size && close() < 0.5 && !editing
        ? { value: ahead.held || ahead.to, most: LONGEST, held: !!ahead.held, name: ahead.to || ahead.held ? soon((ahead.held || ahead.to) * SYS.tick) : 'Now', set: (n) => (ahead.held = Math.max(0, n)) }
        : null,
    // forgets the swing, if there is one
    back: () => {
      const was = via;
      via = null;
      return !!was || (editing && draft.changed() && draft.undo());
    },
    looks: () => SIZES.map((s) => ({ name: s.name, on: s === size, set: () => ((size = s), 'restart') })),
    say: () => {
      const c = ideas.filter((i) => i.c),
        secs = c.length && Math.max(...c.map((i) => i.c.T));
      return [
        `Planets ${fields().filter((z) => z.core?.own === 'us').length} to ${fields().filter((z) => z.core?.own === 'them').length}`,
        flowing ? `Time ×${Math.round(pace() * 2) / 2}` : 'Time stopped while you choose',
        ...(drawing() && draft.trouble() ? [draft.trouble()] : drawing() && draft.failed() ? ['No way there from here'] : []),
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
      if (via && (!list.length || close() > 0.5 || list.some((f) => f.in === via.body.field))) via = null;
      if (editing) draft.sync(list);
      const drawn = list.length > 0 && editing && draft.busy(),
        more = drawn && hover ? added(...hover) : null;
      const under = drawn ? aiming : editing && !aiming && hover && close() < 0.5 ? target(...hover, new Set()) : via ? beyond(via.held ?? hover, chosen) : (aiming ?? (hover ? target(...hover, chosen) : null)),
        yours = under?.fleet?.side === 'us',
        same = under && list.every((f) => f.plan?.to === under.to || (f.in === SYS && f.plan && f.next?.to === under.to) || (under.body && !under.z && f.in === under.body.field)),
        t = under && !under.lift && !yours && list.length && (aiming || via || !same) ? under : null;
      if (t) {
        // the same courses as a moment ago for as long as they work, so that they do not swap about
        const key = about(list, t),
          kept = key === thought.key,
          now = performance.now(),
          turned = aiming?.dir && thought.dir && between(aiming.dir, thought.dir) > 0.5;
        // with time stopped there is nothing new to work out until you point at something else
        if (!kept || turned || (now - thought.t > 90 && (SYS.t !== thought.at || aiming))) {
          ideas = offer(list, t, aiming?.dir, kept && !turned ? ideas : []);
          thought = { key, at: SYS.t, t: now, dir: turned || !thought.dir || !kept ? aiming?.dir : thought.dir };
          if (via?.on) via.n = Math.max(0, ...ideas.map((i) => i.c?.n ?? 0));
        }
      } else {
        ideas = [];
        thought = {};
      }

      B = SYS;
      if (routing && list.length && a) {
        // it looks ahead to when you would get there, once the pointer rests on something for a moment
        const ways = ideas.filter((i) => i.c && i.z === SYS),
          n = drawn ? draft.focus(hover) : ahead.held || Math.max(0, ...ways.map((i) => i.c.n)),
          now = performance.now();
        if (n && n !== ahead.next) [ahead.next, ahead.since] = [n, now];
        // an enemy on its way is caught in passing
        if (ways.length) ahead.passing = ways.some((i) => i.c.to.plan || i.c.to.past);
        if (n && now - ahead.since > (ahead.held ? 0 : 110)) ahead.to = n;
        ahead.at += (ahead.to - ahead.at) * (Math.abs(ahead.to - ahead.at) < 0.3 ? 1 : 0.16);
        const thrown = ways.filter((i) => via && !via.on && i.c.pass && ahead.at - i.c.pass.n > 6),
          key = [Math.round(ahead.at), ahead.passing, ...thrown.map((i) => [i.c.pass.body.name, i.c.pass.n]), ...list.map((f) => f.name)].join();
        if (drawn) [ahead.key, ahead.edge] = ['', []];
        else if (key !== ahead.key && ahead.at > 5) {
          ahead.key = key;
          ahead.edge = [...list.map((f) => ({ line: reachIn(f, ahead.at, ahead.passing), faint: thrown.length > 0 })), ...thrown.map((i) => ({ line: reachPast(i.c, ahead.at, ahead.passing) }))];
        }
        if (ahead.at > 5) drawLater(chosen, a * Math.min(1, ahead.at / 25));
      } else if (!list.length) {
        ahead = { to: 0, at: 0, held: 0, edge: [], key: '' };
        later = [];
      }
      drawSystem(chosen, !!t || drawn, a);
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

      const passed = via && (ideas.find((i) => i.c?.pass)?.c.pass ?? via.last);
      if (passed && a) drawPass(passed, a);
      if (via) via.last = passed;
      for (const { z, c } of ideas) {
        if (!c) continue;
        within(z, () => {
          ink(COL.order, 1.5, 0.9);
          trace(c.path.map(see));
          beads(c.path);
          const e = see(c.path.at(-1));
          circle(e[0], e[1], 7);
        });
      }
      if (a) for (const b of battles) drawComing(b, a);
      // when they would get there
      const far = ideas.filter((i) => i.c && i.z === SYS);
      if (far.length && a) {
        const { c, straight } = far.reduce((d, e) => (d.c.n > e.c.n ? d : e)),
          [x, y] = see(c.path.at(-1)),
          won = straight ? Math.round((straight.T - c.T) / pace()) : 0,
          right = x < eye.wide / 2;
        ink(COL.order, 1, a);
        g.textAlign = right ? 'left' : 'right';
        if (!c.to.past) g.fillText(soon(c.T) + (straight ? (won ? `, ${Math.abs(won)} s ${won > 0 ? 'sooner' : 'later'}` : ', no sooner') : ''), x + (right ? 12 : -12), y - 12);
        g.textAlign = 'left';
      }
      if (drawn) draft.draw(hover, more);
      if (t?.z && (t.fleet || (t.core && t.core.own !== 'us')))
        within(t.z, () => {
          // what it is aimed at gets there by its own way
          const first = ideas.find((i) => i.c && i.z === t.z);
          if (first && t.fleet) {
            ink('#fff', 1.2, 0.6, [2, 5]);
            trace(track(t.to, first.c.n).map(see));
          }
          drawBall(t.to);
        });
      for (const [z, name] of names) within(z, name);
    },
  };
};
