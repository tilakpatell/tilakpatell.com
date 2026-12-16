// A vertical city, as rules: the deck stack under the surface, the bridges that
// cross its canyons, the great shafts cut down through it, and the lanes its
// traffic flies in. All closed forms of the same hashes, so the reference walk
// (walk.js) and the shader (glsl.js) build the very same things.
import { unit } from './hash.js';

// A canyon may be bridged once in every SLOT metres along a street, and under a
// third of the slots are (never more than half: light has to reach down).
export const SLOT = 90;
export const BRIDGE_FILL = 0.3;
export const BRIDGE_THICK = 3;

// The stack under a district: `pitch` metres a level (the profile's `levels`,
// 0 for a city with one ground), `levels` how many the district's canyons go
// down (its law's `sunk`), and their product, the canyon's depth.
export function stackOf(profile, law) {
  const pitch = Number(profile.levels) > 1 ? Number(profile.levels) : 0, levels = pitch && law.built ? law.sunk ?? 2 : 0;
  return { pitch, levels, depth: pitch * levels };
}

// The bridge, if any, in slot `slot` of street line `line` (running along axis
// 1 - `axis` of the district's grid) at `level` below the surface (0 is the
// surface's own deck): its middle along the street and its width, in metres.
export function bridgeAt(seed, axis, line, slot, level) {
  if (unit(seed, 71, axis, line, slot, level) >= BRIDGE_FILL) return null;
  return { centre: (slot + 0.5 + 0.4 * (unit(seed, 72, axis, line, slot, level) - 0.5)) * SLOT, width: 10 + 14 * unit(seed, 73, axis, line, slot, level) };
}

// The bridges of the four street lines a cell (bi, bj) of a district's grid
// touches, as boxes in the grid frame: `[x0, y0, x1, y1, top]`, each
// BRIDGE_THICK deep. `pattern` is the district's, `stack` its `stackOf`.
export function cellBridges(seed, pattern, stack, bi, bj) {
  const out = [], pitchP = pattern.w + pattern.local, pitchQ = pattern.d + pattern.local;
  const wide = (k) => (((k % pattern.every) + pattern.every) % pattern.every === 0 ? pattern.collector : pattern.local);
  for (let side = 0; side < 2; side++) for (let level = 0; level < stack.levels; level++) {
    const top = -level * stack.pitch, lp = bi + side, cp = lp * pitchP, wp = wide(lp) / 2, lq = bj + side, cq = lq * pitchQ, wq = wide(lq) / 2;
    for (let m = Math.floor(bj * pitchQ / SLOT); m <= Math.floor((bj + 1) * pitchQ / SLOT); m++) { const b = bridgeAt(seed, 0, lp, m, level); if (b) out.push([cp - wp, b.centre - b.width / 2, cp + wp, b.centre + b.width / 2, top]); }
    for (let m = Math.floor(bi * pitchP / SLOT); m <= Math.floor((bi + 1) * pitchP / SLOT); m++) { const b = bridgeAt(seed, 1, lq, m, level); if (b) out.push([b.centre - b.width / 2, cq - wq, b.centre + b.width / 2, cq + wq, top]); }
  }
  return out;
}

// One built district in eight has a shaft: a round cut 360 to 1,000 m across
// and one to two and a half kilometres deep, where air, light and freight go
// down. Its middle is in the district's flat frame, within a quarter of the
// district of its centre.
export const SHAFT_SHARE = 0.12;
export function shaftOf(district, profile) {
  if (!profile.shafts || !district.law.built || unit(district.id, 74) >= SHAFT_SHARE) return null;
  const reach = 0.25 * Math.min(district.width, district.depth);
  return { x: (2 * unit(district.id, 75) - 1) * reach, y: (2 * unit(district.id, 76) - 1) * reach, radius: 180 + 320 * unit(district.id, 77), depth: 900 + 1600 * unit(district.id, 78) };
}

// Traffic that flies keeps to lanes: over every collector street, `bands` lanes
// one above another, each with one heading, neighbours opposed.
export const LANES = Object.freeze({ bands: 4, first: 80, step: 110, spacing: 55, speed: 70, length: 2, far: 6000, size: 0.35, spread: 0.0009 });
export const laneHeight = (band) => LANES.first + LANES.step * band;
export const laneHeading = (line, band) => ((((line + band) % 2) + 2) % 2 === 0 ? 1 : -1);
// A lane's light where a ray passes `dmin` metres from it, `t` metres along the
// ray, at `s` metres along the lane: a blob a craft near by, their steady share
// far off (the same light in sum), in a glow a craft's lamp wide that widens with distance and
// thins as it widens. Nothing past five widths.
export const LANE_MEAN = LANES.length * Math.sqrt(2 * Math.PI) / LANES.spacing;
export function laneGlow(seed, axis, line, band, s, t, dmin, time) {
  const r = LANES.size + LANES.spread * t;
  if (dmin > 5 * r) return 0;
  const x = Math.min(1, Math.max(0, t / LANES.far)), w = x * x * (3 - 2 * x);
  const along = (s * laneHeading(line, band) - LANES.speed * time) / LANES.spacing + unit(seed, 81, axis, line, band);
  const off = (along - Math.floor(along) - 0.5) * LANES.spacing, blob = Math.exp(-(off * off) / (2 * LANES.length * LANES.length));
  return (blob + (LANE_MEAN - blob) * w) * Math.exp(-(dmin * dmin) / (2 * r * r)) * (LANES.size / r);
}
