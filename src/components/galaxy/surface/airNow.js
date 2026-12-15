// A site's air by the hour. A site whose weather comes from the forecast
// (src/lib/space/forecast.js) says so with `forecast`, a function of the wall
// clock: forecast(ms) → { layers: { [kind]: 0…1 }, deck, haze, gust, dim,
// flashes }, the share of each of its weather's kinds in the air, the
// cloud the weather adds as a share of the sky its own leaves, the fog's density at the forecast's visibility, how hard
// it blows, the sun's share left under the cloud, and the lightning's
// flashes a minute. This reads it now and then and eases what's drawn
// toward it, so a front comes over in seconds, not in a frame. The scene
// applies what step() returns; a site without `forecast` is drawn as it was (`air` is another thing: the biome's song and flocks, flora.js).
// Pure: no renderer.
//
//   createAir(site, { now, every, ease, seed }) → null | { step(dt) → state, strike(dt) → boolean, state }

export const AIR = { every: 20, ease: 6 };

export function createAir(site, { now = () => Date.now(), every = AIR.every, ease = AIR.ease, seed = 4099 } = {}) {
  if (typeof site?.forecast !== 'function') return null;
  const first = site.forecast(now());
  if (!first) return null;
  // (the first frame is the forecast's own: nobody watches a clear sky cloud over as they land)
  const state = { layers: { ...first.layers }, deck: first.deck, haze: first.haze, gust: first.gust, dim: first.dim, flashes: first.flashes };
  let want = first;
  let since = 0;
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  return {
    state,
    step(dt) {
      since += dt;
      if (since >= every) {
        since = 0;
        want = site.forecast(now()) ?? want;
      }
      const k = 1 - Math.exp(-dt / ease);
      for (const kind of Object.keys(want.layers)) state.layers[kind] = (state.layers[kind] ?? 0) + (want.layers[kind] - (state.layers[kind] ?? 0)) * k;
      for (const key of ['deck', 'haze', 'gust', 'dim']) state[key] += (want[key] - state[key]) * k;
      state.flashes = want.flashes;
      return state;
    },
    // whether a flash falls in this frame: a Poisson process at the forecast's rate
    strike(dt) {
      return state.flashes > 0 && rand() < (state.flashes / 60) * dt;
    },
  };
}
