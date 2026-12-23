// ---------- a commander on camera: a head drawn in lines on a turning ball, so the features shift as it turns
import { clamp, TAU } from '../maths.ts';
import { C } from '../settings.ts';

export interface Look {
  jaw: number; // how square
  brow: number; // how low and heavy
  eyes: number; // how open
  nose: number;
  hair: 'crop' | 'cap' | 'bun';
  beard?: boolean;
}
export const LOOKS: Look[] = [
  { jaw: 1.12, brow: 1.1, eyes: 0.9, nose: 1.1, hair: 'cap' },
  { jaw: 0.9, brow: 0.5, eyes: 1.15, nose: 0.85, hair: 'bun' },
  { jaw: 1.06, brow: 0.9, eyes: 0.95, nose: 1.15, hair: 'crop', beard: true },
];

export interface Pose {
  yaw: number;
  tip: number;
  blink: number; // 1 is shut
  talk: number; // 1 is wide open
}

type P = [x: number, y: number];
// half the head's width, from the chin at -1 to the crown at 1
const WIDTHS: P[] = [
  [-1, 0.13],
  [-0.92, 0.28],
  [-0.75, 0.42],
  [-0.5, 0.54],
  [-0.2, 0.61],
  [0.15, 0.65],
  [0.5, 0.63],
  [0.75, 0.52],
  [0.92, 0.33],
  [1, 0],
];
const half = (l: Look, y: number) => {
  const i = clamp(
      WIDTHS.findIndex(([h]) => h >= y),
      1,
      WIDTHS.length - 1,
    ),
    [[a, p], [b, q]] = [WIDTHS[i - 1], WIDTHS[i]];
  return (p + (q - p) * clamp((y - a) / (b - a), 0, 1)) * (y < 0 ? 1 + (l.jaw - 1) * Math.min(1, -y * 2) : 1);
};
const span = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

export const drawFace = (g: CanvasRenderingContext2D, W: number, H: number, l: Look, p: Pose) => {
  const k = H * 0.31,
    mid = H * 0.49;
  // a point on the head, or standing out from it, as it is on screen
  const on = (x: number, y: number, out = 0): P => {
    const w = Math.max(half(l, y), 0.01),
      a = Math.asin(clamp(x / w, -1, 1)) + p.yaw,
      r = 1 + out / w;
    return [W / 2 + w * r * Math.sin(a) * k, mid - (y * Math.cos(p.tip) - w * r * Math.cos(a) * Math.sin(p.tip)) * k];
  };
  // a point beside the head, which does not turn
  const by = (x: number, y: number): P => [W / 2 + x * k, mid - y * k];
  const curve = (pts: P[], shut = false) => {
    g.beginPath();
    g.moveTo(...pts[0]);
    for (let i = 1; i < pts.length - 1; i++) {
      const [x, y] = pts[i],
        [u, v] = pts[i + 1];
      g.quadraticCurveTo(x, y, (x + u) / 2, (y + v) / 2);
    }
    g.lineTo(...pts[pts.length - 1]);
    if (shut) g.closePath();
  };
  const ink = (w = 1.6, alpha = 1) => {
    g.lineWidth = w;
    g.globalAlpha = alpha;
    g.stroke();
  };
  const hide = () => {
    g.globalAlpha = 1;
    g.fill();
  };
  const hatch = (draw: () => void, inside: () => void) => {
    g.save();
    inside();
    g.clip();
    draw();
    g.restore();
  };
  g.globalAlpha = 1;
  g.fillStyle = C.bg;
  g.strokeStyle = C.us;
  g.lineJoin = g.lineCap = 'round';
  g.fillRect(0, 0, W, H);

  // shoulders, collar and neck
  const coat = [
    by(-1.6, -2.2),
    by(-1.42, -1.62),
    by(-0.95, -1.4),
    by(-0.44, -1.22),
    by(0, -1.3),
    by(0.44, -1.22),
    by(0.95, -1.4),
    by(1.42, -1.62),
    by(1.6, -2.2),
  ];
  hatch(
    () => {
      for (const y of span(-1.2, -2.1, 14)) {
        g.beginPath();
        g.moveTo(...by(0.12, y));
        g.lineTo(...by(1.7, y - 0.12));
        ink(1, 0.45);
      }
    },
    () => curve(coat, true),
  );
  curve(coat);
  ink();
  curve([by(-0.36, -0.7), by(-0.36, -1), by(-0.46, -1.24), by(0, -1.62), by(0.46, -1.24), by(0.36, -1), by(0.36, -0.7)], true);
  hide();
  ink();
  for (const x of [-1, 1]) {
    g.beginPath();
    g.moveTo(...by(x * 0.4, -1.08));
    g.lineTo(...by(x * 0.56, -1.3));
    g.lineTo(...by(x * 0.14, -1.72));
    g.lineTo(...by(0, -1.56));
    ink();
  }
  g.beginPath();
  g.moveTo(...by(0, -1.56));
  g.lineTo(...by(0, -2.2));
  ink();

  // ears, then the head over them
  const ys = span(-1, 1, 28),
    side = (x: number, grow = 0): P[] => ys.map((y) => by(x * (half(l, y) + grow), y * Math.cos(p.tip)));
  for (const x of [-1, 1]) {
    const e = x * 0.63 - Math.sin(p.yaw) * 0.12;
    curve([by(e, 0.26), by(e + x * 0.16, 0.3), by(e + x * 0.17, 0.05), by(e + x * 0.08, -0.2), by(e, -0.18)]);
    hide();
    ink(1.4);
  }
  const head = () => curve([...side(-1), ...side(1).reverse()], true);
  if (l.hair === 'bun') {
    g.beginPath();
    g.arc(...by(-Math.sin(p.yaw) * 0.5, 1.12), k * 0.27, 0, TAU);
    hide();
    ink();
    for (const r of [0.09, 0.18]) {
      g.beginPath();
      g.arc(...by(-Math.sin(p.yaw) * 0.5, 1.12), k * r, 0, TAU);
      ink(1, 0.6);
    }
  }
  head();
  hide();
  // the shaded cheek
  hatch(() => {
    for (const y of span(-0.98, 0.5, 21)) {
      const w = half(l, y);
      curve(span(0.62 + 0.12 * Math.sin(y * 5), 1, 6).map((x) => on(x * w, y)));
      ink(1, 0.5);
    }
  }, head);
  head();
  ink(1.8);

  // eyes and brows
  for (const x of [-1, 1]) {
    const open = 0.075 * l.eyes * (1 - p.blink),
      lid = (up: number) => span(-1, 1, 8).map((q) => on(x * 0.265 + q * 0.13, 0.1 + up * (1 - q * q) + q * x * 0.012));
    curve([...lid(open), ...lid(-open * 0.7).reverse()], true);
    if (open > 0.02)
      hatch(
        () => {
          g.beginPath();
          g.arc(...on(x * 0.265 - p.yaw * 0.12, 0.105), k * 0.055, 0, TAU);
          g.fillStyle = C.us;
          g.fill();
          g.fillStyle = C.bg;
        },
        () => curve([...lid(open), ...lid(-open * 0.7).reverse()], true),
      );
    curve(lid(open));
    ink(1.9);
    curve(lid(-open * 0.7));
    ink(1, 0.7);
    const b = 0.3 - l.brow * 0.04;
    curve([on(x * 0.1, b - l.brow * 0.035, 0.04), on(x * 0.2, b + 0.03, 0.04), on(x * 0.33, b + 0.06, 0.03), on(x * 0.45, b - 0.02, 0.02)]);
    ink(1.6 + l.brow * 1.6);
  }
  // nose, mouth and the folds beside them
  const n = l.nose;
  curve([on(0.07, 0.2, 0.02), on(0.05, 0.02, 0.1 * n), on(0.06, -0.12, 0.2 * n), on(0.03, -0.22, 0.2 * n), on(-0.04, -0.23, 0.17 * n)]);
  ink(1.5);
  for (const x of [-1, 1]) {
    curve([on(x * 0.1, -0.13, 0.07), on(x * 0.15, -0.19, 0.05), on(x * 0.1, -0.24, 0.05), on(x * 0.05, -0.23, 0.08)]);
    ink(1.3);
    curve([on(x * 0.2, -0.22, 0.02), on(x * 0.27, -0.34, 0.02), on(x * 0.29, -0.46)]);
    ink(1, 0.5);
  }
  const m = p.talk * 0.1,
    lip = (up: number, dip = 0) =>
      span(-1, 1, 10).map((q) => on(q * (0.2 - p.talk * 0.03), -0.5 + up * (1 - q * q) + dip * Math.exp(-q * q * 40), 0.04));
  if (l.beard) {
    // short strokes along the jaw, leaving room for the mouth
    hatch(() => {
      for (const y of span(-0.3, -1.02, 9))
        for (const x of span(-0.56, 0.56, 16)) {
          if (y > -0.72 && Math.abs(x) < 0.3 && !(y > -0.4 && Math.abs(x) < 0.24)) continue;
          if (y > -0.36 && Math.abs(x) < 0.44) continue;
          if (Math.abs(x) > half(l, y)) continue;
          g.beginPath();
          g.moveTo(...on(x, y));
          g.lineTo(...on(x * 0.96, y - 0.09));
          ink(1.2, 0.9);
        }
    }, head);
  }
  if (m > 0.02) {
    curve([...lip(m * 0.4), ...lip(-m).reverse()], true);
    ink(1.6);
  } else {
    curve(lip(0.012, -0.015));
    ink(1.9);
  }
  curve(span(-1, 1, 6).map((q) => on(q * 0.1, -0.6 - m - 0.02 * (1 - q * q), 0.03)));
  ink(1, 0.7);

  // hair or a cap, over the top of the head
  const line = (h: number, dip: number) => span(-1, 1, 14).map((q) => on(q * half(l, h) * 0.999, h + dip * (1 - q * q)));
  if (l.hair === 'cap') {
    const rim = line(0.44, -0.06),
      band = line(0.62, -0.04),
      [a, b] = [rim[0], rim[rim.length - 1]],
      top = [by(-0.86, 0.94), by(-0.6, 1.2), by(0, 1.34), by(0.6, 1.2), by(0.86, 0.94)];
    curve([a, ...top, b, ...[...rim].reverse()], true);
    hide();
    curve([band[0], ...top, band[band.length - 1]]);
    ink(1.8);
    curve(band);
    ink(1.4);
    hatch(
      () => {
        for (const x of span(-0.7, 0.7, 40)) {
          g.beginPath();
          g.moveTo(...on(x, 0.62));
          g.lineTo(...on(x, 0.3));
          ink(1, 0.6);
        }
      },
      () => curve([...band, ...[...rim].reverse()], true),
    );
    const peak = span(-1, 1, 12).map((q) => on(q * 0.55, 0.42 - 0.17 * (1 - q * q), 0.16 * (1 - q * q)));
    curve([...rim, ...peak.reverse()], true);
    hide();
    ink(1.8);
    g.beginPath();
    g.moveTo(...on(0, 0.98, 0.05));
    for (const [x, y] of [
      [0.09, 0.84],
      [0, 0.7],
      [-0.09, 0.84],
      [0, 0.98],
    ])
      g.lineTo(...on(x, y, 0.05));
    ink(1.5);
  } else {
    const bun = l.hair === 'bun',
      edge = bun
        ? [on(-0.64, 0.08), on(-0.6, 0.36), on(-0.4, 0.6), on(-0.08, 0.74), on(0.3, 0.64), on(0.57, 0.38), on(0.64, 0.08)]
        : [on(-0.65, 0.12), on(-0.55, 0.3), on(-0.5, 0.56), on(-0.2, 0.62), on(0.2, 0.66), on(0.5, 0.56), on(0.56, 0.3), on(0.65, 0.12)],
      over = span(0.1, 1, 12)
        .map((y) => by(half(l, y) + 0.05, y * 1.05))
        .concat(
          span(1, 0.1, 12)
            .slice(1)
            .map((y) => by(-half(l, y) - 0.05, y * 1.05)),
        ),
      shape = () => curve([...edge, ...over], true);
    shape();
    hide();
    hatch(() => {
      for (const x of span(-1, 1, 30)) {
        if (bun) curve([on(x * 0.64, 0.05), on(x * 0.55, 0.6), on(x * 0.2, 0.95), by(-Math.sin(p.yaw) * 0.3, 1.1)]);
        else curve([on(x * 0.65, 0.1), on(x * 0.62, 0.55), on(x * 0.5 + 0.06, 0.8), by(x * 0.42 + 0.12, 1.12)]);
        ink(1.1, 0.75);
      }
    }, shape);
    shape();
    ink(1.6);
  }

  // a headset: a cup over one ear and a microphone
  const c = by(-0.68 - Math.sin(p.yaw) * 0.1, 0.03);
  g.beginPath();
  g.ellipse(...c, k * 0.11, k * 0.19, 0, 0, TAU);
  hide();
  ink(1.8);
  curve([[c[0], c[1] + k * 0.19], by(-0.66, -0.42), on(-0.42, -0.6, 0.12), on(-0.24, -0.6, 0.14)]);
  ink(1.8);
  g.globalAlpha = 1;
};
