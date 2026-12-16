// How a ship's engine sounds this frame, by its layers: pure numbers, the
// same rule for every ship on every map (the owner, 2026-12-14: “the sound
// needs to be improved”; “accuracy is key”; 2026-12-16: the sound of ships
// “accelerating and decelerating … sounds so annoying”). universe/shipEngine.js
// plays them: the ship's own recording (the mid hum: its pitch, its tone and
// its level) with three designed layers of its class (scripts/audio/
// engineDesigns.mjs): the body (the low rumble), the afterburner's burn (the
// high detail, and the boost's roar) and the retros'.
//
// What it hears is what the picture shows: the throttle, the speed as a share
// of the cruise, and lib/flight/speedFeel.js's eased levels, the boost's
// (`rush`) and super speed's (`warp`). So the same ship sounds the same in the
// universe map, its pockets, the galaxy and the Curve.
//
// What it no longer does (measured 2026-12-16, scripts/audio/engine-render.mjs):
// follow a key. A throttle key is 0 or 1, and the levels heard went with it
// in a tenth of a second, so tapping W pumped the engine by 3–4 LU, and the
// recording's pitch swept up to 5 semitones, a varispeed whine. Now every
// level is eased here, frame by frame (easeEngine), before the mix reads it:
// a key spools the engine up over about a second and lets it wind down
// slower, and the recording moves at most ENGINE_MIX.pitch semitones however
// fast the ship goes; the rest of the change is the layers' crossfade.
//
//   ENGINE_MIX: the rule's numbers
//     cruise       the speed a share is of (the map's cruise)
//     ease         seconds each level takes to come about two thirds of the way
//                  (`up` and `down` the throttle's, `speed`, the boost's, the brake's)
//     glide        the audio thread's own smoothing of what is left, seconds
//     idle         the recording's level parked, of its own `gain`
//     lift         how much louder the boost makes it (about a decibel)
//     pitch        the most semitones the recording moves, slowest to flat out
//     body         the rumble's level parked and flat out
//     burn         the burn's level at the full boost, the detail it adds flat out
//                  without one, and how much more pitch super speed gives it
//     retro        the retros' level braking hard
//   engineMix({ speed, cruise, throttle, rush, warp, boost, burning, on }, spec) →
//     { rate, tone, gain, body, burn, burnRate, retro }
//     spec: { rate: [slow, flat out], tone: [Hz, Hz], gain } (shipEngine.js's ENGINES)
//     A caller that gives no `rush` (the cockpits, the galaxy's surface) is
//     heard from `boost`; one that gives no `throttle`, from its speed.
//     `burning`: the afterburner lit (0…1, driveShip's); the burn is its level
//     times the boost's, so the pitch keeps the speed but the roar goes
//   easeEngine(last, input, dt) → the input eased a frame on (null `last`: as asked, at once)

export const ENGINE_MIX = Object.freeze({
  cruise: 3.3, // (ship.js's SHIP.cruise, held here so the sounds needn't load the map: the test holds them equal)
  ease: Object.freeze({ up: 0.4, down: 0.9, speed: 0.5, boostUp: 0.3, boostDown: 0.8, brake: 0.25 }),
  glide: 0.05,
  idle: 0.55,
  lift: 0.12,
  pitch: 3,
  body: Object.freeze({ rest: 0.55, full: 0.8 }),
  burn: Object.freeze({ full: 0.55, detail: 0.12, warpRate: 0.06 }),
  retro: Object.freeze({ full: 0.45 }),
});

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : Number.isFinite(v) ? v : 0);

export function engineMix({ speed = 0, cruise = ENGINE_MIX.cruise, throttle, rush, warp = 0, boost = false, burning, on = true } = {}, spec) {
  const [lo, hi] = spec.rate;
  // (the recording moves a few semitones at most, however wide its ship's range is written)
  const top = Math.min(hi, lo * 2 ** (ENGINE_MIX.pitch / 12));
  if (!on) return { rate: lo, tone: spec.tone[0], gain: 0, body: 0, burn: 0, burnRate: 1, retro: 0 };
  const share = clamp01(Math.abs(speed) / cruise);
  const drive = throttle === undefined ? share : clamp01(throttle);
  const burnK = clamp01(rush === undefined ? (boost ? 1 : 0) : rush);
  const warpK = clamp01(warp);
  // braking: the stick back while still moving forward
  const braking = throttle !== undefined && throttle < 0 ? clamp01(-throttle) * clamp01(share * 2) : 0;
  // the pitch with the speed (a root: most of the rise early), the boost and super speed on top, on a log scale
  const pitch = clamp01(0.7 * Math.sqrt(share) + 0.2 * burnK + 0.1 * warpK);
  const open = clamp01(0.4 * share + 0.35 * drive + 0.25 * burnK);
  // how hard it works: the crossfade's one number, the rumble under it all, the hum coming up through it,
  // the burn's detail on top flat out
  const load = clamp01(0.55 * share + 0.45 * drive);
  return {
    rate: lo * (top / lo) ** pitch,
    tone: spec.tone[0] * (spec.tone[1] / spec.tone[0]) ** open,
    gain: spec.gain * (ENGINE_MIX.idle + (1 - ENGINE_MIX.idle) * load) * (1 + ENGINE_MIX.lift * burnK),
    body: ENGINE_MIX.body.rest + (ENGINE_MIX.body.full - ENGINE_MIX.body.rest) * Math.sqrt(load),
    // (the roar only while the afterburner's lit: let go or brake and it dies away, though the speed's still up)
    burn: ENGINE_MIX.burn.full * burnK * clamp01(burning ?? 1) + ENGINE_MIX.burn.detail * load * load * (1 - burnK),
    burnRate: 1 + ENGINE_MIX.burn.warpRate * warpK,
    retro: ENGINE_MIX.retro.full * braking,
  };
}

// One frame on: each level a step toward what is asked, quicker up than down (a wind-down has its tail). A frame
// that is broken, or long (a tab come back), is taken as a quarter of a second at most.
export function easeEngine(last, input = {}, dt = 0) {
  const { speed = 0, cruise = ENGINE_MIX.cruise, throttle, rush, warp = 0, boost = false, burning, on = true } = input;
  const want = {
    on,
    cruise,
    speed: Number.isFinite(speed) ? speed : 0,
    load: throttle === undefined ? undefined : clamp01(throttle),
    brake: throttle === undefined ? 0 : clamp01(-throttle),
    rush: clamp01(rush === undefined ? (boost ? 1 : 0) : rush),
    warp: clamp01(warp),
    burning: clamp01(burning ?? 1),
  };
  const state = last?.state;
  if (!state || !on) return { ...heard(want), state: want };
  const step = Math.min(0.25, Math.max(0, Number.isFinite(dt) ? dt : 0));
  const E = ENGINE_MIX.ease;
  const toward = (a, b, up, down) => (a === undefined || b === undefined ? b : a + (b - a) * (1 - Math.exp(-step / (b > a ? up : down))));
  const next = {
    on,
    cruise,
    speed: toward(state.speed, want.speed, E.speed, E.speed * 1.6),
    load: toward(state.load, want.load, E.up, E.down),
    brake: toward(state.brake, want.brake, E.brake, E.brake * 2),
    rush: toward(state.rush, want.rush, E.boostUp, E.boostDown),
    warp: toward(state.warp, want.warp, E.boostUp, E.boostDown),
    burning: toward(state.burning, want.burning, E.boostUp, E.boostDown),
  };
  return { ...heard(next), state: next };
}

// (the eased levels as engineMix's input: the throttle forward less the brake)
const heard = (s) => ({ on: s.on, cruise: s.cruise, speed: s.speed, throttle: s.load === undefined ? undefined : s.load - s.brake, rush: s.rush, warp: s.warp, burning: s.burning });
