// A district's streets, in closed form, in its own flat frame in metres: a
// rotated grid of blocks, every few streets a wider collector, and now and then
// an avenue cut across on the diagonal. A pixel can ask where it is without a
// search, which is what lets the march read the same streets.

export const AVENUE = 40;

// Where a point (x, y) of the district is. `street` is the width in metres of
// the street it is on, or 0 inside a block; then (bi, bj) is the block, (u, v)
// the point within it from the block's corner, (w, d) the block's own size, and
// (front, side) the widths of the streets its long and short sides face.
export function streetAt(x, y, pattern) {
  if (pattern.diagonal !== null && pattern.diagonal !== undefined) {
    const off = Math.abs(x * Math.sin(pattern.diagonal) - y * Math.cos(pattern.diagonal));
    if (off < AVENUE / 2) return { street: AVENUE, edge: AVENUE / 2 - off };
  }
  const c = Math.cos(pattern.angle), s = Math.sin(pattern.angle);
  const p = x * c + y * s, q = -x * s + y * c;
  const a = axis(p, pattern.w, pattern), b = axis(q, pattern.d, pattern);
  if (a.street || b.street) return { street: Math.max(a.street, b.street), edge: Math.max(a.edge, b.edge) };
  return { street: 0, bi: a.n, bj: b.n, u: a.at, v: b.at, w: a.size, d: b.size, front: Math.min(b.lo, b.hi), side: Math.min(a.lo, a.hi) };
}

// One axis: street lines every (size + local) metres; line n is a collector
// when n is a multiple of `every`. Returns the street's width when on one, else
// the block's index, the offset into it and its true size.
function axis(p, size, pattern) {
  const pitch = size + pattern.local, n = Math.floor(p / pitch), at = p - n * pitch;
  const wide = (k) => (((k % pattern.every) + pattern.every) % pattern.every === 0 ? pattern.collector : pattern.local);
  const lo = wide(n), hi = wide(n + 1);
  if (at < lo / 2) return { street: lo, edge: lo / 2 - at };
  if (at > pitch - hi / 2) return { street: hi, edge: at - (pitch - hi / 2) };
  return { street: 0, n, at: at - lo / 2, size: pitch - lo / 2 - hi / 2, lo, hi };
}

// A block's rectangle in the grid's own axes, from its indices: where it starts
// and its size each way, and the widths of the streets it faces. The same
// arithmetic as `streetAt`, the other way round.
export function blockRect(pattern, bi, bj) {
  const side = (n, size) => {
    const pitch = size + pattern.local;
    const wide = (k) => (((k % pattern.every) + pattern.every) % pattern.every === 0 ? pattern.collector : pattern.local);
    const lo = wide(n), hi = wide(n + 1);
    return { at: n * pitch + lo / 2, size: pitch - lo / 2 - hi / 2, lo, hi, pitch };
  };
  const a = side(bi, pattern.w), b = side(bj, pattern.d);
  return { p: a.at, q: b.at, w: a.size, d: b.size, front: Math.min(b.lo, b.hi), side: Math.min(a.lo, a.hi), pitchP: a.pitch, pitchQ: b.pitch };
}

// The share of a district's land its grid gives to streets (the diagonal and
// the arterials apart), in closed form: what the far view shows as street.
export function streetShare(pattern) {
  const along = (size) => (pattern.local + (pattern.collector - pattern.local) / pattern.every) / (size + pattern.local);
  const a = along(pattern.w), b = along(pattern.d);
  return a + b - a * b;
}
