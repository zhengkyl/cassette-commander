// ---------- the stars of the galaxy: a cloud that is always there, and finer ones that fade in around you as you come closer, so
// that there is always more of it. There are tens of thousands, so the graphics card draws them, on a canvas of their own behind
// the map. They are handed over once, and after that only the camera changes
import { ramp } from '../maths.ts';
import { $ } from '../page.ts';
import { C, LAY } from '../settings.ts';
import { cam, eye, R, U, V } from './camera.ts';
import { cx, cy, F, H, W } from './stage.ts';
import { KPC, SPECKS, thickness } from '../war/milkyway.ts';

const sheet = $<HTMLCanvasElement>('dust'),
  gl = sheet.getContext('webgl', { antialias: false, depth: false });

// nearer stars are bigger and brighter. Each gets bigger at a point of its own, or there would be an edge across the galaxy
const POINTS = `
  attribute vec3 at;
  uniform vec3 eye, right, up, ahead;
  uniform vec4 lens; // pixels per unit one unit away, across and down, then where the middle is
  uniform float far, light;
  varying float shine;
  void main() {
    vec3 o = at - eye;
    float w = dot(o, ahead) + far, close = far / w;
    shine = w < far * 0.04 ? 0.0 : clamp(light * (0.25 + close * 0.6), 0.0, 1.0);
    gl_Position = w < far * 0.04 ? vec4(2.0, 2.0, 0.0, 1.0) : vec4(lens.zw + lens.xy * vec2(dot(o, right), dot(o, up)) / w, 0.0, 1.0);
    float own = fract(sin(dot(at.xy, vec2(12.9898, 78.233))) * 43758.5453);
    gl_PointSize = close > 1.2 + own * 2.0 ? 2.0 : 1.0;
  }`,
  FILL = `
  precision mediump float;
  uniform vec3 color;
  varying float shine;
  void main() { gl_FragColor = vec4(color * shine, shine); }`;

interface Cloud {
  buffer: WebGLBuffer;
  count: number;
}
const fill = (points: Float32Array, buffer = gl!.createBuffer()!): Cloud => {
  gl!.bindBuffer(gl!.ARRAY_BUFFER, buffer);
  gl!.bufferData(gl!.ARRAY_BUFFER, points, gl!.STATIC_DRAW);
  return { buffer, count: points.length / 3 };
};

const setUp = (gl: WebGLRenderingContext) => {
  const program = gl.createProgram()!;
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, POINTS],
    [gl.FRAGMENT_SHADER, FILL],
  ] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.bindAttribLocation(program, 0, 'at');
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.enableVertexAttribArray(0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  return { all: fill(SPECKS), set: (name: string) => gl.getUniformLocation(program, name) };
};
const made = gl && setUp(gl);

// the same number, 0 to 1, for the same place every time
const chance = (x: number, y: number, n: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(n, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// ---------- the finer stars, on squares of space that are a quarter as wide at each level. Those around you are kept, and made
// again once you have gone some way
const EACH = 13, // a square holds up to this many
  REACH = 34, // squares to each side
  STEP = 8;
interface Patch extends Cloud {
  key: string;
}
const patches: (Patch | undefined)[] = [];
const patch = (level: number): Patch => {
  const size = 4 ** level,
    [x0, y0] = [Math.round(eye[0] / size / STEP) * STEP, Math.round(eye[1] / size / STEP) * STEP],
    key = [level, x0, y0].join(),
    slot = ((level % 2) + 2) % 2, // only two levels show at a time
    old = patches[slot];
  if (old?.key === key) return old;
  const deep = Math.min(size * 3, 0.13 * KPC),
    points: number[] = [];
  for (let i = x0 - REACH; i <= x0 + REACH; i++)
    for (let j = y0 - REACH; j <= y0 + REACH; j++) {
      const many = (thickness((i + 0.5) * size, (j + 0.5) * size) + 0.04) * EACH;
      for (let m = 0; m < many; m++) {
        const n = m * 3 + level;
        points.push((i + chance(i, j, n)) * size, (j + chance(i, j, n + 1)) * size, (chance(i, j, n + 2) - 0.5) * 2 * deep);
      }
    }
  return (patches[slot] = { ...fill(new Float32Array(points), old?.buffer), key });
};

let blank = false;
export const drawDust = (a: number) => {
  if (!gl || !made) return;
  const show = a > 0.02 && LAY.sky;
  if (!show && blank) return;
  blank = !show;
  // a star is one pixel of the page across, so this needs no more pixels than that on a sharp screen
  if (sheet.width !== W || sheet.height !== H) {
    sheet.width = W;
    sheet.height = H;
    gl.viewport(0, 0, W, H);
  }
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  if (!show) return;
  const { all, set } = made,
    n = parseInt(C.sky.slice(1), 16);
  gl.uniform3f(set('color'), (n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  gl.uniform3fv(set('eye'), eye);
  gl.uniform3fv(set('right'), R);
  gl.uniform3fv(set('up'), U);
  gl.uniform3fv(set('ahead'), V);
  gl.uniform4f(set('lens'), (2 * F) / W, (2 * F) / H, (2 * cx) / W - 1, 1 - (2 * cy) / H);
  gl.uniform1f(set('far'), cam.d);
  const put = ({ buffer, count }: Cloud, light: number) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.uniform1f(set('light'), light * a);
    gl.drawArrays(gl.POINTS, 0, count);
  };
  put(all, 1);
  const level = Math.log(cam.d / 3.2) / Math.log(4);
  for (const l of [Math.floor(level), Math.floor(level) + 1]) {
    const light = ramp(l + 1, l + 0.5, level) * ramp(l - 1, l - 0.5, level) * ramp(1800, 900, 4 ** l);
    if (light > 0.03) put(patch(l), light);
  }
};
