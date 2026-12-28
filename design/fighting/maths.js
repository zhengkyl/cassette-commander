// ---------- points in space, for both wars
const TAU = Math.PI * 2,
  add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  sub = (a, b) => add(a, b, -1),
  mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len = (a) => Math.hypot(...a),
  unit = (a) => (len(a) > 1e-6 ? mul(a, 1 / len(a)) : [0, 0, 0]),
  pick = (l) => l[Math.floor(Math.random() * l.length)],
  other = (side) => (side === 'us' ? 'them' : 'us'),
  mix = (p, q, part) => add(mul(p, 1 - part), q, part);
