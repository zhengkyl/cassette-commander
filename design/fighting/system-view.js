// ---------- inside a system: a flat disc of orbits over the gravity mesh, with the star in the middle
const WELLS = () => [{ p: [0, 0, 0], m: 5 }, ...B.planets.map((p) => ({ p: p.p, m: 0.8 }))],
  sag = (x, y, wells) => -0.4 - wells.reduce((n, w) => n + w.m / (1.4 + Math.hypot(x - w.p[0], y - w.p[1])), 0);
let mesh = [];
const systemView = (how) => ({
  tilt: 0.62,
  points: () => Array.from({ length: 24 }, (_, i) => mul(flat((i / 24) * TAU), EDGE)),
  begin: () => {
    engage(how);
    const wells = WELLS(),
      R = EDGE + 1;
    mesh = [];
    for (let i = -R; i <= R; i += 2)
      for (const across of [0, 1]) {
        const w = Math.sqrt(R * R - i * i),
          l = [];
        for (let t = -w; t <= w + 0.01; t += Math.max(0.1, w / 18)) l.push(across ? [t, i, sag(t, i, wells)] : [i, t, sag(i, t, wells)]);
        mesh.push(l);
      }
  },
  step: (dt, chosen) => fight(dt, chosen),
  over: () => B.over,
  leads: () => fleetsOf('us'),
  send: (list, t) => order(list, t.p, t.fleet ?? t.planet),
  target: (x, y) => {
    let best = null,
      d = 24;
    for (const [key, l] of [
      ['planet', B.planets],
      ['fleet', B.fleets],
    ])
      for (const o of l) {
        const [a, b] = see(key === 'fleet' ? o.lead.pos : o.p),
          e = Math.hypot(a - x, b - y) - (key === 'fleet' ? 4 : 0);
        if (e < d) [best, d] = [{ [key]: o, p: o.p ?? o.pos, x: a, y: b }, e];
      }
    if (best) return best;
    const p = ground(x, y);
    return p && len(p) < EDGE + 2 ? { p, x, y } : null;
  },
  acts: (chosen) => (how.acts ?? []).map((a) => ({ name: a.name, on: a.on && chosen.size > 0 && [...chosen].every(a.on), set: () => chosen.forEach(a.set) })),
  say: () => [
    `Planets ${B.planets.filter((p) => p.own === 'us').length} to ${B.planets.filter((p) => p.own === 'them').length}`,
    B.shut?.us ? 'Your road is cut, so no ships are coming' : 'Small ships are coming along your road',
    ...(B.shut?.them ? ['Their road is cut'] : []),
  ],

  draw: (chosen) => {
    ink(COL.mesh, 1, 0.55);
    for (const l of mesh) trace(l.map(see));
    ink(COL.planet, 1, 0.5);
    for (const p of B.planets) hoop([0, 0, 0], p.R);
    // the roads home
    for (const side of ['us', 'them']) {
      const at = gate(side);
      ink(COL[side], 2, 1, B.shut?.[side] ? [3, 5] : []);
      line(see(at), see(mul(at, 1.15)));
      const [x, y] = see(at);
      ink(COL[side]);
      trace([[x, y - 6], [x + 5, y], [x, y + 6], [x - 5, y]], true);
    }
    if (how.id === 'wings') {
      ink('#fff', 1, 0.45, [3, 6]);
      for (const y of [-2.75, 2.75]) line(see([-EDGE, y, 0]), see([EDGE, y, 0]));
    }
    if (how.id === 'net')
      for (const o of B.lines ?? []) {
        ink(COL[o.side], 1, 0.6);
        line(see(o.f.pos), see(o.g.pos));
      }
    if (how.id === 'orbits')
      for (const f of B.fleets) {
        ink(chosen.has(f) ? COL.order : COL[f.side], 1.3, chosen.has(f) ? 0.9 : 0.35, [5, 5]);
        hoop(f.round ? f.round.p : [0, 0, 0], f.R);
      }

    const [sx, sy, sk] = see([0, 0, 0]);
    ink('#fff');
    spot(sx, sy, 9 * sk);
    taken.push([sx - 9, sy - 9, 18, 18]);
    for (const p of B.planets) {
      const [x, y, k] = see(p.p);
      ink(COL.planet);
      spot(x, y, 6 * k);
      if (p.own) {
        ink(COL[p.own], 1, 0.45, [2, 5]);
        hoop(p.p, REACH_GUNS, 48);
        drawDefence(x, y, k, 10, p.level + 1, p.hp / GUNS[p.level].hp, COL[p.own]);
      } else {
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
      const m = see(f.lead.pos);
      if (chosen.has(f) && how.id !== 'orbits' && apart(f.goal, f.pos) > 1) {
        ink(COL.order, 1.5, 0.9, [5, 5]);
        line(m, see(f.goal));
      }
      if (Math.abs(f.pos[2]) > 0.8) {
        const foot = [f.lead.pos[0], f.lead.pos[1], 0];
        ink(COL[f.side], 1, 0.6);
        line(m, see(foot));
        hoop(foot, 0.5, 16);
      }
      for (const s of f.ships) drawShip(s, f.side);
      if (chosen.has(f)) {
        ink(COL.order, 1.6, 1, [4, 4]);
        circle(m[0], m[1], 16);
      }
      boxes.push([f, m]);
      taken.push([m[0] - 14, m[1] - 14, 28, 28]);
    }
    drawShots(B.shots, B.bursts);
    for (const [f, m] of boxes) {
      ink(COL[f.side]);
      label(f, `${f.name} ${f.ships.length - 1}`, m[0], m[1], 14);
    }
    for (const p of B.planets) {
      const [x, y, k] = see(p.p);
      ink('#fff');
      label(p, p.name, x, y, (8 + p.level * 5) * k, undefined, 1);
    }
  },
});
