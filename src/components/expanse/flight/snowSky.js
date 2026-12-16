// The weather over an authored snow world's own sky (Hoth's: ./dome.js's
// gradient, not a generated planet's ./sky.js, so ./weathering.js's step,
// which drives that sky's clouds, does not reach it). From the forecast's
// cover and visibility (./snowAirRules.js's weatherNow), eased:
//
//   - a clear day is the dome as it was;
//   - overcast greys and darkens the dome's horizon and zenith by the same
//     rule as a generated sky's deck (weathering.js's overcastLow), dims the
//     sun's light under the cloud (to a quarter under a full deck) while the
//     sky's light stays: flat light, shadows faint;
//   - a storm closes the fog to the forecast's visibility, in the greyed
//     horizon's colour, and the sun's disc fades to a pale disc through it.
//
//   createSnowSky(view) → { set({ cover, visibility }, dt), state }   (view: ./scene.js's)

import { overcastLow } from './weathering';

const approach = (from, to, dt, seconds) => from + (to - from) * -Math.expm1(-dt / seconds);
const sat = (x) => Math.min(1, Math.max(0, x));

export function createSnowSky(view) {
  const u = view.sky?.material?.uniforms;
  const fog = view.scene.fog;
  if (!u?.uLow || !u?.uHigh || !fog) return null;
  const clear = {
    low: u.uLow.value.toArray(),
    high: u.uHigh.value.toArray(),
    suns: u.uSunColours?.value.map((c) => c.toArray()) ?? [],
    sun: view.sun.intensity,
    near: fog.near,
    far: fog.far,
    air: view.air ? { low: view.air.low.clone(), high: view.air.high.clone() } : null,
  };
  const state = { cover: 0, sight: clear.far };
  let first = true;
  return {
    state,
    set({ cover, visibility }, dt) {
      if (!(dt > 0)) return;
      // (a pixel's last 2 % of contrast at the forecast's range: three's linear fog ends there)
      const sight = Math.min(clear.far, Math.max(40, Number.isFinite(visibility) ? visibility * 1.1 : clear.far));
      // (the first frame is the forecast's own, as ../../galaxy/surface/airNow.js's: nobody watches a
      // clear sky cloud over as they land; after it, a front comes over in seconds)
      state.cover = first ? sat(cover) : approach(state.cover, sat(cover), dt, 6);
      state.sight = first ? sight : approach(state.sight, sight, dt, 4);
      first = false;
      const c = state.cover;
      const low = overcastLow(clear.low, c);
      u.uLow.value.fromArray(low);
      u.uHigh.value.fromArray(overcastLow(clear.high, c));
      // (the sun under the deck: a quarter of its light at full cover, its disc a pale one)
      const dim = 1 - 0.75 * c * c;
      view.sun.intensity = clear.sun * dim;
      u.uSunColours?.value.forEach((col, i) => col.fromArray(clear.suns[i].map((v) => v * (0.25 + 0.75 * dim))));
      // (the fog: closed to the forecast's sight, in the horizon's greyed colour)
      fog.far = state.sight;
      fog.near = Math.min(clear.near, state.sight * 0.08);
      fog.color.fromArray(low);
      if (clear.air) {
        view.air.low.fromArray(overcastLow(clear.air.low.toArray(), c));
        view.air.high.fromArray(overcastLow(clear.air.high.toArray(), c));
      }
    },
  };
}
