// ---------- the galaxy
const L = 0.006,
  ROMAN = ['I', 'II', 'III', 'IV', 'V'];
const STARS = [
  ['Kestrel', -8.0, 7.0, -11.6, 'us'],
  ['Halden', -12.1, 8.2, 8.0, 'us'],
  ['Tansy', -6.4, 13.1, -0.7, 'us'],
  ['Marrow', -6.1, -12.7, -0.1],
  ['Ophir', 1.7, 13.5, -8.8],
  ['Quill', -2.5, 0.6, -3.8],
  ['Lumen', 2.7, 3.3, -14.0],
  ['Anser', -4.0, -5.7, 8.8],
  ['Corvane', 2.0, -7.9, -10.1],
  ['Vesper', -1.7, 2.9, 16.6],
  ['Sable', 2.7, 15.4, 5.9],
  ['Ironwood', 2.7, 3.5, 6.1, 'them'],
  ['Cinder', 6.6, -7.2, 3.3, 'them'],
  ['Thole', 11.2, -1.2, -7.7, 'them'],
].map(([name, x, y, z, side], i) => {
  const n = unit([(rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.6, 1]),
    u = unit(cross(n, [0.2, 1, 0.1]));
  return { id: 's' + i, name, at: [x, y, z], r: 0.03 + rnd() * 0.012, n, u, v: cross(n, u), side, star: i };
});
// a random direction, and three directions square to each other built on it
const any = () => {
    const z = rnd() * 2 - 1,
      a = rnd() * TAU,
      q = Math.sqrt(1 - z * z);
    return [Math.cos(a) * q, Math.sin(a) * q, z];
  },
  basis = (n) => {
    const u = unit(cross(n, Math.abs(n[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]));
    return { n, u, v: cross(n, u) };
  };
const PLANETS = STARS.flatMap((s, i) =>
  Array.from({ length: 3 + Math.floor(rnd() * 3) }, (_, k) => {
    const R = (0.2 + k * 0.2 + rnd() * 0.08) * (1 + k * 0.08);
    return {
      id: 'p' + i + '-' + k,
      name: s.name + ' ' + ROMAN[k],
      star: i,
      R,
      a: rnd() * TAU,
      T: 24 * (50 + 420 * R ** 1.5),
      r: 0.004 + rnd() * rnd() * 0.009,
      ring: rnd() > 0.72,
      moon: rnd() > 0.4 ? 0.05 + rnd() * 0.016 : 0,
      ma: rnd() * TAU,
      axis: basis(any()),
      way: basis(any()),
      n: s.n,
      u: s.u,
      v: s.v,
    };
  }),
);
const BODY = Object.fromEntries([...STARS, ...PLANETS].map((b) => [b.id, b]));
const DUST = Array.from({ length: 620 }, (_, i) => mul(any(), i % 5 ? 21 * Math.cbrt(rnd()) * (0.75 + rnd() * 0.5) : 24 + rnd() * 26));
const where = (id, t) => {
  const b = BODY[id];
  if (b.at) return b.at;
  const s = STARS[b.star],
    a = b.a + (TAU * t) / b.T,
    c = Math.cos(a) * b.R,
    d = Math.sin(a) * b.R;
  return [s.at[0] + b.u[0] * c + b.v[0] * d, s.at[1] + b.u[1] * c + b.v[1] * d, s.at[2] + b.u[2] * c + b.v[2] * d];
};
