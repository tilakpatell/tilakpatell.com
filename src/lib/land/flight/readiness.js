// When a planet's surface is ready to be handed the visitor: the contract the flight's world keeps
// when it is made behind the universe's dive (universe/landing/descent.js), whatever draws its
// ground (the flight's leaves, or Astra's renderer when it hosts the ground). The owner,
// 2026-12-14: “the point of the animation into the planet is that on the background the world
// loads if there's a loading screen after that there's no point”. So the dive holds in its cloud
// for as long as the surface is still coming, and hands over only on real ground, never on a timer:
//
// 1. prepare(onProgress, { alive }) resolves only when the surface is ready (readyFor), or when
//    alive() turns false (the dive was given up), or after a stall: no progress for READY.stall.
// 2. Ready is all of: ground under the ship's first pose and no hole to the horizon (stats():
//    leaves > 0, under, holes 0; coarse leaves count); every program the first frame draws
//    compiled (one warm draw of the whole scene); the ship's flight form worn; the sky and the
//    weather made at the dive's end.
// 3. Progress is told at least every READY.every while it works (onProgress(0…1, step), STEPS'),
//    and never falls (createProgress holds it).
// 4. stats() → { leaves, under, holes, stale } is synchronous and cheap: it is read every frame.
// 5. The ground's heights come from the one CPU height its placement reads too
//    (./seat.js's seatOn), so nothing lands on or passes through what is drawn elsewhere.
//
// Pure: no three.js, no page. Tested beside.
//
//   READY → { stall, every } ms
//   STEPS → the steps a prepare names, in order
//   readyFor({ ground, shaders, ship, sky }) → { ready, missing: [names] }
//     ground: stats(); shaders, ship, sky: booleans
//   groundShare({ leaves, under, holes }, holesAtFirst) → 0…1: how far the ground has come
//   createProgress({ now, stall, every }) → { tell(value) → whether it is news (rose, or due again),
//     stalled() → no rise for `stall`, value }

export const READY = Object.freeze({ stall: 20000, every: 2000 });
export const STEPS = Object.freeze(['load', 'ground', 'shaders', 'ship', 'sky', 'first draw']);

const groundIn = (g) => Boolean(g && g.leaves > 0 && g.under && g.holes === 0);

export function readyFor({ ground = null, shaders = false, ship = false, sky = false } = {}) {
  const missing = [];
  if (!groundIn(ground)) missing.push('ground');
  if (!shaders) missing.push('shaders');
  if (!ship) missing.push('ship');
  if (!sky) missing.push('sky');
  return { ready: missing.length === 0, missing };
}

export function groundShare(g, holesAtFirst) {
  if (!g || !(g.leaves > 0)) return 0;
  if (groundIn(g)) return 1;
  const first = Math.max(1, holesAtFirst ?? g.holes ?? 1);
  // (a leaf in is half the way; the holes closing the rest, and under the ship a little of it)
  return Math.min(0.99, 0.5 + 0.4 * Math.max(0, 1 - (g.holes ?? first) / first) + (g.under ? 0.09 : 0));
}

export function createProgress({ now = () => performance.now(), stall = READY.stall, every = READY.every } = {}) {
  let value = 0;
  let rose = now();
  let told = -Infinity;
  return {
    get value() {
      return value;
    },
    tell(v) {
      const t = now();
      if (Number.isFinite(v) && v > value) {
        value = Math.min(1, v);
        rose = t;
        told = t;
        return true;
      }
      if (t - told >= every) {
        told = t;
        return true;
      }
      return false;
    },
    stalled: () => now() - rose >= stall,
  };
}
