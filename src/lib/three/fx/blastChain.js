// A chain of secondary blasts walking along a hull as a part of it goes (the
// crash and destruction design's §2, capital ships: "a seeded line of points
// on the hull, each a lit blast and a push"), as plain numbers: when each
// blast goes and how big. Seeded, so two pilots who saw the same section go
// see the same chain. No three, no DOM: the caller bursts each with
// lib/three/explosions.js's `burst(at, size, tint)` at its time.
//
//   chainOf(points, { gap, seed, size, from }) → [{ at, t, size }]
//     points: where the blasts go ([x, y, z], the caller's frame); from: where
//       the chain starts ([x, y, z]; the points then go nearest first, else in
//       the order given); gap: seconds between blasts on average (each one
//       GAP.jitter either way of it); size: a blast's size on average (each
//       GAP.spread either way of it); seed: a whole number
//     t is seconds from the first blast (0), rising; at is a copy

export const GAP = Object.freeze({ gap: 0.3, jitter: 0.35, spread: 0.25 });

// a small seeded generator (mulberry32): the same seed, the same chain
function seeded(seed) {
  let a = (Math.floor(Number(seed) || 0) >>> 0) + 0x6d2b79f5;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

export function chainOf(points, { gap = GAP.gap, seed = 0, size = 1, from = null } = {}) {
  const list = (Array.isArray(points) ? points : []).filter((p) => Array.isArray(p) && p.length >= 3 && p.slice(0, 3).every(Number.isFinite)).map((p) => [p[0], p[1], p[2]]);
  if (from && Array.isArray(from)) list.sort((a, b) => dist2(a, from) - dist2(b, from));
  const rand = seeded(seed);
  const step = Math.max(0, Number(gap) || 0);
  const big = Math.max(0, Number(size) || 0);
  let t = 0;
  return list.map((at, i) => {
    if (i > 0) t += step * (1 + GAP.jitter * (2 * rand() - 1));
    return { at, t, size: big * (1 + GAP.spread * (2 * rand() - 1)) };
  });
}
