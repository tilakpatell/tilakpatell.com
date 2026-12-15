// How a ship's engine sounds this frame, by its layers: pure numbers, the
// same rule for every ship on every map (the owner, 2026-12-14: “the sound
// needs to be improved”; “accuracy is key”). universe/sounds.js's shipEngine
// plays them: the ship's own recording (its pitch, its tone and its level)
// with three designed layers of its class under it (scripts/audio/
// engineDesigns.mjs): the body, the afterburner's burn and the retros'.
//
// What it hears is what the picture shows: the throttle, the speed as a share
// of the cruise, and lib/flight/speedFeel.js's eased levels, the boost's
// (`rush`) and super speed's (`warp`), which read each map's drive alike. So
// the same ship sounds the same in the universe map, its pockets, the galaxy
// and the Curve, and a boost's sound comes and goes on the boost's own curve.
//
//   ENGINE_MIX: the rule's numbers
//     cruise       the speed a share is of (the map's cruise)
//     rise, fall   seconds the audio eases toward a new target, up and down
//                  (slower down: an engine winding down has a tail)
//     idle         the recording's level parked, of its own `gain`
//     body         the body's level parked and flat out
//     burn         the burn's level at the full boost, and how much more pitch
//                  super speed gives it
//     retro        the retros' level braking hard
//   engineMix({ speed, cruise, throttle, rush, warp, boost, burning, on }, spec) →
//     { rate, tone, gain, body, burn, burnRate, retro }
//     spec: { rate: [slow, flat out], tone: [Hz, Hz], gain } (sounds.js's ENGINES)
//     A caller that gives no `rush` (the cockpits, the galaxy's surface) is
//     heard from `boost`; one that gives no `throttle`, from its speed.
//     `burning`: the afterburner lit (0…1, driveShip's); the burn is its level
//     times the boost's, so the pitch keeps the speed but the roar goes

export const ENGINE_MIX = Object.freeze({
  cruise: 3.3, // (ship.js's SHIP.cruise, held here so the sounds needn't load the map: the test holds them equal)
  rise: 0.12,
  fall: 0.6,
  idle: 0.35,
  body: Object.freeze({ rest: 0.35, full: 0.75 }),
  burn: Object.freeze({ full: 0.8, warpRate: 0.18 }),
  retro: Object.freeze({ full: 0.7 }),
});

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : Number.isFinite(v) ? v : 0);

export function engineMix({ speed = 0, cruise = ENGINE_MIX.cruise, throttle, rush, warp = 0, boost = false, burning, on = true } = {}, spec) {
  if (!on) return { rate: spec.rate[0], tone: spec.tone[0], gain: 0, body: 0, burn: 0, burnRate: 1, retro: 0 };
  const share = clamp01(Math.abs(speed) / cruise);
  const drive = throttle === undefined ? share : clamp01(throttle);
  const burnK = clamp01(rush === undefined ? (boost ? 1 : 0) : rush);
  const warpK = clamp01(warp);
  // braking: the stick back while still moving forward
  const braking = throttle !== undefined && throttle < 0 ? clamp01(-throttle) * clamp01(share * 2) : 0;
  // the pitch with the speed (a root: most of the rise early), the boost and super speed on top
  const pitch = clamp01(0.55 * Math.sqrt(share) + 0.3 * burnK + 0.15 * warpK);
  const open = clamp01(0.4 * share + 0.35 * drive + 0.25 * burnK);
  const push = Math.max(share, drive);
  return {
    rate: spec.rate[0] + (spec.rate[1] - spec.rate[0]) * pitch,
    tone: spec.tone[0] * (spec.tone[1] / spec.tone[0]) ** open,
    gain: spec.gain * (ENGINE_MIX.idle + (1 - ENGINE_MIX.idle) * push) * (1 + 0.15 * burnK),
    body: ENGINE_MIX.body.rest + (ENGINE_MIX.body.full - ENGINE_MIX.body.rest) * push,
    burn: ENGINE_MIX.burn.full * burnK * clamp01(burning ?? 1), // (only while the afterburner's lit: let go or brake and it dies away, though the speed's still up)
    burnRate: 1 + ENGINE_MIX.burn.warpRate * warpK,
    retro: ENGINE_MIX.retro.full * braking,
  };
}
