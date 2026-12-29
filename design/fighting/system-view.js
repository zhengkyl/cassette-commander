// ---------- a system, from all of it down to one battle. Far out, fleets are marks and planets are dots.
// Close to a planet its battlefield fades in: every ship, the shapes they fly in, and the sides to attack from
//
// What things are called:
//   order     what a fleet is told, in two steps: its target and its approach
//   target    what it is sent to: a planet, a link, another fleet, a clash, a ghost, or a spot in open space
//   clash     a battle away from any planet, from when a fleet sets out to meet another until one side is gone
//   ghost     where a fleet on its way is going, as it will be when it gets there, at the end of its path. As a target it
//             is a place and a time: to meet that fleet there
//   approach  the side it comes in from
//   crew      a small ship from a planet, on its way to a planet or a fleet of its side
//   link      two planets of one side that are near enough to send each other crews
//   siege     a planet with fleets round it and none of its own left. Each fleet stops the crews on its side of it
//   path      the way it really flies, or would if you picked what you point at
//   chevrons  the straight row from a fleet to the target as it is now, for as long as you are choosing
//   button    a name on the map with a box round it, which you can click. A name with no box only tells you something
const BALL = 3, // how big the ball is that you pick a side on
  CAPS = [0.15, 0.43, 0.71, 1], // the rings on it that show where something is weak
  SIDES = 46, // and the one in the window of a trip, in pixels
  BEND = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 700, // how long a path takes to bend into another, in ms
  PAUSE = 150, // how long you point at something before the path to it begins to bend out of the chevrons
  AGAIN = 500, // how soon after one path the next is there at once, so that you can compare
  SOON = 30, // how many seconds before it breaks a link starts to count down
  AHEAD = 180, // how many seconds to come show who can help a planet
  HANDLE = SIDES * 1.35, // how far out the marks round that one are
  WIDE = 16, // how far apart the marks of fleets are, in pixels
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
  for (let i = path.length - 1; i > 0; i -= 10) tickOn(see(path[i]), see(path[i - 1]), 3.5);
};
// so many points spread over a line
const sample = (path, n = 60) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const at = (i / n) * (path.length - 1),
      j = Math.floor(at);
    return mix(path[j], path[Math.min(j + 1, path.length - 1)], at - j);
  });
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
  // these don't sink with the grid, because what goes round on them doesn't
  orbits.forEach((R) => hoop([0, 0, 0], R));
};
const DUST = Array.from({ length: 260 }, () => [unit([Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]), 0.15 + Math.random() * 0.4]);

const systemView = () => {
  const size = SIZES[1];
  let start = STARTS[0],
    count = 6, // of planets
    spotOn = null, // what the view follows: {body} or {fleet}, or the star
    apartBy = [0, 0, 0], // how far the middle of the view is from it
    zoom = null, // {near, on} the zoom it is going to, and what stays still on the screen meanwhile. With no `on`, the middle goes to what it follows
    reach = new Map(), // how many ticks each place is from the leads selected
    pointed = null, // the place in the list that the pointer is on
    routing = false, // time stops while you choose where fleets go, or which side to come in from
    flowing = 1, // how much of its speed time has, so that it stops and starts gently
    aiming = null, // {to, dir, off} while you hold a target, or {lift} while you raise or lower a place
    ideas = [], // [{f, c, ...}] the courses the leads selected would take
    thought = {}, // what they were for
    marks = [], // where the marks of fleets and planets are on the screen
    ghosts = [], // {to, n, x, y} the targets of fleets as they will be n ticks from now. Those you can pick have a fleet to meet (`sync`) and a `box`
    over = null, // what the pointer is on
    picked = new Set(), // the leads selected, as the page has them
    mustering = false, // whether you are picking who goes along, and not the approach
    failed = '', // why the last target you picked can't be one
    refused = '', // and which that was
    verb = null, // what you want them to do, before it is clear to what
    step = 'target', // which step of the order you are on, or else 'approach'
    // the order you are making: the `goal`, and the time `at` which to meet it if that is not as soon as possible, the
    // `sides` you picked for some leads, who they get there at the same time as (`sync`), `when` that is if you picked its ghost, and what that comes to:
    // `ideas`, the courses, that all end `n` ticks from now. Nothing is sent while it is `changed`. When it is not, it
    // is what the leads selected are doing already
    trip = null,
    bend = { t: 0, from: new Map(), n: 0 }, // when the paths began to change, from which lines, and where the ghost was
    shown = new Map(), // those lines as they are on the screen now
    shownN = 0,
    shownTo = null, // and what they go to
    shownAt = -Infinity, // when that was
    crew = [], // the leads it is for
    looked = false, // whether they were looked up already
    seen = -1, // the time of the last picture
    pulling = null, // {y, z} while you hold a place, to change its height
    turning = null; // {f, by} while you turn the side that a fleet comes in from, and how far off its mark you hold it

  const scale = () => eye.size * eye.near,
    // pixels for a mark, or for what goes beside one. They are one small size until you get to a planet
    px = (n) => n * eye.mark,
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
    if (making() && step !== 'target') return stepTarget(x, y);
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
    if (close() < 0.5) return farTarget(x, y, chosen);
    const m = nearest(x, y, 24);
    return m && { ...m, to: m.body ?? m.fleet };
  };
  // with the whole system in view it is whatever is nearest of all you could mean, from well around each planet, and
  // empty space only where there is nothing near. A link has room of its own round the ring in its middle
  const farTarget = (x, y, chosen) => {
    B = SYS;
    const list = [],
      far = (a, b) => Math.hypot(a - x, b - y),
      inside = ([a, b, w, h]) => x > a && x < a + w && y > b && y < b + h,
      put = (to, d, room, [a, b], more) => d < room && list.push({ to, d, x: a, y: b, ...more });
    for (const m of marks) {
      const f = m.fleet,
        on = [m.x, m.y];
      if (m.body) put(m.body, far(...on) - 6, chosen.size ? 38 : 18, on);
      // an enemy at a planet is no target of its own, only the planet is
      else if (f.side !== 'us' && f.in !== SYS) put(f.in.planet, far(...on) - 6, 14, onMap(f.in.planet));
      else put(f, far(...on) - 6, f.side === 'us' && chosen.size ? 7 : 14, on);
    }
    if (chosen.size) {
      for (const l of SYS.pairs.filter((l) => inReach(l))) {
        const [p, q] = [l.a, l.b].map((b) => see(b.pos)),
          mid = see(l.pos),
          long = Math.hypot(q[0] - p[0], q[1] - p[1]),
          u = [(q[0] - p[0]) / long, (q[1] - p[1]) / long],
          // one that nobody uses yet is only picked in the middle
          half = linked(l) ? Math.max(0, long / 2 - 14) : 0,
          along = Math.max(-half, Math.min(half, (x - mid[0]) * u[0] + (y - mid[1]) * u[1]));
        put(l, Math.min(far(mid[0] + u[0] * along, mid[1] + u[1] * along), far(...mid) - 6), 14, mid);
      }
      // where another of yours is going to, out in the open
      for (const f of SYS.fleets) {
        const to = f.side === 'us' && !chosen.has(f) && f.plan?.to;
        if (to && open(to) && !to.stop) put(to, far(...see(to.pos)), 12, see(to.pos));
      }
      // a ghost is a target of its own: a place and a time
      for (const { goal, at, sync, when, x, y, box } of ghosts) {
        if (!sync) continue;
        put(goal, inside(box) ? -30 : far(x, y) - 4, 14, [x, y], { at, sync, when });
      }
    }
    const best = list.sort((a, b) => a.d - b.d)[0];
    if (best) return { ...best, ...(best.sync ? {} : fleetTo(best.to) ? { fleet: best.to } : best.to.body ? { body: best.to } : {}), r: px(17) };
    const p = chosen.size && ground(x, y);
    return p && len(p) < SYS.lane[1] && len(p) > SYS.lane[0] ? { to: { pos: p }, x, y } : null;
  };
  // once there is a target, a click on the map changes nothing. Only a spot in open space can still be held, for its height
  const stepTarget = (x, y) => {
    if (close() > 0.5 || !open(trip.to)) return null;
    const [a, b] = arriving();
    return Math.hypot(a - x, b - y) < 16 ? { to: trip.to, x: a, y: b } : null;
  };
  // whether something is only a place
  const open = (to) => !to.body && !to.ships && !to.link && !to.wait;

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
  const planFor = (list, to, { sides = new Map(), ways: was, at } = {}) => {
    B = SYS;
    // it has got to a planet since, and then that is where to go
    if (to.in && to.in !== SYS) to = to.in.planet;
    const go = list.filter((f) => f.in !== to.field),
      ghosts = go.map(outside),
      left = to.plan ? Math.floor(to.plan.path.length - 1 - (SYS.t - to.plan.since) / SYS.tick) - 6 : LONGEST;
    if (!go.length) return null;
    const own = to.field ? fan(ghosts.map((f) => entry(f, to))) : spread(ghosts, to),
      picks = go.map((f, i) => sides.get(f) ?? { dir: own[i] }),
      slowest = (ways) => Math.max(...ways.map((w) => w.n));
    // unless it has stopped since
    if (at && to.plan) {
      // they wait there if they can be there before it, and otherwise pass by just as it does
      const n = Math.round((at - SYS.t) / SYS.tick),
        // the same place as others who wait for it there
        spot = SYS.fleets.map((f) => (f.plan ?? f.with)?.to).find((o) => o?.wait?.e === to && Math.abs(o.wait.at - at) < SYS.tick) ?? ambush(to, at),
        early = waysTo(go, spot, picks, was);
      if (slowest(early) < n - 2) return { goal: to, to: spot, ways: early, low: slowest(early), at };
      const ways = waysTo(go, to, picks.map(({ dir }) => ({ dir })), was);
      return slowest(ways) <= n ? { goal: to, to, ways, low: n, at } : planFor(list, to, { sides });
    }
    let ways = waysTo(go, to, picks, was);
    // with no time to go round a fleet, they slip to that side of it as they get there
    if (slowest(ways) > left && fleetTo(to) && picks.some((p) => p.firm)) ways = waysTo(go, to, picks.map(({ dir }) => ({ dir })), was);
    const low = slowest(ways);
    // a fleet that they can't catch on its way is met where it is going. If that is a clash they join it late
    const end = to.plan?.to.wait?.e ?? to.plan?.to;
    if (low > left && end && !end.ships) {
      const p = !sides.size && planFor(list, end);
      return p ? { ...p, missed: to } : null;
    }
    return low < Infinity ? { goal: to, to, ways, low } : null;
  };
  const ideasOf = ({ to, ways }, n) => arriveAt(ways, n).map((c, i) => ({ f: ways[i].f, z: SYS, to, dir: c?.dir ?? ways[i].dir, c }));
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
    const plan = planFor(list, t.to, t);
    return plan ? ideasOf(plan, plan.low) : list.map((f) => ({ f, z: SYS, c: null }));
  };
  // which order this is, whatever way it is pointed at
  const about = (list, t) => [t.to.name || t.to.pos.map((x) => Math.round(x * scale())), !!t.z, t.at && Math.round(t.at / SYS.tick / 2), t.sync?.name, ...list.map((f) => f.name)].join();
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

  // ---------- an order across the system. It takes a few steps, and goes once you say so
  const making = () => !!trip?.changed;
  const ticksLeft = (f) => f.plan.path.length - 1 - (SYS.t - f.plan.since) / SYS.tick;
  // your fleets that are on their way there already. They are only told to wait if you get there together with them
  const mates = () => {
    const { sync, to } = trip;
    return SYS.fleets
      .filter((f) => f.side === 'us' && !crew.includes(f) && f.plan?.to === to)
      .map((f) => ({ f, left: ticksLeft(f), on: sync?.side === 'us' && Math.abs(ticksLeft(f) - ticksLeft(sync)) < 3 }));
  };
  // works out the courses. They get there as soon as they can, or together with someone. Then your own fleets wait for
  // whoever is slowest, and an enemy is there when it is there
  const settle = () => {
    if (trip.sync && (crew.includes(trip.sync) || trip.sync.plan?.to !== trip.to)) trip.sync = null;
    const along = mates().filter((m) => m.on),
      ideas = ideasOf(trip, Math.round(Math.max(trip.low, trip.sync ? ticksLeft(trip.sync) : 0))),
      n = Math.max(...ideas.map((i) => i.c?.n ?? 0)),
      early = along.filter((m) => m.left < n - 1).map(({ f }) => ({ ...ideasOf({ ...trip, ways: waysTo([f], trip.to, [f.plan]) }, n)[0], next: f.next, mate: true }));
    Object.assign(trip, { t: SYS.t, n, ideas: [...ideas, ...early] });
  };
  // everyone else who is on the way somewhere. Those that get there together are one
  const flights = () => {
    const l = [];
    for (const f of SYS.fleets) {
      if (!f.plan || f.plan.to.stop || crew.includes(f)) continue;
      const { to } = f.plan,
        n = to.wait ? Math.max(0, (to.wait.at - SYS.t) / SYS.tick) : ticksLeft(f),
        same = l.find((o) => o.to === to && o.side === f.side && Math.abs(o.n - n) < 3),
        { to: goal, at } = besides(f);
      same ? same.fleets.push(f) : l.push({ to, goal, at, n, side: f.side, fleets: [f] });
    }
    return l;
  };
  // what it is called to meet them there, for a fleet that needs `low` ticks
  const meetup = ({ goal, side, fleets: l, n, at }, low = 0) => {
    const by = low - n,
      even = soon(low * SYS.tick) === soon(n * SYS.tick),
      gap = soon(Math.abs(by) * SYS.tick);
    return {
      to: goal,
      at,
      sync: l[0],
      when: SYS.t + n * SYS.tick,
      n: side === 'us' ? Math.max(n, low) : n,
      late: side !== 'us' && by > 0 && !even,
      name: goal.ships || goal.adrift ? nameOf(goal) : `${listed(l)} ${open(goal) ? 'in' : 'at'} ${nameOf(goal)}`,
      note: even ? 'You get there together' : side !== 'us' ? (by > 0 ? `You get there ${gap} after` : `You have ${gap} to spare`) : by > 0 ? `${listed(l)} ${l.length > 1 ? 'wait' : 'waits'} ${gap} for you` : `You slow down, to arrive ${gap} later`,
    };
  };
  // the ones that fleets of yours can go and meet, as targets
  const meetups = (list) =>
    flights()
      .filter(({ goal }) => !list.includes(goal))
      .map((o) => ({ ...o, ...meetup(o, reach.get(o.goal)?.n) }))
      // two that go to meet each other are one clash, where the first of them gets to
      .filter((o, _, l) => !l.some((p) => p.name === o.name && (p.n < o.n || (p.n === o.n && l.indexOf(p) < l.indexOf(o)))));
  // goes to another step. The path starts as the one you saw while you pointed, and the chevrons fade
  const turnTo = (to) => {
    const first = step === 'target';
    [step, pointed, verb, looked, failed, mustering] = [to, null, null, false, '', false];
    if (to === 'target') [trip, shown] = [null, new Map()];
    else rebend(first);
  };
  const rebend = (first) => (bend = { first, t: performance.now(), from: shown, n: shown.size ? shownN : trip.when ? (trip.when - SYS.t) / SYS.tick : 0 });
  // where a target is now, but a ghost where that is
  const aimed = (o, when) => (when ? later(o, (when - SYS.t) / SYS.tick) : fleetTo(o) ? whole(o) : o.pos);
  // the target is picked
  const aimAt = (list, to, more) => {
    plan(list, to, more);
    // picked too fast to have seen a path to it
    if (trip && shownTo !== after(trip.to, trip.goal)) shown = new Map();
    if (trip) return turnTo('approach');
    turnTo('target');
    const at = (o) => o && list.every((f) => f === o || f.with?.to === o || (f.in !== SYS && f.in === (o.field ?? o.in)));
    refused = about(list, { to, ...more });
    failed = at(to) ? 'Already there' : at(to.plan?.to) || list.includes(to.plan?.to) ? `${to.name} is coming to you` : `No way to ${nameOf(to)} in time`;
  };
  const plan = (list, goal, { sides = new Map(), sync = null, ways, at, team, when, manner } = {}) => {
    at = manner?.at ?? at;
    if (manner?.dirs) sides = new Map(manner.dirs(list, goal).map((dir, i) => [list[i], { dir, firm: true }]));
    // if there is no way there from a side, it stays as it was
    const p = planFor(list, goal, { sides, ways, at }) ?? (sides.size && trip?.goal === goal ? null : undefined);
    if (p === null) return Object.assign(trip, { t: SYS.t, stuck: true });
    trip = p ? { ...p, sides, sync, team, when: p.goal === goal ? when : undefined, manner, changed: true } : null;
    if (trip) settle();
  };
  // changes something about the trip, and keeps the rest
  const alter = (list, more) => plan(list, more.goal ?? trip.goal, { ...trip, ...more });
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
      sync = SYS.fleets.find((f) => f.side === 'us' && !list.includes(f) && f.plan?.to === to && Math.abs(ticksLeft(f) - n) < 2);
    // the sides they come in from, and who gets there at the same time
    return { goal: list[0].next?.to.ships ? list[0].next.to : (prey(to) ?? to), to, at: to.wait?.at, low: 0, n, ideas, sides: new Map(list.map((f) => [f, f.plan])), sync, t: SYS.t, changed: false };
  };
  // keeps the trip up with the leads selected, and with time, which takes a moment to stop
  const keepUp = (list) => {
    if (crew.length !== list.length || crew.some((f, i) => f !== list[i])) {
      // one fleet and several have different approaches to pick from
      const same = crew.length > 1 === list.length > 1,
        go = trip?.changed && list.some((f) => crew.includes(f)) && { ...trip, ...(same ? {} : { manner: null, sides: new Map() }) };
      if (go) rebend();
      [crew, trip, looked] = [list, null, false];
      if (go) plan(list, go.goal, go);
      if (!trip) turnTo('target');
    }
    if (trip?.changed) trip.t !== SYS.t && alter(list, {});
    else if (SYS.t !== seen) [trip, looked] = [null, false];
    else if (!looked && list.length && close() < 0.5) [trip, looked] = [lookUp(list), true];
    seen = SYS.t;
  };
  const leave = () => {
    if (!making() || step !== 'approach') return false;
    B = SYS;
    for (const { f, to, dir, c, next } of trip.ideas) {
      if (!c) continue;
      f.stay = false;
      dispatch(f, to, dir, c, next);
    }
    if (trip.team) combine([...crew, trip.team]);
    turnTo('target');
    return true;
  };
  // what a trip or a fleet is after: an enemy, a planet, a link or a place
  const after = (to, next) => (next?.ships ? next : (prey(to) ?? to));
  const arriving = () => onMap(after(trip.to, trip.goal));
  // where something is on the map. The fleets at a planet are in a row under it
  const onMap = (o) => {
    const m = marks.find((m) => m.fleet && m.fleet === o);
    return m && close() < 0.5 ? [m.x, m.y] : see(fleetTo(o) ? whole(o) : o.pos).slice(0, 2);
  };
  const choosing = (chosen) => !!aiming || (chosen.size > 0 && (close() < 0.5 || making()));
  // one step back
  const undo = () => {
    if (!making()) {
      const was = verb;
      verb = null;
      return !!was;
    }
    turnTo('target');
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
  // whether a trip ends at something that has sides, and not at an empty place
  const sided = () => (trip.to.body || prey(trip.to)) && trip.ideas.some((i) => i.c);
  const face = (f, dir) => alter(crew, { sides: new Map(trip.sides).set(f, { dir, firm: true }), manner: { name: 'from where you point' } });
  // and whether you can pick one
  const faced = () => sided() && trip.to.field?.core?.own !== 'us' && !trip.team;
  // where a direction is round the ball in the window, from its middle
  const handle = (dir) => {
    const [x, y] = turn(add(eye.mid, dir));
    return [x * HANDLE, -y * HANDLE];
  };

  // ---------- an order is a sentence: who does what, to what, with whom, and from which side. Each word is picked from a
  // few that make sense, and a click on the map fills in the same words
  const VERBS = [
    ['take', 'No planets left'],
    ['intercept', 'No enemies on the move'],
    ['cut', 'Nothing to cut'],
    ['defend', 'Nothing left to defend'],
    ['attack', 'No enemies out in space'],
    ['join', 'No fleets out in space'],
  ];
  // all the places there are to go, which it works out the time to
  const everywhere = (list) => [
    ...new Set([
      ...worlds(),
      ...SYS.pairs.filter((l) => inReach(l)),
      ...SYS.bodies.filter((b) => b.adrift),
      ...SYS.fleets.filter((f) => f.side !== 'us'),
      ...fleets().filter((f) => f.side === 'us' && !list.includes(f)).map((f) => besides(f).to),
      ...clashes().map((c) => c.to).filter((to) => !list.includes(to)),
    ]),
  ];
  // a fleet that another is on its way to meet goes by the name of their clash
  const nameOf = (to) => {
    const f = to.wait?.e ?? to;
    return f.ships && chasers(f).some((g) => !making() || !crew.includes(g)) ? clash(f) : (f.name ?? 'open space');
  };
  const where = (f) => (f.in !== SYS ? (f.in.planet.adrift ? `In ${f.in.planet.name}` : `At ${f.in.planet.name}`) : f.plan && !f.plan.to.stop ? `Going to ${nameOf(f.plan.to)}` : f.with?.to.link ? `On the ${f.with.to.name}` : 'In open space');
  // what a verb can be about. The ones that can't be picked say why
  const objects = (verb, list) => {
    const from = (o) => reach.get(o.in && o.in !== SYS ? o.in.planet : o)?.n,
      then = (o) => SYS.t + (from(o) ?? 0) * SYS.tick,
      row = (to, note, ok = true, more) => {
        const here = (to.field ?? (to.in !== SYS && to.in)) && list.every((f) => f.in === (to.field ?? to.in)),
          n = from(to);
        return { name: to.name, to, note, here, n, can: ok && !here && n > 0, ...more };
      },
      threat = (to) => {
        const e = SYS.fleets.filter((e) => e.side !== 'us' && e.plan?.to === to).sort((d, e) => ticksLeft(d) - ticksLeft(e))[0];
        return e ? `${e.name} gets there in ${soon(ticksLeft(e) * SYS.tick)}` : 'Nobody on the way there';
      };
    if (verb === 'take')
      return worlds()
        .filter((b) => owner(b) !== 'us')
        .map((b) => {
          const foes = foesIn(b.field, 'us');
          return row(b, [foes.length ? `Against ${listed(foes)}` : 'Nobody there', ...chances({ to: b, n: from(b) ?? 0 })].filter(Boolean).join('. '));
        });
    if (verb === 'cut') return SYS.pairs.filter((l) => inReach(l) && inReach(l, then(l)) && linked(l) !== 'us').sort((l, m) => !!linked(m) - !!linked(l)).map((l) => row(l, chances({ to: l, n: from(l) ?? 0 }).join('. ')));
    if (verb === 'intercept') return meetups(list).filter((o) => o.side !== 'us' && !o.goal.ships && !o.goal.adrift).map((o) => row(o.goal, o.note, true, o));
    if (verb === 'defend') return [...worlds().filter((b) => owner(b) === 'us'), ...SYS.pairs.filter((l) => linked(l, then(l)) === 'us')].map((o) => row(o, threat(o)));
    if (verb === 'attack') return SYS.fleets.filter((f) => f.side !== 'us').map((e) => row(e, where(e)));
    const sides = (who) => ['us', 'them'].map((s) => listed(who.filter((f) => f.side === s))).join(' against ');
    return [
      ...clashes()
        .filter(({ to, who }) => !list.includes(to) && !who.every((f) => f.side !== 'us' || list.includes(f)))
        .map(({ to, name, who }) => row(to, sides(who), true, { ...meetups(list).find((o) => o.goal === to), name, note: sides(who) })),
      ...meetups(list).filter((o) => o.side === 'us' && !o.goal.ships && !o.goal.adrift).map((o) => row(o.goal, o.note, true, o)),
      ...SYS.fleets.filter((f) => f.side === 'us' && (!f.plan || f.plan.to.stop) && !list.includes(f)).map((f) => {
        const { to, at } = besides(f);
        return row(to, where(f), true, { name: f.name, team: f, at });
      }),
    ];
  };
  // the words for a trip, or for what would be one
  const said = ({ goal, to, team, sync, when }) => {
    const with_ = sync && flights().find((o) => o.fleets.includes(sync));
    if (team) return ['join', team.name];
    if (goal.ships) return when || goal.side === 'us' ? ['join', nameOf(goal)] : ['attack', goal.name];
    if (to.adrift) return ['join', to.name];
    if (with_) return [with_.side === 'us' ? 'join' : 'intercept', meetup(with_).name];
    if (to.link) return [linked(to) === 'us' ? 'defend' : 'cut', to.name];
    if (!to.field) return ['go to', 'open space'];
    return [owner(to) === 'us' ? 'defend' : 'take', to.name];
  };
  // the ways to come in, for one fleet or for several
  const manners = () => {
    const { goal, to } = trip,
      o = to.field?.core ?? prey(to) ?? to,
      weak = weakThen(o, meets(trip)),
      own = (f) => (to.field ? entry(outside(f), to) : unit(sub(whole(f), whole(goal)))),
      then = SYS.t + trip.n * SYS.tick,
      crews = to.field?.core?.own === 'them' ? nextTo(to, 'them', then).map((q) => ({ q, dir: unit(sub(bodyAt(q, then), bodyAt(to, then))) })) : [],
      turns = (dirs) => (list) => list.map((_, i) => dirs(list)[i % dirs(list).length]),
      up = [0, 0, 1],
      // somewhere on its way that they can be well before it
      left = prey(to)?.plan && ticksLeft(prey(to)) - 8,
      n = Math.max(...trip.ideas.map((i) => i.c?.n ?? 0));
    return [
      { name: 'straight in' },
      ...(left > n + 6 ? [{ name: 'by lying in wait', note: 'Stops on its way, and is there before it', at: SYS.t + ((n + left) / 2) * SYS.tick }] : []),
      ...(crew.length > 1
        ? [
            { name: 'from both sides', note: `Opposite each other, for a crossfire${crews.length ? ', and stops all crews' : ''}`, dirs: turns(([f]) => [own(f), mul(own(f), -1)]) },
            { name: 'from above and below', dirs: turns(() => [up, mul(up, -1)]) },
            ...(weak.length ? [{ name: weak.length > 1 ? 'from its weak sides' : 'from its weak side', dirs: turns(() => weak) }] : []),
          ]
        : [
            ...(weak.length ? [{ name: 'from its weak side', dirs: ([f]) => [[...weak].sort((d, e) => between(d, own(f)) - between(e, own(f)))[0]] }] : []),
            ...crews.map(({ q, dir }) => ({ name: `from the side of ${q.name}`, note: 'Stops the crews that come from there', dirs: () => [dir] })),
            { name: 'from above', dirs: () => [up] },
            { name: 'from below', dirs: () => [mul(up, -1)] },
            { name: 'from behind', dirs: ([f]) => [mul(own(f), -1)] },
          ]),
    ];
  };
  // what else there is to know about a trip
  const remarks = () => {
    const { to, ideas, n } = trip,
      own = ideas.filter((i) => i.c && !i.mate),
      dirs = [...own.map((i) => i.dir), ...mates().filter((m) => m.on).map((m) => m.f.plan.dir)],
      o = to.field?.core ?? prey(to) ?? to,
      weak = sided() && o.own !== 'us' ? weakThen(o, meets(trip)) : [],
      slow = ideas.filter((i) => i.mate && i.c);
    return [
      trip.missed && `Too late to catch ${trip.missed.name} on its way`,
      `There in ${soon(n * SYS.tick)}`,
      ...chances({ ...trip, dirs }),
      ...timing(to, n),
      trip.stuck && 'No way to that side in time',
      weak.length && own.every((i) => weak.some((w) => between(w, i.dir) < softness(o))) && (o.core ? 'Out of its guns' : 'On its weak side'),
      sided() && dirs.some((d) => dirs.some((e) => opposed(d, e))) && 'Crossfire',
      ...slow.map(({ f }) => `${f.name} waits ${soon((n - ticksLeft(f)) * SYS.tick)}`),
    ]
      .filter(Boolean)
      .join('. ');
  };
  // what to know about something before you pick it
  const hint = ({ to, sync }) => {
    if (sync) return ghosts.find((h) => h.sync === sync)?.note;
    return (to.body && !to.adrift) || to.link ? chances({ to, n: reach.get(to)?.n ?? 0 }).filter(Boolean).join('. ') : '';
  };
  // your other fleets, to go along or not. Those that stay together go together, and one that you are to meet is there already
  const company = (list) => {
    const met = trip.sync ? (flights().find((o) => o.fleets.includes(trip.sync))?.fleets ?? []) : [],
      here = trip.to.field,
      own = fleets().filter((f) => f.side === 'us' && !band(list[0]).includes(f) && !met.includes(f) && f !== trip.team && f !== trip.goal);
    return [...new Set(own.map((f) => band(f)[0]))].map((f) => {
      const all = band(f),
        on = all.every((f) => picked.has(f)),
        there = !!here && all.every((f) => f.in === here);
      return {
        name: listed(all),
        note: there ? 'Already there' : where(f),
        on,
        can: !there,
        set: () => {
          failed = on || planFor([...list, ...all], trip.goal, { at: trip.at }) ? '' : `No way there for ${listed(all)}`;
          if (!failed) for (const f of all) on ? picked.delete(f) : picked.add(f);
        },
      };
    });
  };
  // what there is to pick from at the step you are on
  const answers = (list) => {
    if (!making() && !verb) {
      // it takes a moment to work out how far everything is, and before that there is nothing to say about what it can't do
      const ready = everywhere(list).every((to) => reach.has(to));
      return VERBS.map(([v, none]) => {
        const l = objects(v, list).filter((o) => o.can);
        return {
          name: v,
          note: l.length ? l.map((o) => o.name.replace(' link', '')).join(', ') : ready ? none : '',
          can: l.length > 0,
          set: () => ([verb, failed] = [v, '']),
        };
      });
    }
    if (!making())
      return objects(verb, list).map((o) => ({
        ...o,
        time: o.here ? 'Here' : o.n ? soon(o.n * SYS.tick) : '',
        point: (on) => (pointed = on && !o.here ? { to: o.to, at: o.at, sync: o.sync, when: o.when, ...(o.sync ? {} : o.to.body ? { body: o.to } : fleetTo(o.to) ? { fleet: o.to } : {}) } : null),
        set: () => {
          pointed = null;
          aimAt(list, o.to, { at: o.at, team: o.team, sync: o.sync, when: o.when });
        },
      }));
    if (mustering) return company(list);
    if (faced())
      return manners().map((m) => ({
        ...m,
        on: (trip.manner?.name ?? 'straight in') === m.name,
        can: true,
        set: () => {
          rebend();
          alter(crew, { sides: new Map(), at: undefined, manner: m });
        },
      }));
    return [];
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
  // how many ticks from now a trip comes to its fight
  const meets = ({ to, n }) => (to.wait ? Math.max(0, Math.round((to.wait.at - SYS.t) / SYS.tick)) : n);
  // how long before or after others something gets to a place after n ticks, the closest first
  const timing = (to, n) => {
    if (to.wait) return [`${soon(to.wait.at - SYS.t - n * SYS.tick)} early`];
    if (!to.field && !to.link) return [];
    return SYS.fleets
      .filter((e) => e.side !== 'us' && e.plan?.to === to)
      .map((e) => ({ e, by: (n - ticksLeft(e)) * SYS.tick }))
      .sort((a, b) => Math.abs(a.by) - Math.abs(b.by))
      .map(({ e, by }) => (Math.abs(by) / pace() < 0.5 ? `Same time as ${e.name}` : `${soon(Math.abs(by))} ${by < 0 ? 'before' : 'after'} ${e.name}`));
  };
  // which crews can get to where a trip ends, by the time it gets there
  const chances = ({ to, n, dirs = [] }) => {
    const t = SYS.t + n * SYS.tick,
      siege = { b: to, dirs },
      from = (side, siege) => senders(to, side, t, null, siege),
      own = to.field?.core?.own;
    if (to.link) {
      const end = flips(to, 999 * size.pace)[0];
      return [
        !inReach(to, t) ? 'Too far apart by then' : !linked(to) ? `Their crews can't use it, whoever takes ${to.a.name} and ${to.b.name}` : linked(to) === 'us' ? 'Keeps your crews going' : `No more crews between ${to.a.name} and ${to.b.name}`,
        end && `They are too far apart in ${soon(end)}`,
      ];
    }
    if (!to.field?.core) return [];
    const yours = from('us').length ? `Your crews come from ${listed(from('us'))}` : worlds().some((b) => owner(b) === 'us') ? 'Too far away for your crews' : 'You have no crews yet',
      list = [...new Set([...crew, ...(making() ? mates().filter((m) => m.on).map((m) => m.f) : []), ...fleetsIn(to.field, 'us')])];
    if (own !== 'them') return [yours];
    const all = from('them'),
      left = from('them', siege),
      home = fleetsIn(to.field, 'them');
    return [
      left.length ? `Crews come from ${listed(left)}` : all.length ? `You stop the crews from ${listed(all)}` : 'No crews but its own',
      home.length && all.length && dirs.length && `They get through while ${listed(home)} ${home.length > 1 ? 'are' : 'is'} there`,
      mending(to, 'them', t, null, siege) >= breaking(list) && 'They mend it faster than you can break it',
      yours,
    ];
  };
  // while you choose, chevrons run straight from a fleet to what you point at
  const drawChevrons = (p, q, a) => {
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]),
      [ux, uy] = [(q[0] - p[0]) / long, (q[1] - p[1]) / long],
      step = px(11),
      to = long - px(14);
    for (let d = px(15) + ((performance.now() / 55) % 11) * eye.mark; d < to; d += step) {
      const at = (back, side) => [p[0] + ux * (d - px(back)) - uy * px(side), p[1] + uy * (d - px(back)) + ux * px(side)];
      // they fade in and out at the ends
      ink(COL.order, 1.4, a * Math.min(1, (d - px(15)) / px(14), (to - d) / px(8)));
      trace([at(4, 5), at(0, 0), at(4, -5)]);
    }
  };
  // where a target is n ticks from now
  const later = (to, n) => {
    const t = SYS.t + n * SYS.tick,
      e = to.wait?.e ?? (to.ships ? to : null);
    return e ? (e.plan ? onCourse(e.plan, (t - e.plan.since) / SYS.tick).p : e.pos) : to.link ? middle(to, t) : to.body ? bodyAt(to, t) : to.pos;
  };
  // how far the paths are in bending to what you point at or picked, from 0 to 1
  const bent = () => {
    const x = Math.max(0, Math.min(1, (performance.now() - bend.t) / BEND));
    return x * x * (3 - 2 * x);
  };
  // a path on its way there, `n` ticks from now so far. It ends at the ghost all the while
  const bending = ({ f, c, mate }, e, n, { goal, to, when, last }) => {
    if (e === 1) return c.path;
    const from = bend.from.get(f) ?? sample(mate ? rest(f) : [c.path[0], aimed(goal, when)]),
      off = mate ? [0, 0, 0] : sub(later(to, n), mix(later(to, bend.n), later(to, last), e));
    return sample(c.path).map((p, i, l) => add(mix(from[i], p, e), off, i / (l.length - 1)));
  };
  // once it is picked there is a path, and at its end a ghost: what they go to, where and when they get there
  const drawGhost = (to, n, col, a, text, more = {}) => {
    const e = to.wait?.e ?? (to.ships ? to : null),
      // the way it goes until then leads to it
      way = (i) => later(to, n * (1 - i)),
      [x, y] = see(way(0));
    if (!open(to)) {
      ink(col, 1.4, 0.7 * a, [2, 5]);
      trace(Array.from({ length: 21 }, (_, i) => see(way(i / 20))));
    }
    ink(col, 1.3, 0.9 * a, [3, 3]);
    if (e) stamp('fleet', x, y, px(6), { a: heading(way(0), sub(way(0), way(0.05))), full: false, clear: true });
    else if (to.link) gate(x, y, heading(way(0), sub(...[to.a, to.b].map((b) => bodyAt(b, SYS.t + n * SYS.tick)))));
    else to.body ? circle(x, y, px(10)) : frameRound(x, y, px(7));
    if (to.link) for (const b of [to.a, to.b]) line([x, y], see(add(mul(way(0), 0.6), bodyAt(b, SYS.t + n * SYS.tick), 0.4)));
    if (to.body) {
      ink(COL.planet, 1, 0.45 * a);
      spot(x, y, px(5));
    }
    taken.push([x - px(11), y - px(11), px(22), px(22)]);
    ink(col, 1, a);
    const { sync } = more,
      full = `${text}, ${soon(n * SYS.tick)}`,
      box = label(sync ?? more.key ?? to, full, x, y, px(sync ? 19 : 13), px(sync ? 17 : 12), 3, !!sync);
    ghosts.push({ to: e ?? to, n, x, y, box, full, ...more });
  };
  // the ghosts you can pick, with their names as buttons
  const drawButtons = () => {
    for (const { sync, full, box, late } of ghosts) {
      if (!sync) continue;
      const on = over?.sync === sync,
        [x, y, w, h] = box;
      ink(on ? COL[sync.side] : '#000', 1.4, on ? 1 : 0.8);
      g.fillRect(x, y, w, h);
      ink(COL[sync.side], 1.4, late && !on ? 0.5 : 1);
      g.strokeRect(x, y, w, h);
      if (on) ink('#000', 1, 1);
      g.fillText(full, x + 6 * eye.word, y + 15 * eye.word);
    }
  };
  // the way a fleet is still going to fly
  const drawFlight = (f, col, a) => {
    if (!f.plan) return;
    ink(col, 1.2, 0.6 * a);
    trace(rest(f).map(see));
  };
  // where the marks of the fleets on their way go. Those of a side that would cover each other are pushed apart, so that
  // a group looks the way it flies, only wider
  const loosened = () => {
    const l = SYS.fleets.map((f) => ({ f, at: see(f.pos) })).filter(({ at }) => at[0] === at[0]);
    for (let n = 0; n < 12; n++)
      l.forEach((p, i) => {
        for (const q of l.slice(i + 1)) {
          const [x, y] = [q.at[0] - p.at[0], q.at[1] - p.at[1]],
            d = Math.hypot(x, y),
            by = (px(WIDE) - d) / 2;
          if (p.f.side !== q.f.side || by <= 0) continue;
          const [ux, uy] = d ? [x / d, y / d] : [1, 0];
          p.at = [p.at[0] - ux * by, p.at[1] - uy * by];
          q.at = [q.at[0] + ux * by, q.at[1] + uy * by];
        }
      });
    return l;
  };
  const mark = (f, x, y, chosen, a) => {
    ink(COL[f.side], 1.5, a);
    // at a planet they stand in a row
    stamp('fleet', x, y, px(5.2), { a: f.in === SYS ? heading(f.pos, f.axis) : -TAU / 4, full: f.side === 'us', clear: true });
    if (chosen.has(f)) {
      ink(COL.order, 1.4, a);
      frameRound(x, y, px(12));
    }
    marks.push({ fleet: f, x, y });
    taken.push([x - px(8), y - px(8), px(16), px(16)]);
  };
  // the lines between planets that crews can go along: solid for one side, broken where a fleet has cut that, and dots
  // between planets of different sides. They fade as the two get too far apart
  const drawLinks = (a, pick, goal, pale) => {
    for (const l of SYS.pairs) {
      const far = apart(l.a.pos, l.b.pos) / SYS.reach;
      if (far > 1) continue;
      const side = linked(l),
        [p, q, mid] = [l.a, l.b, l].map((o) => see(o.pos)),
        cut = side && cutter(l),
        near = (from) => [mid[0] + (from[0] - mid[0]) * 0.28, mid[1] + (from[1] - mid[1]) * 0.28],
        long = Math.hypot(q[0] - p[0], q[1] - p[1]),
        [ux, uy] = [(q[0] - p[0]) / long, (q[1] - p[1]) / long],
        left = side && flips(l, SOON * size.pace)[0];
      ink(goal === l ? COL.order : side ? COL[side] : COL.planet, 1.1, a * pale(l) * 0.85 * Math.min(1, 0.25 + (1 - far) * 5), cut ? [3, 5] : side ? [] : [2, 5]);
      for (const [end, way] of [
        [p, 1],
        [q, -1],
      ]) {
        // from the ring round a planet
        const off = Math.min(px(side ? 10 : 4), long / 2) * way;
        line([end[0] + ux * off, end[1] + uy * off], cut ? near(end) : mid);
      }
      // a siege stops them right before the planet
      for (const [b, o, [x, y], way] of [
        [l.a, l.b, p, 1],
        [l.b, l.a, q, -1],
      ]) {
        if (!side || long < px(60) || !shut(b, o, side)) continue;
        const [cx, cy] = [x + ux * way * px(24), y + uy * way * px(24)];
        ink('#000', 4, a);
        line([x, y], [cx, cy]);
        ink(COL[other(side)], 1.4, a);
        for (const by of [-1.5, 1.5]) line([cx + ux * by - uy * px(9), cy + uy * by + ux * px(9)], [cx + ux * by + uy * px(9), cy + uy * by - ux * px(9)]);
      }
      if (left) {
        ink(COL[side], 1, a * pale(l));
        g.fillText(soon(left), mid[0] + px(10), mid[1] - px(6));
        taken.push([mid[0] + px(10), mid[1] - px(18), 34 * eye.word, 16 * eye.word]);
      }
      // the middle is a place to go to
      if (!pick) continue;
      ink(goal === l ? COL.order : side ? COL[side] : COL.planet, 1.2, a * pale(l));
      gate(mid[0], mid[1], Math.atan2(uy, ux));
    }
  };
  // the stretch of its own orbit that a planet goes along from one time to another, in the seconds to come. It is a flat
  // band with a bar inside every ten seconds, and slanted stripes while it is `cut`. Where it ends it has a solid cap, and
  // where it only goes on for longer than is shown it fades out, the same on every orbit. The next cap says when in words if
  // it is `told`, unless it is right at the planet
  const drawStretch = (b, [from, end], { a, cut, told }) => {
    const far = ahead(b),
      part = 1.25 * size.pace,
      hue = owner(b) ? COL[owner(b)] : COL.planet,
      at = (t, by = 0) => {
        const p = bodyAt(b, SYS.t + t);
        return see(add(p, unit(p), px(by * 5) / scale()));
      },
      shade = (t) => a * (1 - (t / (AHEAD * size.pace)) ** 2),
      // the bars are counted from an end, so that they stay where they are and the planet flies past them
      fixed = end < far ? end : from > 0 ? from : -SYS.t;
    for (let k = Math.floor((from - fixed) / part); fixed + k * part < end; k++) {
      const [t, next] = [Math.max(from, fixed + k * part), Math.min(end, fixed + (k + 1) * part)],
        half = (t + next) / 2;
      ink(hue, 1.3, shade(half));
      for (const by of [-1, 1]) trace([t, half, next].map((t) => at(t, by)));
      if (!cut?.(t)) {
        if (k % 8 === 0 && t > from + part && t < end - part) line(at(t, -0.45), at(t, 0.45));
      } else if (k % 2 && next + part <= end) {
        g.beginPath();
        for (const p of [at(t, -1), at(half, -1), at(next, -1), at(next + part, 1), at(half + part, 1), at(t + part, 1)]) g.lineTo(p[0], p[1]);
        g.fill();
      }
    }
    const [mx, my] = see([0, 0, 0]),
      [bx, by] = at(0),
      next = from > 0 ? from : end;
    for (const t of [from, end]) {
      if (t <= 0 || t >= far) continue;
      const [x, y] = at(t),
        text = `${t === from ? 'from' : 'until'} ${soon(t)}`,
        wide = g.measureText(text).width,
        // on the outside of the orbit
        [left, low] = [Math.max(4, Math.min(eye.wide - wide - 4, x < mx ? x - wide - px(12) : x + px(12))), y + px(y < my ? -7 : 17)];
      ink(hue, px(4), a);
      line(at(t, -1.7), at(t, 1.7));
      if (!told || t !== next || Math.hypot(x - bx, y - by) < px(40)) continue;
      ink('#fff', 1, a);
      g.fillText(text, left, low);
      taken.push([left, low - 12 * eye.word, wide, 16 * eye.word]);
    }
  };
  // how many seconds to come to show on an orbit, up to once round
  const ahead = (b) => Math.min(AHEAD * size.pace, TAU / Math.abs(b.turn));
  // which planets can send crews to one, whoever holds them: on the orbit of each, the stretches where it is near enough.
  // `at` is how many seconds until you get there, or 0, which has a ghost of each on it. A stretch is broken while its
  // crews would be stopped: on the link, at the planet they leave, or at one of their own that is cut off, also by where
  // you come in. A fleet of theirs at any other planet lets them in, so there nothing stops them
  const drawAhead = (to, at, a) => {
    const dirs = at ? [...ideas.filter((i) => i.c), ...(making() ? mates().filter((m) => m.on) : []).map((m) => m.f.plan)].map((i) => i.dir) : [];
    for (const b of worlds()) {
      if (b === to) continue;
      const side = owner(b),
        hue = side ? COL[side] : COL.planet,
        link = SYS.pairs.find((l) => beyond(l, to) === b),
        // a fleet on a link leaves when the planets part
        cut = (t, from) => {
          const then = SYS.t + t,
            siege = side === 'them' && t >= at && { b: to, dirs };
          return side && ((!from && cutter(link, side, then)) || shut(b, to, side, then) || (owner(to) === side && shut(to, b, side, then, siege)));
        };
      for (const [i, [from, end]] of spans({ a: to, b }, ahead(b)).entries()) {
        drawStretch(b, [from, end], { a, cut: (t) => cut(t, from), told: !i });
        if (!at || at < from || at >= end) continue;
        const [x, y] = see(bodyAt(b, SYS.t + at));
        ink('#000');
        spot(x, y, px(8));
        ink(hue, 1.3, a, [3, 3]);
        circle(x, y, px(8));
        ink(COL.planet, 1, 0.45 * a);
        spot(x, y, px(4));
      }
    }
  };
  // the crews on their way, and a puff where one was stopped
  const drawCrews = (a) => {
    for (const { side, pos, much } of SYS.crews) {
      if (!pos) continue;
      const [x, y] = see(pos);
      // the ones that nobody waits for are faint
      ink(COL[side], 1.4, a * (much > 0 ? 1 : 0.45));
      stamp('crew', x, y, px(4.5), { a: 0 });
    }
    for (const { side, pos, t } of SYS.lost) {
      const part = (SYS.t - t) / (0.5 * size.pace),
        [x, y] = see(pos);
      ink(COL[side], 1.2, a * (1 - part));
      circle(x, y, px(6 + part * 12));
    }
  };
  const drawSystem = (chosen, a, place) => {
    marks = [];
    const { k } = size,
      // once you said what to do, only what that can be about stands out
      able = crew.length && !making() && verb && a ? new Map(objects(verb, crew).filter((o) => o.can).map((o) => [o.to.in && o.to.in !== SYS ? o.to.in.planet : o.to, o])) : null,
      pale = (o) => (able && !able.has(o) && !chosen.has(o) ? 0.3 : 1),
      sending = ideas.filter((i) => i.c && i.z === SYS),
      picks = !!trip && ideas === trip.ideas,
      busy = making() && ideas === trip.ideas,
      goal = place ?? (sending[0] && after(sending[0].to, sending[0].next?.to)),
      orbits = worlds().map((b) => b.R),
      // faint rings where there is nothing else, so that the wide gaps have some too
      rings = [orbits[0] * 0.2, orbits[0] * 0.57, ...orbits.slice(1).flatMap((R, i) => (R > orbits[i] * 1.5 ? [(R + orbits[i]) / 2] : [])), (LAST + RIM) * 0.5 * k, RIM * k],
      well = (x, y) => -30 * k * Math.exp(-Math.hypot(x, y) / (16 * k));
    grid(rings, orbits, RIM * k, well, 0.35 + 0.65 * a);
    const [sx, sy, sk] = see([0, 0, 0]);
    ink('#fff');
    spot(sx, sy, Math.max(px(3), Math.min(400, Math.max(px(7), 7 * scale()) * sk)));
    if (a) drawCrews(a);
    // once you picked where to go, what counts is how the links will be then
    if (a) drawLinks(a, chosen.size > 0, goal, (l) => (busy && l !== goal ? 0.35 : pale(l)));
    // what is to come, for what you go to or point at, the same before and after you pick it
    const n = picks ? meets(trip) : Math.max(0, ...sending.map((i) => i.c.n)),
      room = taken.length,
      about = goal ?? over?.body ?? (over?.to?.in && over.to.in !== SYS ? over.to.in.planet : over?.to);
    if (a && about?.link && inReach(about))
      for (const b of [about.a, about.b]) drawStretch(b, spans(about, ahead(b))[0], { a, told: true });
    if (a && about?.body && !about.adrift) drawAhead(about, n * SYS.tick, a);
    // while you point around, the names of the ghosts must not make way, or they would slip from under the pointer
    if (!picks) taken.length = room;
    if (a) for (const f of SYS.fleets) if (!picks || !sending.some((i) => i.f === f)) drawFlight(f, COL[f.side], a * (busy ? 0.4 : chosen.size && !chosen.has(f) ? 0.6 : 1));

    for (const {
      f,
      at: [x, y],
    } of loosened()) {
      if (f.ring && !f.plan) {
        ink(chosen.has(f) ? COL.order : COL[f.side], 1.5, 0.4 * pale(f));
        fading(arc(f.ring.n, f.ring.R, f.pos, 0.1), 0.4 * pale(f));
      }
      mark(f, x, y, chosen, pale(f));
      if (!able?.has(f)) continue;
      ink(COL.order, 1, a);
      label(f, `${f.name}, ${soon(able.get(f).n * SYS.tick)}`, x, y, px(10), px(10), 3);
    }

    for (const b of SYS.bodies) {
      const [x, y, q] = see(b.pos),
        z = b.field;
      if (x !== x) continue;
      const big = GLOBE * scale() * q;
      marks.push({ body: b, x, y });
      if (z.core && b.field !== here()) {
        ink(COL.planet, 1, pale(b));
        spot(x, y, Math.max(px(4), big));
        taken.push([x - px(12), y - px(12), px(24), px(24)]);
        if (owner(b)) {
          ink(COL[owner(b)], 1.4, a * pale(b));
          circle(x, y, Math.max(px(9), big + px(5)));
        }
      }
      if (!a) continue;
      // a fight is a ring that is shared out by who is stronger there
      const r = Math.max(px(17), big + px(8)),
        [us, them] = ['us', 'them'].map((s) => weight(fleetsIn(z, s)) + (z.core?.own === s && z.core.hp > 0 ? 6 : 0));
      if (b.adrift) {
        ink('#fff', 1.3, a);
        stamp('clash', x, y, px(6));
      }
      if (fought(z)) shares(x, y, r * (1 + 0.12 * Math.sin(performance.now() / 160)), { us, them }, 1.6, a);
      // who is there, yours first
      ['us', 'them'].forEach((s, row) => {
        const l = fleetsIn(z, s),
          up = row && fleetsIn(z, 'us').length ? 1 : 0;
        l.forEach((f, i) => mark(f, x + (i - (l.length - 1) / 2) * px(WIDE), y + r + px(13 + up * 19), chosen, a * (chosen.has(f) ? 1 : pale(b))));
      });
      if (!b.name) continue;
      const it = able?.get(b),
        text = it ? `${it.to === b ? b.name : `${it.name}, at ${b.name}`}, ${soon(it.n * SYS.tick)}` : b.name;
      ink(it ? COL.order : '#fff', 1, a * pale(b));
      g.fillText(text, x + r + px(5), y + 5 * eye.word);
      taken.push([x + r + px(5), y - 8 * eye.word, g.measureText(text).width, 16 * eye.word]);
    }
    if (!a) return;

    // what you are choosing, and then where everyone else is going
    ghosts = [];
    const when = goal && (ideas === trip?.ideas ? trip.when : over?.when),
      there = goal && (when ? see(aimed(goal, when)) : onMap(goal));
    if (goal) {
      const [x, y] = there;
      ink(COL.order, 1.4, a * (picks ? 0.5 : 1));
      goal.body ? circle(x, y, px(12)) : frameRound(x, y, px(open(goal) ? 7 : goal.link ? 17 : 11));
      if (open(goal) && goal.pos[2]) {
        // how high a place is
        ink(COL.order, 1, 0.6 * a, [3, 4]);
        line([x, y], see([goal.pos[0], goal.pos[1], 0]));
      }
    }
    if (place) for (const f of chosen) drawChevrons(onMap(f), there, a);
    const e = making() || !picks ? bent() : 1,
      end = bend.n + (n - bend.n) * e,
      to = picks ? trip.to : sending[0]?.to;
    shown = new Map();
    shownN = end;
    shownTo = goal;
    if (sending.length && e) shownAt = performance.now();
    for (const i of sending) {
      const { f, c, mate } = i,
        path = bending(i, e, end, { goal, to, when, last: n });
      if (e || picks) {
        shown.set(f, sample(path));
        ink(mate ? COL.us : COL.order, 1.4, 0.9 * a);
        trace(path.map(see));
      }
      const left = mate ? 0 : !picks ? 1 : making() && bend.first ? 1 - e : 0;
      if (left) drawChevrons(onMap(f), there, a * left);
    }
    if (picks && sending.length) drawGhost(trip.to, end, COL.order, a, nameOf(trip.to), { key: trip.goal });
    // before that, everyone else has a ghost that says where they are going. With a fleet selected it is a button
    if (!busy) {
      for (const o of meetups(crew))
        if (chosen.size) drawGhost(o.goal.ships ? o.goal : o.to, o.n, COL[o.side], a * 0.9, o.name, { goal: o.goal, at: o.at, sync: o.sync, when: o.when, late: o.late, note: o.note });
        else drawGhost(o.to, o.n, COL[o.side], a * 0.9, nameOf(o.to), { key: o.sync });
      if (!chosen.size)
        for (const f of SYS.fleets) {
          const { pass, since } = f.plan ?? {},
            turn = pass && pass.n - (SYS.t - since) / SYS.tick;
          if (turn > 0) drawGhost(pass.body, turn, COL[f.side], 0.6 * a, `past ${pass.body.name}`, { key: f });
        }
    }
    // a ghost you point at is there already
    if (!picks && sending.length && e && !over?.sync) drawGhost(to, end, COL.order, a, nameOf(to), { key: goal });
    drawButtons();
    // the fleet you point at says its name, and how many ships go with its lead
    const f = over?.to?.ships && over.to;
    if (!f || busy) return;
    const { x, y } = marks.find((m) => m.fleet === f);
    ink(COL[f.side], 1, a);
    label(f, `${f.name} ${f.ships.length - 1}`, x, y, px(12), px(12), 3);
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
      ink(COL.planet, 1.4, a);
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
          ink(COL[p.own], 1.4, a);
          if (part) circle(x, y, R + 6 + i * 5, part);
        }
      }
      if (p.hold > 0) {
        ink(COL[p.taker], 1.6, a);
        circle(x, y, R + 6, p.hold);
      }
      taken.push([x - R, y - R, R * 2, R * 2]);
      ink('#fff', 1, a);
      const from = p.own ? senders(z.planet, p.own) : [];
      label(p, `${p.name}${from.length ? `, crews from ${listed(from)}` : ''}`, x, y, R + 8 + p.level * 5, undefined, 1);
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
      if (a > 0.4) for (const x of f.ships) drawShip(x, f.side, f.axis);
      if (on) {
        ink(COL.order, 1.4, a);
        frameRound(m[0], m[1], 17);
      }
      const low = Math.max(20, 1.3 * s);
      boxes.push([f, m, low]);
      taken.push([m[0] - low * 0.8, m[1] - low * 0.8, low * 1.6, low * 1.6 + 6]);
    };
    // where crews come in, up to a bar where they are stopped
    if (z.core?.own)
      for (const q of nextTo(z.planet, z.core.own)) {
        const dir = unit(sub(q.pos, z.pos)),
          at = (r) => see(mul(dir, r)),
          stop = shut(z.planet, q, z.core.own),
          across = mul(cross(dir, [0, 0, 1]), 1.2),
          [x, y] = at(EDGE + 1);
        ink(COL[z.core.own], 1.2, a);
        line(at(EDGE), at(stop ? 7 : GLOBE + 1.5));
        g.fillText(q.name, x - 4, y + 5);
        ink(COL[other(z.core.own)], 1.4, a);
        if (stop) line(see(add(mul(dir, 7), across)), see(add(mul(dir, 7), across, -1)));
      }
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
  // a ball round something, with where it is weak on it
  const drawBall = (o) => {
    const at = o.pos,
      R = o.core ? 4 : BALL,
      mid = turn(at)[2],
      weak = weakSides(o),
      wide = weak.length && softness(o);
    for (const w of weak) {
      const near = turn(add(at, w))[2] < mid;
      ink(COL.planet, near ? 1.3 : 1, near ? 1 : 0.45, near ? [] : [3, 4]);
      for (const part of CAPS) trace(wheel(add(at, w, Math.cos(part * wide) * R), w, Math.sin(part * wide) * R, 28), true);
    }
    const [x, y, k] = see(at);
    ink('#fff', 1, 0.5);
    circle(x, y, R * scale() * k);
  };
  // where something will be weak, n ticks from now. A fleet on its way points where it goes
  const weakThen = (o, n) => {
    if (!fleetTo(o) || !o.plan) return weakSides(o);
    const [p, q] = track(o, n + 1).slice(n);
    return weakSides({ ...o, axis: unit(sub(q, p)) });
  };
  // the ball in the window of a trip, turned the way the map is: where it is weak there, and a mark for each fleet
  const drawSides = () => {
    const { to, ideas } = trip,
      o = to.field?.core ?? prey(to) ?? to,
      weak = o.own === 'us' ? [] : weakThen(o, meets(trip)),
      on = (d) => {
        const [x, y] = turn(add(eye.mid, d));
        return [x * SIDES, -y * SIDES];
      },
      behind = (d) => turn(add(eye.mid, d))[2] > 0,
      all = [...ideas, ...mates().filter((m) => !ideas.some((i) => i.f === m.f)).map(({ f }) => ({ f, dir: f.plan.dir, c: f.plan, mate: true }))].filter((i) => i.c),
      names = [];
    ink('#fff', 1, 0.6);
    circle(0, 0, SIDES);
    for (const w of weak) {
      const u = square(w, [1, 0.3, 0.2]),
        v = cross(w, u),
        far = behind(w);
      ink(COL.planet, far ? 1 : 1.3, far ? 0.45 : 1, far ? [3, 4] : []);
      for (const part of CAPS) {
        const wide = part * softness(o);
        trace(Array.from({ length: 28 }, (_, i) => on(add(add(mul(w, Math.cos(wide)), u, Math.cos((i / 28) * TAU) * Math.sin(wide)), v, Math.sin((i / 28) * TAU) * Math.sin(wide)))), true);
      }
    }
    // where its crews come from, with a bar where a fleet of yours stops them
    if (o.own === 'them') {
      const then = SYS.t + trip.n * SYS.tick;
      for (const q of nextTo(to, 'them', then)) {
        const dir = unit(sub(bodyAt(q, then), bodyAt(to, then))),
          [x, y] = on(dir),
          l = Math.max(1, Math.hypot(x, y)),
          [ux, uy] = [x / l, y / l],
          far = behind(dir);
        ink(COL.them, 1.3, far ? 0.6 : 1, far ? [3, 3] : []);
        line([x * 0.3, y * 0.3], [x * 1.12, y * 1.12]);
        if (shut(to, q, 'them', then, { b: to, dirs: all.map((i) => i.dir) })) {
          ink(COL.us, 1.6);
          line([x * 1.12 - uy * 7, y * 1.12 + ux * 7], [x * 1.12 + uy * 7, y * 1.12 - ux * 7]);
        }
        names.push({ name: q.name, x: ux * (SIDES - 4), y: uy * (SIDES + 6), left: ux < 0, col: COL.them, a: far ? 0.6 : 1 });
      }
    }
    ink(prey(to) ? COL.them : COL.planet, 1.5);
    prey(to) ? stamp('fleet', 0, 0, 5, { a: -TAU / 4, full: false }) : spot(0, 0, 6);
    for (const { f, dir, mate } of all) {
      const [x, y] = handle(dir),
        l = Math.max(1, Math.hypot(x, y)),
        [ux, uy] = [x / l, y / l],
        [tx, ty] = [x * 0.62, y * 0.62],
        far = behind(dir),
        r = mate ? 6 : 8;
      // an arrow from the mark to the ball
      ink(mate ? COL.us : COL.order, 1.3, far ? 0.55 : 1, far ? [3, 3] : []);
      line([x, y], [tx, ty]);
      line([tx, ty], [tx + ux * 6 - uy * 4, ty + uy * 6 + ux * 4]);
      line([tx, ty], [tx + ux * 6 + uy * 4, ty + uy * 6 - ux * 4]);
      g.setLineDash([]);
      stamp('fleet', x, y, r * 0.75, { a: Math.atan2(-y, -x), full: !mate });
      if (all.length > 1) names.push({ name: f.name, x, y, left: ux < 0, col: g.fillStyle, a: g.globalAlpha });
    }
    // the names on each side go under each other
    for (const left of [true, false]) {
      let low = -Infinity;
      for (const { name, x, y, col, a } of names.filter((n) => n.left === left).sort((a, b) => a.y - b.y)) {
        ink(col, 1, a);
        low = Math.max(low + 14, y + 5);
        g.textAlign = left ? 'right' : 'left';
        g.fillText(name, x + (left ? -11 : 11), low);
      }
    }
    g.textAlign = 'left';
  };

  return {
    tilt: 0.6,
    deep: true,
    points: () => Array.from({ length: 24 }, (_, i) => mul(flat((i / 24) * TAU), RIM * 0.92 * size.k)),
    begin: (to = start, n = count) => {
      [start, count] = [to, n];
      openSystem(size, start, count);
      Object.assign(eye, { deep: true, far: RIM * 3.3 * size.k, near: 1, slide: [0, 0] });
      [spotOn, zoom, aiming, ideas, thought, marks, reach, ghosts, over] = [null, null, null, [], {}, [], new Map(), [], null];
      [trip, crew, seen, pulling, turning] = [null, [], -1, null, null];
      turnTo('target');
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
    // far out a click answers the step you are on
    send: (list, t) => {
      if (close() > 0.5) return go(list, t);
      keepUp(list);
      if (!making()) aimAt(list, t.to, { at: t.at, sync: t.sync, when: t.when });
    },
    // while an order is being made, a click on nothing is only that
    making,
    picks: () => close() < 0.5,
    band,
    confirm: leave,
    back: undo,
    // the order as it stands, for the window: its words, what else there is to know, and what the word you are on could be
    order: () => {
      if (!crew.length || (close() > 0.5 && !making())) return null;
      const on = making(),
        last = on && step === 'approach',
        others = crew.filter((f) => !band(crew[0]).includes(f)),
        // what a click would do is all there is to see while you point at it on the map, but empty space is no such thing
        at = !on && !pointed && over && (over.sync || !open(over.to)) && over.fleet?.side !== 'us' && !crew.every((f) => f.in === over.to.field) ? over : null,
        [does, what] = on ? said(trip) : at ? said({ ...at, goal: at.to }) : [verb, null],
        n = at && !at.sync && reach.get(at.to)?.n,
        no = failed && (!at || refused === about(crew, at)) ? failed : '',
        ask = (text) => ({ text, ask: true }),
        // a word you picked goes back to where you picked it
        word = (text, set) => ({ text, set }),
        words = [
          { text: `${listed(last ? band(crew[0]).filter((f) => crew.includes(f)) : crew)},` },
          does ? word(does, () => turnTo('target')) : ask('do what?'),
          ...(what ? [does === 'go to' ? { text: what } : word(what, () => (turnTo('target'), (verb = does)))] : does ? [ask('what?')] : []),
          // these two are picked in any order, and the one you are on has its list below
          ...(last ? [{ ...word(others.length ? `with ${listed(others)}` : does === 'join' ? 'with no one else' : 'alone', () => (mustering = !mustering)), ask: mustering }] : []),
          ...(last && faced() ? [{ ...word(trip.manner?.name ?? 'straight in', () => (mustering = false)), ask: !mustering }] : []),
        ];
      return {
        step: mustering ? 'fleets' : on ? step : 'target',
        words,
        notes: last ? [failed, remarks()].filter(Boolean).join('. ') : no || (at ? [n && `There in ${soon(n * SYS.tick)}`, hint(at)].filter(Boolean).join('. ') : !on && trip && !verb ? `Now: ${said(trip).join(' ')}, ${soon(meets(trip) * SYS.tick)}` : ''),
        rows: at ? [] : answers(crew),
        can: last,
        ball: last && faced() && !mustering,
      };
    },
    // the ball in that window. Pressing it takes the nearest mark, and turns it from there
    drawSides,
    grab: (x, y) => {
      const { f, at, from } = trip.ideas
        .filter((i) => i.c && !i.mate)
        .map((i) => ({ f: i.f, at: handle(i.dir), from: pointer(i.dir, HANDLE) }))
        .sort((a, b) => Math.hypot(a.at[0] - x, a.at[1] - y) - Math.hypot(b.at[0] - x, b.at[1] - y))[0];
      const near = Math.hypot(at[0] - x, at[1] - y) < 16;
      turning = { f, by: near ? [from[0] - x, from[1] - y] : [0, 0] };
      if (!near) face(f, pointing([x, y], HANDLE));
    },
    twist: (x, y) => turning && trip && face(turning.f, pointing([x + turning.by[0], y + turning.by[1]], HANDLE)),
    release: () => (turning = null),
    // holding an enemy fleet or planet up close picks the side to come in from. The ball goes along with it, so that
    // the side you picked stays picked
    hold: (t, x, y) => {
      if (close() < 0.5) {
        // a place has a height
        return making() && step === 'approach' ? (pulling = { y, z: trip.to.pos[2] }) : null;
      }
      if (t.lift) return (aiming = { lift: t.lift, z: t.z, from: t.lift.pos[2], y });
      if (t.z && ((t.fleet && t.fleet.side !== 'us') || (t.core && t.core.own !== 'us'))) aiming = { ...t, dir: null, off: [x - t.x, y - t.y], from: [x, y] };
      return aiming;
    },
    swing: (x, y, list) => {
      if (pulling) {
        const { y: from, z } = pulling,
          [a, b] = trip.to.pos,
          most = 200 * size.k;
        return alter(list, { goal: { pos: [a, b, Math.max(-most, Math.min(most, z + (from - y) / (scale() * Math.max(0.3, Math.cos(eye.tilt)))))] } });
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
      const first = [...chosen][0];
      return [
        ...(here() && first ? Object.entries(SHAPES).map(([k, s]) => ({ name: s.name, on: [...chosen].every((f) => f.shape === k), set: () => chosen.forEach((f) => (f.shape = k)) })) : []),
        ...(eye.near > 1.3 ? [{ name: 'Zoom out', set: out }] : []),
        ...(chosen.size > 1 ? [band(first).length === chosen.size ? { name: 'Split up', set: () => chosen.forEach((f) => (f.team = null)) } : { name: 'Combine', set: () => combine([...chosen]) }] : []),
      ];
    },

    draw: (chosen, hover) => {
      picked = chosen;
      routing = choosing(chosen);
      const near = close();
      eye.mark = 0.6 + 0.4 * near;
      eye.word = 0.75 + 0.25 * near;
      write();
      const a = 1 - near;
      for (const [d, bright] of DUST) {
        const x = turn(add(d, eye.mid));
        if (x[2] < 0.2) continue;
        ink('#fff', 1, bright);
        g.fillRect(eye.wide / 2 + (x[0] / x[2]) * 700, eye.high / 2 - (x[1] / x[2]) * 700, 1.3, 1.3);
      }

      // what an order would do is shown for what you point at, unless they are on their way there already
      B = SYS;
      const list = [...chosen];
      // how soon they could be anywhere, one place at a time, since each takes a moment to work out
      const who = list.map((f) => f.name).join(),
        goals = close() < 0.5 && list.length ? everywhere(list) : [];
      for (const to of reach.keys()) if (!goals.includes(to) || reach.get(to).who !== who) reach.delete(to);
      const next = goals.filter((to) => reach.get(to)?.when !== SYS.t).sort((d, e) => (reach.get(d)?.t ?? 0) - (reach.get(e)?.t ?? 0))[0];
      if (next && performance.now() - (reach.get(next)?.t ?? 0) > 250) {
        // the same as if you picked it
        reach.set(next, { n: planFor(list, next)?.low, when: SYS.t, t: performance.now(), who });
      }
      keepUp(list);
      B = SYS;
      const under = aiming ?? (pulling || making() ? null : (pointed ?? (hover ? target(...hover, chosen) : null))),
        yours = under?.fleet?.side === 'us' && !pointed,
        same = under && list.every((f) => f.plan?.to === under.to || (f.in === SYS && f.plan && f.next?.to === under.to) || (under.body && !under.z && f.in === under.body.field)) && !under.sync,
        aim = under && !under.lift && !yours && list.length && (aiming || !same) ? under : null,
        // empty space is all round, so only the chevrons go there until you pick it
        empty = !!aim && !aim.sync && open(aim.to) && !aim.to.core,
        t = empty ? null : aim;
      if (t) {
        // the same courses as a moment ago for as long as they work, so that they do not swap about
        const key = about(list, t),
          kept = key === thought.key,
          now = performance.now(),
          turned = aiming?.dir && thought.dir && between(aiming.dir, thought.dir) > 0.5;
        // with time stopped there is nothing new to work out until you point at something else
        if (kept ? turned || (now - thought.t > 90 && (SYS.t !== thought.at || aiming)) : t.z || now - (thought.t ?? 0) > 60) {
          ideas = offer(list, t, aiming?.dir, kept && !turned ? ideas : []);
          // the path comes out of the chevrons, unless you saw another just now
          if (!kept) bend = { t: now + (now - shownAt < AGAIN ? -BEND : PAUSE), from: new Map(), n: t.when ? (t.when - SYS.t) / SYS.tick : 0 };
          thought = { key, at: SYS.t, t: now, dir: turned || !thought.dir || !kept ? aiming?.dir : thought.dir };
        }
      } else {
        ideas = trip && a ? trip.ideas : [];
        thought = {};
      }

      B = SYS;
      over = under ?? (making() ? (pointed ?? (hover ? target(...hover, chosen) : null)) : null);
      drawSystem(chosen, a, empty && !aim.z ? aim.to : null);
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
          for (const x of f.ships) drawShip(x, f.side, f.axis);
        }

      // up close the way is drawn as well
      for (const { z, c, mate } of ideas) {
        if (!c || z === SYS) continue;
        within(z, () => {
          ink(mate ? COL.us : COL.order, 1.5, 0.9);
          trace(c.path.map(see));
          beads(c.path);
          const e = see(c.path.at(-1));
          circle(e[0], e[1], 7);
        });
      }
      if (t?.z && (t.fleet || (t.core && t.core.own !== 'us')))
        within(t.z, () => {
          // what it is aimed at gets there by its own way
          const first = ideas.find((i) => i.c && i.z === t.z);
          if (first && t.fleet) {
            ink('#fff', 1.2, 0.6, [2, 5]);
            trace(track(t.to, first.c.n).map(see));
          }
          drawBall(t.to);
          for (const { dir } of ideas) {
            const [a, b] = [1, 0.55].map((s) => see(add(t.to.pos, dir, (t.to.core ? 4 : BALL) * s)));
            ink(COL.order, 1.4);
            line(a, b);
            spot(a[0], a[1], 5);
          }
        });
      for (const [z, name] of names) within(z, name);
    },
  };
};
