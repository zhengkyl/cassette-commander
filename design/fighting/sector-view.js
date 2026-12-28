// ---------- the whole sector: stars, the links between them, and fleets that fly straight
const sectorView = {
  tilt: 0.42,
  points: () => W.stars.map((s) => s.p),
  begin: () => {
    begin(SECTOR);
    W.flow = sectorView.flow;
  },
  flow: 'near',
  step,
  over: () => W.over,
  leads: () => leads('us'),
  send: (list, t) => send(list, t.star ? t.star.i : (t.fleet.at ?? t.fleet.way[0])),
  target: (x, y) => {
    let best = null,
      d = 26;
    for (const s of W.stars) {
      const [a, b] = see(s.p),
        e = Math.hypot(a - x, b - y);
      if (e < d) [best, d] = [{ star: s, x: a, y: b }, e];
    }
    for (const f of W.fleets) {
      if (!f.lead) continue;
      const [a, b] = see(f.mid ?? f.pos),
        e = Math.hypot(a - x, b - y) - 4;
      if (e < d) [best, d] = [{ fleet: f, x: a, y: b }, e];
    }
    return best;
  },
  word: 'Small ships go to',
  acts: () => Object.entries(FLOWS).map(([k, name]) => ({ name, on: W.flow === k, set: () => (W.flow = sectorView.flow = k) })),
  say: () => [`Small ships ${count('us')} of ${room('us')}`, ...W.due.filter((d) => d.side === 'us').map((d) => `${d.name} is back in ${Math.ceil(d.t)} s`)],

  draw: (chosen) => {
    for (const [a, b] of W.links) {
      const [s, t] = [W.stars[a], W.stars[b]],
        same = s.own && s.own === t.own,
        cut = same && !(s.linked && t.linked);
      ink(same ? COL[s.own] : '#fff', same ? 1.6 : 1, same ? 0.9 : 0.4, cut ? [3, 5] : []);
      line(see(s.p), see(t.p));
    }
    const rings = (s) => (s.own ? Math.min(3, level(s) + 1) : 1);
    for (const s of W.stars) {
      const [x, y, k] = see(s.p);
      ink('#fff');
      spot(x, y, (s.home ? 6 : 3.2) * k);
      if (s.own) drawDefence(x, y, k, 10, rings(s), s.hp / strong(s).hp, COL[s.own], s.linked ? [] : [3, 4]);
      else {
        ink('#fff', 1, 0.5);
        circle(x, y, 10 * k);
      }
      if (s.hold > 0) {
        ink(COL[s.taker], 1.6);
        circle(x, y, 10 * k, s.hold);
      }
      taken.push([x - 8, y - 8, 16, 16]);
    }
    const boxes = [];
    for (const f of W.fleets) {
      const m = see(f.mid ?? f.pos);
      if (f.lead && f.way.length) {
        ink(chosen.has(f) ? COL.order : COL[f.side], 1.5, chosen.has(f) ? 0.9 : 0.35, [5, 5]);
        line(see(f.pos), see(W.stars[f.way[0]].p));
      }
      let [low, wide] = [0, 0];
      for (const s of f.ships) {
        if (!s.pos) continue;
        const [x, y, r] = drawShip(s, f.side, f.way.length ? sub(W.stars[f.way[0]].p, f.pos) : [0, 0, 1]);
        low = Math.max(low, y + r - m[1]);
        wide = Math.max(wide, Math.abs(x - m[0]) + r);
      }
      if (!f.lead) continue;
      if (chosen.has(f) || crossed(f)) {
        ink(crossed(f) ? '#fff' : COL.order, 1.4);
        crossed(f) ? circle(m[0], m[1], wide + 7) : frameRound(m[0], m[1], wide + 7);
      }
      boxes.push([f, m, wide, low]);
      taken.push([m[0] - wide, m[1] - low, wide * 2, low * 2]);
    }
    drawShots(W.shots, W.bursts);
    for (const [f, m, wide, low] of boxes) {
      ink(COL[f.side]);
      label(f, `${f.name} ${f.ships.length - 1}`, m[0], m[1], wide, low);
    }
    for (const s of W.stars) {
      const [x, y, k] = see(s.p);
      ink('#fff');
      label(s, s.name, x, y, (5 + rings(s) * 5) * k, undefined, 1);
    }
  },
};
