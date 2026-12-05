// The gateway's plan, in numbers and nothing drawn (./gateway.js and the
// files beside it draw it): the gopuram's tiers, each a storey narrower than
// the one under it; where its figures stand along each tier's ledge; the
// mandapam's pillars; the kolam's dots; and how a flame flickers. Pure, so
// it is tested (./gateplan.test.js).
//
// tiers({ w, d, base, n, h, shrink }) → [{ y, w, d, h }]: the storeys, from
//   the granite base up (y: each one's foot, metres)
// figures(tiers, { every }) → [{ x, y, z, turn, size, kind }]: the figures on
//   each tier's ledge, front and back, and a few on each end
// PILLARS → [{ x, z }]: the mandapam's eight pillars
// kolamDots(n) → [[i, j]]: a diamond of dots, n from its middle to a tip
// flicker(t, seed) → a flame's brightness now, about 1 (0.75 to 1.2)

// the gopuram, from its foot: a granite base, then storeys of brick and
// stucco each a little narrower, a little shallower and a little lower
export function tiers({ w = 24, d = 13, base = 8, n = 7, h = 3.4, shrink = 0.86 } = {}) {
  const out = [{ y: 0, w, d, h: base }];
  let y = base;
  let tw = w * 0.94;
  let td = d * 0.92;
  let th = h;
  for (let i = 0; i < n; i++) {
    out.push({ y, w: tw, d: td, h: th });
    y += th;
    tw *= shrink;
    td *= shrink * 1.02;
    th *= 0.95;
  }
  return out;
}

// along each storey's ledge (not the base's: that's granite, carved in
// relief), a figure every `every` metres front and back, fewer on the ends;
// the middle of the front is the storey's window, left clear
const KINDS = 3;
export function figures(list, { every = 1.15, window = 1.4 } = {}) {
  const out = [];
  list.slice(1).forEach((t, k) => {
    const size = Math.min(1.5, t.h * 0.42);
    const y = t.y + 0.32;
    const along = Math.max(2, Math.floor((t.w - 1) / every));
    for (const side of [1, -1])
      for (let i = 0; i < along; i++) {
        const x = -t.w / 2 + 0.5 + ((i + 0.5) / along) * (t.w - 1);
        if (side === 1 && Math.abs(x) < window) continue;
        out.push({ x, y, z: (side * t.d) / 2 + side * 0.18, turn: side === 1 ? 0 : Math.PI, size, kind: (i + k) % KINDS });
      }
    const ends = Math.max(1, Math.floor((t.d - 1.6) / (every * 1.4)));
    for (const side of [1, -1])
      for (let i = 0; i < ends; i++) {
        const z = -t.d / 2 + 0.8 + ((i + 0.5) / ends) * (t.d - 1.6);
        out.push({ x: (side * t.w) / 2 + side * 0.18, y, z, turn: (side * Math.PI) / 2, size, kind: (i + k + 1) % KINDS });
      }
  });
  return out;
}

// the mandapam: two rows of four, the door between the inner pair
export const PILLARS = [-4.05, -2.55, 2.55, 4.05].flatMap((x) => [1.15, -1.15].map((z) => ({ x, z })));

// a pulli kolam's dots: every (i, j) with |i| + |j| <= n
export function kolamDots(n) {
  const out = [];
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) if (Math.abs(i) + Math.abs(j) <= n) out.push([i, j]);
  return out;
}

// a wick's flame: two quick wobbles and a slow one, never out
export function flicker(t, seed = 0) {
  const v = 1 + Math.sin(t * 13.1 + seed) * 0.08 + Math.sin(t * 28.7 + seed * 2.3) * 0.05 + Math.sin(t * 2.3 + seed * 0.7) * 0.05;
  return Math.max(0.75, Math.min(1.2, v));
}
