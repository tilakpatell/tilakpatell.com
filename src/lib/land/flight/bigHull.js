// A hull too big for any bay (src/data/hulls.js's bayOf 'none': the Star Destroyer, 1,600 m) going
// down to a world, the two ways the owner named, 2026-12-15: “the entire massive ship stays in the
// atmosphere and we go on a [fighter] and land or the ship itself lands”. Pure: the ground is asked
// through heightAt(x, z) (the one CPU height the ground's placement reads too). Tested beside.
//
// (a) hover: it comes down to hold with its keel KEEL metres over the highest ground anywhere under
//     its footprint (and a margin round it), and the player launches in its fighter.
// (b) setdown: it settles slowly onto a site flat across its whole footprint, raising dust.
//
//   KEEL → m: the least clearance under the keel while holding
//   footprintOf({ x, z, heading }, { length, beam }, step) → [[x, z]…] points under the hull and
//     a tenth round it
//   holdHeight(heightAt, pose, dims) → the height of the hull's keel to hold at (top ground + KEEL, and BETWEEN for a rise between samples)
//   siteFor(heightAt, around, dims, { reach, flat }) → { x, z, heading, ground } or null: the
//     nearest site within `reach` whose footprint varies by no more than `flat` metres
//   settle(t, from, ground) → { keel, rate, dust 0…1, shake 0…1, done }: the setdown's keel height
//     t seconds after it begins from keel height `from`, slowing as it nears the ground

export const KEEL = 300;
// m: added over the highest ground sampled, for a rise between the samples (25 m apart)
export const BETWEEN = 15;
export const SETDOWN = Object.freeze({ rate: 12, last: 1.2, ease: 400, dust: 250, flat: 12 });

const cosSin = (h) => [Math.cos(h), Math.sin(h)];

export function footprintOf({ x, z, heading = 0 }, { length, beam }, step = 50) {
  const [c, s] = cosSin(heading);
  const L = (length * 1.1) / 2;
  const B = (beam * 1.1) / 2;
  const out = [];
  for (let u = -L; u <= L + 1e-6; u += step)
    for (let v = -B; v <= B + 1e-6; v += step) {
      // (the hull's length along its heading: forward is -z, as the flight's noses point)
      out.push([x + v * c - u * s, z - v * s - u * c]);
    }
  return out;
}

const spread = (heightAt, pts, flat = Infinity) => {
  let lo = Infinity;
  let hi = -Infinity;
  for (const [px, pz] of pts) {
    const h = heightAt(px, pz);
    if (!Number.isFinite(h)) return { lo: NaN, hi: NaN };
    if (h < lo) lo = h;
    if (h > hi) hi = h;
    if (hi - lo > flat) break;
  }
  return { lo, hi };
};

export function holdHeight(heightAt, pose, dims) {
  return spread(heightAt, footprintOf(pose, dims, dims.step ?? 25)).hi + KEEL + BETWEEN;
}

export function siteFor(heightAt, around, dims, { reach = 20000, flat = SETDOWN.flat, ring = 800 } = {}) {
  const heading = around.heading ?? 0;
  // All candidates have the same bearing. Rotate these offsets once, then
  // reject each rough or flooded site at its first failing sample.
  const points = footprintOf({ x: 0, z: 0, heading }, dims, dims.step ?? 100);
  points.unshift([0, 0]);
  for (let r = 0; r <= reach; r += ring) {
    const n = r === 0 ? 1 : Math.max(6, Math.round((2 * Math.PI * r) / ring));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const pose = { x: around.x + Math.cos(a) * r, z: around.z + Math.sin(a) * r, heading };
      const { lo, hi } = spread((x, z) => heightAt(pose.x + x, pose.z + z), points, flat);
      if (hi - lo <= flat) return { ...pose, ground: hi };
    }
  }
  return null;
}

// a slow settle: SETDOWN.rate m/s high up, easing over the last SETDOWN.ease metres to SETDOWN.last
export function settle(t, from, ground) {
  const { rate, last, ease } = SETDOWN;
  const total = from - ground;
  const fast = Math.max(0, total - ease);
  const tFast = fast / rate;
  let above;
  let v;
  if (t < tFast) {
    above = total - rate * t;
    v = rate;
  } else {
    // exponential ease from `ease` m at `rate` to the ground at no less than `last`
    const k = rate / Math.min(ease, total);
    const e = Math.min(ease, total) * Math.exp(-k * (t - tFast));
    above = Math.max(0, e - last * (t - tFast) * 0.05);
    v = Math.max(last, k * e);
    if (above < 0.05) above = 0;
  }
  const dust = above <= 0 ? 0.6 : Math.max(0, 1 - above / SETDOWN.dust);
  const shake = above <= 0 ? 0 : dust * 0.8;
  return { keel: ground + above, rate: above > 0 ? v : 0, dust, shake, done: above <= 0 };
}
