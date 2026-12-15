// An engine as its nozzle shows it: the glow inside the mouth, the light it
// throws on the hull round it, and how far its haze reaches past it. The
// owner, 2026-12-15: “The star destroyer exhaust is just wrong, it's not like
// a massive flame … It should have proper lighting in the exhaust directly
// mapped to the model area, not just a round light”, and “a star destroyer
// does not have a tail either”. Pure, tested; engines.js draws the glow and
// the haze, shipExhaust.js hands each nozzle to spaceLight.js as a light.
//
// The mechanics it keeps:
//   - The light comes from inside the nozzle: its glow is the mouth's own
//     disc, never wider than it (MOUTH), hottest at the throat.
//   - Each nozzle is a light of its own, just inside its mouth, reaching a
//     few of its own radii over the stern plates and the bells' rims round
//     it (mouthLights): not one round light for the ship.
//   - Brightness follows thrust (thrust): a dull glow idling, steady at
//     cruise, brightest boosting.
//   - A plume is a haze at the exit in the nozzle's own radii (hazeRadii):
//     an ion drive's is faint and short in vacuum and longer in air; a
//     capital ship's is no more than its haze, and it leaves no trail
//     behind it (trails).
//
// MOUTH: the glow's half-size as a share of the nozzle's radius
// HAZE[drive]: { vacuum, air } the longest haze past the exit, in nozzle radii, boosting
// CAPITAL: metres from which a hull is a capital ship; CAPITAL_HAZE its haze's share of a fighter's
// isCapital(metres) → whether it is
// thrust(throttle, boost) → 0…1: 0.2 idle, 0.6 at full throttle, 1 boosting
// hazeRadii(drive, air, throttle, boost, metres) → the haze's length past the exit, in nozzle radii
// trails(metres) → whether a hull leaves a wake behind it (no capital ship does)
// LIGHT: { aft, reach, k }: a nozzle's light set this many of its radii
//   past its exit, reaching this many, at k × thrust × r² strength
// mouthLights(list, thrust, aft = [0, 0, −1]) → one light per nozzle: { at, r, reach, strength }
//   in the nozzles' own space, LIGHT.aft of its radius past its exit down `aft` (a nozzle's own `aft` first)

export const MOUTH = 0.95;
export const HAZE = Object.freeze({
  ion: Object.freeze({ vacuum: 1.6, air: 6 }),
  slot: Object.freeze({ vacuum: 1.2, air: 5 }),
  plasma: Object.freeze({ vacuum: 2.5, air: 8 }),
  cruiser: Object.freeze({ vacuum: 3, air: 9 }),
  rocket: Object.freeze({ vacuum: 5, air: 18 }),
});
export const CAPITAL = 400;
export const CAPITAL_HAZE = 0.15; // (a capital ship's haze, a share of a fighter's in its nozzle radii)
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : Number.isFinite(v) ? v : 0);
export const isCapital = (metres) => Number.isFinite(metres) && metres >= CAPITAL;
export const thrust = (throttle, boost) => 0.2 + 0.4 * clamp01(throttle) + 0.4 * clamp01(boost);

export function hazeRadii(drive, air, throttle, boost, metres) {
  const h = HAZE[drive] ?? HAZE.ion;
  const k = Math.sqrt(clamp01(air));
  const most = h.vacuum + (h.air - h.vacuum) * k;
  // (a capital ship has no plume at all, as the films show a Star Destroyer's: the glow in its bells and, at most, a
  // very faint haze a quarter of a bell's radius past the mouth in vacuum; the owner: “a star destroyer does not
  // have a tail”, the flame)
  return most * thrust(throttle, boost) * (isCapital(metres) ? CAPITAL_HAZE : 1);
}

export const trails = (metres) => !isCapital(metres);

export const LIGHT = Object.freeze({ aft: 0.6, reach: 7, k: 6 }); // (a stern plate beside a bell's lip, facing aft: 0.30 idle, 0.89 cruising, 1.49 boosting against the key's 2.35, five times what one 50 m further out takes)
export function mouthLights(list, power, aft = [0, 0, -1]) {
  const p = Math.max(0, Number.isFinite(power) ? power : 0);
  return (list ?? []).map((e) => {
    const r = e.r * (e.heightRatio ?? 1) ** 0.5;
    const [ax, ay, az] = e.aft ?? aft;
    // (just past its exit, down its own axis: the throat's light falling on its lip and the plates round it)
    return { at: [e.at[0] + ax * LIGHT.aft * r, e.at[1] + ay * LIGHT.aft * r, e.at[2] + az * LIGHT.aft * r], r, reach: LIGHT.reach * r, strength: LIGHT.k * p * r * r };
  });
}
