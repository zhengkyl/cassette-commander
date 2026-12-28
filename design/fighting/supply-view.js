// ---------- ways to show who can send crews to a planet over the seconds to come, to choose from. Each gets the planet's
// `place` some seconds from now, when you get there (`at`, or 0), how many seconds to show (`most`), and a `list` of
// planets that can help it, each with a `side` and the `spans` of time when it is near enough
const placeOf = (b, t) => bodyAt(b, SYS.t + t),
  // a line in space that gets fainter with time, from one time to another
  fadingWay = (at, from, end, most, a, n = 24) => {
    let last = see(at(from));
    for (let i = 1; i <= n; i++) {
      const t = from + ((end - from) * i) / n,
        next = see(at(t));
      g.globalAlpha = a * fade(t, most);
      line(last, next);
      last = next;
    }
  },
  fade = (t, most) => Math.max(0.06, (1 - t / most) ** 1.4),
  // a name on the outside of an orbit
  outward = (text, [x, y]) => {
    const [mx, my] = see([0, 0, 0]),
      wide = g.measureText(text).width,
      left = x < mx ? x - wide - 9 : x + 9,
      low = y + (y < my ? -5 : 15);
    g.fillText(text, left, low);
    taken.push([left, low - 12, wide, 16]);
  };
// a line for each planet that helps, for as long as it does, with its name at the end. `beside` is where the line of the
// i-th one runs on the screen
const drawLanes = ({ most, list, a, soon }, beside) =>
  list.forEach((q, i) => {
    const at = (t) => beside(q, t, i),
      n = 30;
    for (const [from, end] of q.spans) {
      ink(COL[q.side], 1.2);
      for (let j = 0; j < n; j++) {
        const [t, next] = [j, j + 1].map((j) => from + ((end - from) * j) / n);
        g.globalAlpha = a * Math.max(0.25, 1 - (0.75 * t) / most);
        line(at(t), at(next));
      }
      // lanes that end together share a label, on the outermost
      const near = (o, k) => Math.hypot(...beside(o, end, k).map((x, j) => x - at(end)[j])) < 18,
        same = list.filter((o, k) => o.spans.some((x) => Math.abs(x[1] - end) < most / 60) && near(o, k));
      if (same.at(-1) !== q) continue;
      const names = [...new Set(same.map((o) => o.side))].map((s) => [s, listed(same.filter((o) => o.side === s).map((o) => o.b))]);
      if (end < most) names.push(['', soon(end)]);
      ink('#fff', 1, a);
      const gap = 8,
        wides = names.map(([, text]) => g.measureText(text).width),
        wide = wides.reduce((sum, w) => sum + w + gap, -gap),
        [x, y] = at(end),
        [was, high] = at(end - (end - from) / n),
        // on from where it ends
        left = x + (x - was > 0.5 ? 6 : x - was < -0.5 ? -wide - 6 : -wide / 2),
        low = y + (Math.abs(x - was) > Math.abs(y - high) ? 5 : y > high ? 16 : -6);
      let along = left;
      names.forEach(([s, text], k) => {
        ink(COL[s] || '#fff', 1, a);
        g.fillText(text, along, low);
        along += wides[k] + gap;
      });
      taken.push([left, low - 12, wide, 16]);
    }
  });
const SUPPLY = [
  {
    name: 'Lanes',
    draw: (now) => {
      // beside the way it goes, on the outside
      const mid = see([0, 0, 0]),
        beside = (q, t, i, by = 15 + i * 7) => {
          const p = see(now.place(t)),
            far = Math.hypot(p[0] - mid[0], p[1] - mid[1]) || 1;
          return p.map((x, k) => x + ((x - mid[k]) / far) * by);
        };
      drawLanes(now, beside);
      now.list.forEach((q, i) => {
        for (const [from, end] of q.spans)
          for (const t of end < now.most ? [from, end] : [from]) {
            ink(COL[q.side], 1.2, now.a * Math.max(0.4, 1 - end / now.most));
            line(beside(q, t, i, 12 + i * 7), beside(q, t, i, 18 + i * 7));
          }
      });
    },
  },
  {
    // and a line from each planet that can help when you get there, from where it will be then
    name: 'Lanes and arrival',
    draw: (now) => {
      SUPPLY[0].draw(now);
      const { place, at, most, list, a } = now,
        [px, py] = see(place(at));
      if (!at) return;
      for (const { b, side, spans, barred } of list) {
        if (!spans.some((x) => x[0] <= at && at < x[1])) continue;
        const [x, y] = see(placeOf(b, at)),
          far = Math.hypot(x - px, y - py) || 1,
          [ux, uy] = [(x - px) / far, (y - py) / far],
          // it ends at a bar if you stop them
          from = barred ? Math.min(24, far / 2) : 11;
        // the way it goes until then
        ink(COL[side], 1.2);
        fadingWay((t) => placeOf(b, t), 0, at, most, 0.6 * a);
        ink(COL[side], 1.2, a);
        if (far > 24) line([px + ux * from, py + uy * from], [x - ux * 10, y - uy * 10]);
        if (barred) {
          ink(COL[other(side)], 1.6, a);
          tickOn([px + ux * from, py + uy * from], [x, y], 5);
        }
        ink(COL[side], 1.3, a, [3, 3]);
        circle(x, y, 9);
        ink(COL.planet, 1, 0.45 * a);
        spot(x, y, 5);
        ink(COL[side], 1, a);
        outward(b.name, [x, y]);
      }
    },
  },
  {
    name: 'Net',
    draw: ({ place, most, list, a, pace, soon }) => {
      for (const { b, side, spans } of list)
        for (const [from, end] of spans) {
          ink(COL[side], 1);
          for (let t = Math.ceil(from / pace / 5) * 5; t * pace < end; t += 5) {
            g.globalAlpha = 0.75 * a * fade(t * pace, most);
            line(see(place(t * pace)), see(placeOf(b, t * pace)));
          }
          fadingWay(place, from, end, most, 0.8 * a);
          fadingWay((t) => placeOf(b, t), from, end, most, 0.8 * a);
          if (end >= most) continue;
          ink(COL[side], 1.2, 0.9 * a);
          line(see(place(end)), see(placeOf(b, end)));
          ink('#fff', 1, a);
          outward(`${b.name} until ${soon(end)}`, see(place(end)));
        }
    },
  },
];
