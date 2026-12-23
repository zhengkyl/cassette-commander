// ---------- the stars of the galaxy: a cloud that is always there, and finer ones that fade in around you as you come closer, so
// that there is always more of it. There are tens of thousands, so they are written straight into a picture
import { clamp, dot, ramp } from '../maths.ts';
import { C, LAY } from '../settings.ts';
import { cam, eye, R, U, V } from './camera.ts';
import { cv, cx, cy, F, g, H, W } from './stage.ts';
import { KPC, SPECKS, thickness } from '../war/milkyway.ts';

const sheet = document.createElement('canvas'),
  paper = sheet.getContext('2d')!;
let picture = paper.createImageData(1, 1),
  dots = new Uint32Array(picture.data.buffer);

// the same number, 0 to 1, for the same place every time
const chance = (x: number, y: number, n: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(n, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// a square of space holds up to this many of the finer stars
const EACH = 13;

export const drawDust = (a: number) => {
  if (a < 0.02 || !LAY.sky) return;
  const { width, height } = cv,
    k = width / W;
  if (picture.width !== width || picture.height !== height) {
    sheet.width = width;
    sheet.height = height;
    picture = paper.createImageData(width, height);
    dots = new Uint32Array(picture.data.buffer);
  }
  dots.fill(0);
  const n = parseInt(C.sky.slice(1), 16),
    color = ((n & 255) << 16) | (n & 0xff00) | (n >> 16),
    [r0, r1, r2] = R,
    [u0, u1, u2] = U,
    [v0, v1, v2] = V,
    [e0, e1, e2] = eye,
    near = cam.d * 0.04;
  // one star. Nearer ones are bigger and brighter
  const put = (x: number, y: number, z: number, light: number) => {
    const o0 = x - e0,
      o1 = y - e1,
      o2 = z - e2,
      w = o0 * v0 + o1 * v1 + o2 * v2 + cam.d;
    if (w < near) return;
    const f = F / w,
      px = ((cx + (o0 * r0 + o1 * r1 + o2 * r2) * f) * k) | 0,
      py = ((cy - (o0 * u0 + o1 * u1 + o2 * u2) * f) * k) | 0;
    if (px < 0 || py < 0 || px >= width - 1 || py >= height - 1) return;
    const close = cam.d / w,
      c = color | ((255 * clamp(light * (0.25 + close * 0.6), 0, 1)) << 24),
      i = py * width + px;
    dots[i] = c;
    if (k > 1 || close > 1.6) dots[i + 1] = dots[i + width] = dots[i + width + 1] = c;
  };
  for (let i = 0; i < SPECKS.length; i += 3) put(SPECKS[i], SPECKS[i + 1], SPECKS[i + 2], 1);
  // two sizes of square at a time, each a quarter of the last
  const level = Math.log(cam.d / 3.2) / Math.log(4);
  for (const l of [Math.floor(level), Math.floor(level) + 1]) {
    const size = 4 ** l,
      light = ramp(l + 1, l + 0.5, level) * ramp(l - 1, l - 0.5, level) * ramp(1800, 900, size);
    if (light < 0.03) continue;
    const far = Math.ceil((cam.d * 2.4) / size),
      [x0, y0] = [Math.floor(e0 / size), Math.floor(e1 / size)],
      deep = Math.min(size * 3, 0.13 * KPC);
    for (let i = x0 - far; i <= x0 + far; i++)
      for (let j = y0 - far; j <= y0 + far; j++) {
        const x = (i + 0.5) * size,
          y = (j + 0.5) * size;
        if (dot([x - e0, y - e1, -e2], V) < -cam.d) continue;
        const many = (thickness(x, y) + 0.04) * EACH;
        for (let m = 0; m < many; m++)
          put(
            (i + chance(i, j, m * 3 + l)) * size,
            (j + chance(i, j, m * 3 + 1 + l)) * size,
            (chance(i, j, m * 3 + 2 + l) - 0.5) * 2 * deep,
            light,
          );
      }
  }
  paper.putImageData(picture, 0, 0);
  g.globalAlpha = a;
  g.drawImage(sheet, 0, 0, W, H);
};
