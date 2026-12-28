// ---------- ways to show who can send crews to a planet over the seconds to come, to choose from. Each gets the planet's
// `place` some seconds from now, when you get there (`at`, or 0), how many seconds to show (`most`), and a `list` of planets
// that can help it, each with a `side` and the `spans` of time when it is near enough
const spanAt = (q, t) => q.spans.find(([from, end]) => from <= t && t < end), // when it can help, about a time
  placeOf = (b, t) => bodyAt(b, SYS.t + t),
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
const SUPPLY = [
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
  {
    name: 'Lanes',
    draw: ({ place, most, list, a, soon }) => {
      // beside the way it goes, on the outside
      const [mx, my] = see([0, 0, 0]),
        beside = (t, by) => {
          const [x, y] = see(place(t)),
            far = Math.hypot(x - mx, y - my) || 1;
          return [x + ((x - mx) / far) * by, y + ((y - my) / far) * by];
        };
      list.forEach(({ side, spans }, i) => {
        const by = 15 + i * 7;
        for (const [from, end] of spans) {
          const n = 30;
          ink(COL[side], 1.2);
          for (let j = 0; j < n; j++) {
            const [t, next] = [j, j + 1].map((j) => from + ((end - from) * j) / n);
            g.globalAlpha = a * Math.max(0.25, 1 - (0.75 * t) / most);
            line(beside(t, by), beside(next, by));
          }
          ink(COL[side], 1.2, a * Math.max(0.4, 1 - end / most));
          for (const t of end < most ? [from, end] : [from]) line(beside(t, by - 3), beside(t, by + 3));
          // lanes that end together share a label, on the outermost
          const ends = ({ spans }) => spans.some((x) => Math.abs(x[1] - end) < most / 60);
          if (list.findLastIndex(ends) !== i) continue;
          const names = [...new Set(list.filter(ends).map((q) => q.side))].map((s) => [s, listed(list.filter((q) => ends(q) && q.side === s).map((q) => q.b))]);
          if (end < most) names.push(['', soon(end)]);
          const gap = 8,
            wides = names.map(([, text]) => g.measureText(text).width),
            wide = wides.reduce((sum, w) => sum + w + gap, -gap),
            [x, y] = beside(end, by),
            [p, q] = beside(end - (end - from) / n, by),
            // on from where it ends
            left = x + (x - p > 0.5 ? 6 : x - p < -0.5 ? -wide - 6 : -wide / 2),
            low = y + (Math.abs(x - p) > Math.abs(y - q) ? 5 : y > q ? 16 : -6);
          let along = left;
          names.forEach(([s, text], k) => {
            ink(COL[s] || '#fff', 1, a);
            g.fillText(text, along, low);
            along += wides[k] + gap;
          });
          taken.push([left, low - 12, wide, 16]);
        }
      });
    },
  },
  {
    name: 'Arrival',
    draw: ({ place, at, most, list, a, soon }) => {
      const from = see(place(at));
      for (const q of list) {
        const span = spanAt(q, at);
        if (!span) continue;
        const [x, y] = see(placeOf(q.b, at)),
          far = Math.hypot(x - from[0], y - from[1]) || 1,
          [ux, uy] = [(x - from[0]) / far, (y - from[1]) / far];
        ink(COL[q.side], 1.2, a, at ? [6, 4] : []);
        line([from[0] + ux * 11, from[1] + uy * 11], [x - ux * 10, y - uy * 10]);
        if (at) {
          ink(COL[q.side], 1.2, a, [3, 3]);
          circle(x, y, 9);
        }
        ink(COL[q.side], 1, a);
        if (at || span[1] < most) outward(span[1] < most ? `${q.b.name} until ${soon(span[1])}` : q.b.name, [x, y + (at ? 0 : 22)]);
      }
    },
  },
  {
    name: 'Range',
    draw: ({ place, at, list, a, planets }) => {
      const mid = place(at),
        R = REACH * SYS.size.k;
      ink('#fff', 1, 0.75 * a, [2, 4]);
      trace(Array.from({ length: 97 }, (_, i) => see([mid[0] + Math.cos((i / 96) * TAU) * R, mid[1] + Math.sin((i / 96) * TAU) * R, mid[2]])));
      if (!at) return;
      // the planets as they will be then: the ones that can help are whole, and the others are broken
      for (const b of planets) {
        const q = list.find((q) => q.b === b && spanAt(q, at)),
          [x, y] = see(placeOf(b, at));
        ink(q ? COL[q.side] : '#fff', 1.2, q ? a : 0.35 * a, q ? [] : [2, 4]);
        circle(x, y, 7);
        g.setLineDash([]);
        if (q) outward(b.name, [x, y]);
      }
    },
  },
  {
    name: 'Timeline',
    draw: ({ at, most, list, a, soon, name }) => {
      const wide = 190,
        left = eye.wide - wide - 26,
        x = (t) => left + (t / most) * wide;
      let y = 24;
      ink('#fff', 1, a);
      g.fillText(`Crews to ${name}`, left, y);
      y += 10;
      for (const { b, side, spans } of list) {
        ink(COL[side], 1, a);
        g.textAlign = 'right';
        g.fillText(b.name, left - 8, y + 11);
        g.textAlign = 'left';
        ink(COL[side], 1, 0.3 * a);
        line([left, y + 6], [left + wide, y + 6]);
        ink(COL[side], 1.2, a);
        for (const [from, end] of spans) trace([[x(from), y + 1], [x(end), y + 1], [x(end), y + 11], [x(from), y + 11]], true);
        y += 18;
      }
      if (!list.length) {
        g.fillText('nobody', left, y + 11);
        y += 18;
      }
      ink('#fff', 1, 0.7 * a);
      for (let i = 0; i <= 6; i++) line([x((most * i) / 6), y], [x((most * i) / 6), y + (i % 3 ? 3 : 6)]);
      ink('#fff', 1, a);
      g.fillText('now', left, y + 21);
      g.textAlign = 'right';
      g.fillText(soon(most), left + wide, y + 21);
      g.textAlign = 'left';
      if (!at || at > most) return;
      ink(COL.order, 1.4, a);
      line([x(at), 32], [x(at), y + 6]);
      g.textAlign = 'center';
      g.fillText(soon(at), x(at), y + 21);
      g.textAlign = 'left';
    },
  },
];
