// A skim's spray: the water thrown up under the ship as it skims the surface on its way in (./plan.js's
// skim, a crash with nowhere dry in reach). Drawn by lib/three/landing.js's puffs (`puffsWith`), as
// its 'dust' kind in the water's colour (./look.js's `spray`). Pure: the same moment, the same puffs.
//
//   sprayAt(arrival, t, { water, scale, cap, until }) → [{ at: [x, y, z], size, opacity, turn, kind: 'dust' }]
//     arrival: plan.js's, a skim (anything else: none); t: its seconds now; water: { level };
//     scale: the hull's over the Falcon's; cap: the most puffs (sprayCap's); until: no puff born
//     after it (the arrival's moment at the hand-over: those born before play out their life)
//   sprayCap(count) → the most a skim throws at once: SPRAY.max, never more than the tier's puffs
//   SPRAY: { low (m over the water a puff is thrown from, at most), full (m over it, at or under
//     which it throws its most), rate (bursts a second), life (s), max, near ([from, to] m: thinned
//     this near the eye, as classicWith's `near`), drag (s: thrown on with the hull's speed, which
//     dies away over this, so the spray is seen round the ship from its chase, not only far behind) }

// (the chase rides 15 to 25 m behind a skim: a crash's 4 to 26 m thinning would hide all of it)
export const SPRAY = { low: 16, full: 8, rate: 20, life: 1.5, max: 60, near: [2, 8], drag: 0.6 };

export const sprayCap = (count) => Math.max(0, Math.min(SPRAY.max, count));

// (a burst's own numbers from its index: the same burst, the same jitter)
const jitter = (k, j) => {
  const x = Math.sin(k * 12.9898 + j * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

export function sprayAt(arrival, t, { water = null, scale = 1, cap = SPRAY.max, until = Infinity } = {}) {
  if (!arrival || arrival.kind !== 'skim' || !water || !Number.isFinite(water.level) || !(cap > 0)) return [];
  const out = [];
  const step = 1 / SPRAY.rate;
  const last = Math.floor(Math.min(t, until, arrival.T) * SPRAY.rate);
  const first = Math.max(0, Math.ceil((t - SPRAY.life) * SPRAY.rate));
  // youngest first, so the cap drops the oldest, the thinnest
  for (let k = last; k >= first && out.length < cap; k--) {
    const born = k * step;
    const age = t - born;
    if (age < 0 || age > SPRAY.life) continue;
    const at = arrival.at(born);
    if (at.beat !== 'skim') continue;
    const s = at.ship;
    const over = s.y - water.level;
    if (!(over <= SPRAY.low)) continue;
    // (the lower it skims, the more it throws: its most at `full`, none at `low`)
    const strength = Math.min(1, Math.max(0, (SPRAY.low - over) / (SPRAY.low - SPRAY.full)));
    if (strength <= 0) continue;
    const u = age / SPRAY.life;
    const fade = (1 - u) ** 1.5 * strength;
    const fwd = [-Math.sin(s.yaw), -Math.cos(s.yaw)];
    const side = [-fwd[1], fwd[0]];
    const rise = water.level + (2 + 18 * age - 5 * age * age) * scale;
    // (thrown on along its way with the hull's speed, which the air takes off it)
    const carry = (s.speed ?? 0) * SPRAY.drag * (1 - Math.exp(-age / SPRAY.drag));
    // a plume off the bow and one off each side, thrown out as they rise
    // (from the bow and its sides, where a hull at speed meets the water, streaming back as it slows:
    // what is under and behind the ship is below a chase's view)
    for (const [j, back, out2] of [
      [0, -4, 0],
      [1, -1, -1],
      [2, -1, 1],
    ]) {
      if (out.length >= cap) break;
      const wob = (jitter(k, j) - 0.5) * 3 * scale;
      const reach = out2 * (4 + 8 * age) * scale;
      out.push({
        at: [s.x + fwd[0] * (carry - back * scale) + side[0] * (reach + wob), rise, s.z + fwd[1] * (carry - back * scale) + side[1] * (reach + wob)],
        size: (6 + 14 * u) * scale * (j ? 0.8 : 1),
        opacity: 0.75 * fade,
        turn: jitter(k, j + 3) * Math.PI * 2,
        kind: 'dust',
      });
    }
  }
  return out;
}
