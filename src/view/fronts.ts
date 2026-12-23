// ---------- MOCK: four ways to show who holds the galaxy, to choose between. The stars keep one color in all of them
import { add, clamp, len, mix, ramp, sub, type Vec, Z } from '../maths.ts';
import { C, MOCK } from '../settings.ts';
import { see } from './camera.ts';
import { ink, line, long } from './draw.ts';
import { g } from './stage.ts';
import { G } from '../war/fleets.ts';
import { contested, type Front, lean, type Post } from '../war/front.ts';
import { LINKS, MIDDLE, RIM, SECTORS } from '../war/milkyway.ts';

// ---------- who holds the ground between sectors, from -1 theirs to 1 yours, sampled on a grid laid over the disc
const SIDE = 110,
  STEP = (RIM * 2.08) / (SIDE - 1),
  at = (i: number, j: number): Vec => [MIDDLE[0] + (i - (SIDE - 1) / 2) * STEP, MIDDLE[1] + (j - (SIDE - 1) / 2) * STEP, 0];

// what each sample goes by: the sectors around it, and how much each of them counts
const NEAR = Array.from({ length: SIDE * SIDE }, (_, n) => {
  const p = at(n % SIDE, Math.floor(n / SIDE));
  if (len(sub(p, MIDDLE)) > RIM * 1.02) return null;
  const list = SECTORS.map((s) => ({ i: s.i, w: 1 / (len(sub(s.at, p)) ** 2 + 5e5) ** 2 }))
      .sort((a, b) => b.w - a.w)
      .slice(0, 8),
    all = list.reduce((a, o) => a + o.w, 0);
  return list.map((o) => ({ i: o.i, w: o.w / all }));
});
type Ground = Float32Array; // NaN outside the disc
const survey = (held: number[]): Ground => Float32Array.from(NEAR, (l) => (l ? l.reduce((a, o) => a + o.w * held[o.i], 0) : NaN));

// the lines where the ground passes a value, as short pieces
const trace = (q: Ground, v: number) => {
  const out: [Vec, Vec][] = [];
  for (let j = 0; j < SIDE - 1; j++)
    for (let i = 0; i < SIDE - 1; i++) {
      const corner = [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j + 1],
        ],
        h = corner.map(([x, y]) => q[y * SIDE + x] - v);
      if (h.some(Number.isNaN)) continue;
      const cuts = corner.flatMap((c, k) => {
        const m = (k + 1) % 4;
        return h[k] > 0 === h[m] > 0 ? [] : [mix(at(c[0], c[1]), at(corner[m][0], corner[m][1]), h[k] / (h[k] - h[m]))];
      });
      for (let k = 0; k + 1 < cuts.length; k += 2) out.push([cuts[k], cuts[k + 1]]);
    }
  return out;
};

// worked out again only when a day has passed
const TEETH = 0.14;
const work = (f: Front) => {
  const now = survey(f.posts.map(lean));
  return { f, day: f.day, now, us: trace(now, TEETH), them: trace(now, -TEETH), past: f.past.slice(1).map((l) => trace(survey(l), 0)) };
};
let made: ReturnType<typeof work> | null = null;
const ground = () => {
  if (made?.f !== G.front || made.day !== G.front.day) made = work(G.front);
  return made;
};

const stroke = (list: [Vec, Vec][]) => {
  g.beginPath();
  for (const o of list) line(o);
  g.stroke();
};

// ---------- 1: the front, as a line for each side with the fighting between them, and dotted where it ran one and two months ago
const front = (a: number) => {
  const { us, them, past } = ground();
  past.forEach((l, i) => {
    ink(C.names, a * [0.55, 0.3][i], 1.2, [2, 5]);
    stroke(l);
  });
  ink(C.us, a, 2.4);
  stroke(us);
  ink(C.them, a, 2.4);
  stroke(them);
};

// ---------- 2: the jump gates light up in the color of whoever holds both ends, like a power grid
const grid = (a: number) => {
  for (const [who, alpha, wide] of [
    ['gates', 0.35, 1],
    ['us', 0.9, 1.3],
    ['them', 0.9, 1.3],
    ['names', 1, 2],
  ] as const) {
    for (const big of [false, true]) {
      ink(C[who], a * alpha, big ? wide * 1.8 : wide);
      g.beginPath();
      for (const l of LINKS)
        if (l.long === big && holderOf(G.front.posts[l.a], G.front.posts[l.b]) === who) long(SECTORS[l.a].at, SECTORS[l.b].at);
      g.stroke();
    }
  }
};
const holderOf = (p: Post, q: Post) =>
  p.ours === 1 && q.ours === 1
    ? 'us'
    : p.theirs === 1 && q.theirs === 1
      ? 'them'
      : (p.ours && q.theirs) || (p.theirs && q.ours)
        ? 'names'
        : 'gates';

// ---------- 3: ground held, as the same faint grid that shows influence inside a sector, laid flat under the stars
const territory = (a: number) => {
  const { now, us, them } = ground();
  for (const [who, sign, edge] of [
    ['us', 1, us],
    ['them', -1, them],
  ] as const) {
    ink(C[who], a * 0.38, 1);
    g.beginPath();
    for (const flip of [false, true])
      for (let k = 1; k < SIDE; k += 2) {
        let run: Vec[] = [];
        for (let m = 0; m < SIDE; m++) {
          const [i, j] = flip ? [m, k] : [k, m];
          if (now[j * SIDE + i] * sign > TEETH) run.push(at(i, j));
          else if (run.length) {
            line(run);
            run = [];
          }
        }
        line(run);
      }
    g.stroke();
    ink(C[who], a, 1.8);
    stroke(edge);
  }
};

// ---------- 4: a post for each sector, yours standing up out of the disc and the enemy's hanging below it. Fleets make it longer
const pillars = (a: number, d: number) => {
  const tower = 1 + ramp(8000, 30000, d) * 1.8; // so that they still show from far out
  for (const who of ['us', 'them'] as const) {
    const up = who === 'us' ? 1 : -1,
      tops: Vec[] = [];
    ink(C[who], a * 0.9, 1.6);
    g.beginPath();
    for (const s of SECTORS) {
      const p = G.front.posts[s.i],
        held = who === 'us' ? p.ours : p.theirs,
        tall = (held * 260 + clamp(p[who], 0, 8) * 330) * tower;
      if (!tall) continue;
      const top = add(s.at, Z, up * tall);
      line([s.at, top]);
      tops.push(top);
    }
    g.stroke();
    g.fillStyle = C[who];
    for (const p of tops) {
      const q = see(p);
      if (q) g.fillRect(q[0] - 2.5, q[1] - 1, 5, 2);
    }
  }
  // rings on the disc where both are
  ink(C.names, a, 1.4);
  for (const s of SECTORS) {
    const q = contested(G.front.posts[s.i]) && see(s.at);
    if (!q) continue;
    g.beginPath();
    g.arc(q[0], q[1], 4, 0, 7);
    g.stroke();
  }
};

const WAYS = [front, grid, territory, pillars];
export const drawFronts = (a: number, d: number) => {
  // close to a sector the big picture gives way
  const out = a * ramp(250, 1500, d);
  if (out > 0.02) WAYS[MOCK.war](out, d);
};
