// The air of a world as a physical medium, in kilometres: what scatters and
// what absorbs at each height (the new planet engine's air; the design is
// Hillaire's, "A Scalable and Production Ready Sky and Atmosphere Rendering
// Technique", EGSR 2020, with Bruneton's Earth numbers, "Precomputed
// Atmospheric Scattering: a New Implementation", 2017). Pure and tested
// (./sky.test.js).
//
// Three scatterers, each a coefficient at the ground (per km, at red 680,
// green 550 and blue 440 nm) times a profile in height:
//   - Rayleigh: the gas, exp(−h / 8 km), the measured column for Earth;
//   - Mie: aerosol, exp(−h / 1.2 km), scaled so its whole column is the
//     measured optical depth (0.12 at 550 nm on an Earth-like world, MACv2's
//     global mean, as the old path's measured haze has it: #3101), with an
//     Ångström exponent of 1.3 so blue scatters more than red, and a single
//     scattering albedo of 0.9;
//   - ozone: absorption alone, a tent from 10 to 40 km, peak at 25.
//
//   EARTH: the air of an Earth-like world
//   airOf({ radiusKm, density, aod, rayleighKm, mieKm, g, albedo, height, angstrom, ssa, ozone, phase }) → a world's air:
//     `density` scales the gas (1 = Earth's sea level), `aod` the aerosol's column, `angstrom` its
//     colour, `ssa` the share of it that scatters, `ozone` a scale on the ozone, `phase` 'cs'
//     (Cornette–Shanks) or 'hg' (Henyey–Greenstein) for Mie
//   mediumAt(air, h) → { rayleigh, mie, mieAbsorb, ozone } per km at height h km
//   scatterAt(air, h, k), extinctionAt(air, h, k): their sums, channel k
//   opticalDepth(air, which, h0, h1, k = 1) → τ straight up from h0 to h1
//     (`which`: 'rayleigh', 'mie', 'ozone' or 'all')

const RAYLEIGH = [5.802e-3, 13.558e-3, 33.1e-3];
const OZONE = [0.65e-3, 1.881e-3, 0.085e-3];
const LAMBDA = [680, 550, 440];

export function airOf({ radiusKm = 6360, density = 1, aod = 0.12, rayleighKm = 8, mieKm = 1.2, g = 0.8, albedo = 0.3, height = 100, angstrom = 1.3, ssa = 0.9, ozone = 1, phase = 'cs' } = {}) {
  const mieExt = aod / mieKm; // the column of exp(−h / H) is H, so the ground value is τ / H
  const spectrum = LAMBDA.map((l) => (l / 550) ** -angstrom);
  return Object.freeze({
    bottom: radiusKm,
    top: radiusKm + height,
    rayleighKm,
    mieKm,
    g,
    phase,
    groundAlbedo: albedo,
    rayleigh: RAYLEIGH.map((b) => b * density),
    mie: spectrum.map((s) => ssa * mieExt * s),
    mieAbsorb: spectrum.map((s) => (1 - ssa) * mieExt * s),
    ozone: OZONE.map((b) => b * density * ozone),
  });
}

export const EARTH = airOf();

const ozoneProfile = (h) => Math.max(0, 1 - Math.abs(h - 25) / 15);

export function mediumAt(air, h) {
  const r = Math.exp(-Math.max(0, h) / air.rayleighKm), m = Math.exp(-Math.max(0, h) / air.mieKm), o = ozoneProfile(h);
  return {
    rayleigh: air.rayleigh.map((b) => b * r),
    mie: air.mie.map((b) => b * m),
    mieAbsorb: air.mieAbsorb.map((b) => b * m),
    ozone: air.ozone.map((b) => b * o),
  };
}

export function scatterAt(air, h, k) {
  const m = mediumAt(air, h);
  return m.rayleigh[k] + m.mie[k];
}

export function extinctionAt(air, h, k) {
  const m = mediumAt(air, h);
  return m.rayleigh[k] + m.mie[k] + m.mieAbsorb[k] + m.ozone[k];
}

export function opticalDepth(air, which, h0, h1, k = 1, steps = 4000) {
  const dh = (h1 - h0) / steps;
  let tau = 0;
  for (let i = 0; i < steps; i++) {
    const m = mediumAt(air, h0 + (i + 0.5) * dh);
    tau += (which === 'rayleigh' ? m.rayleigh[k] : which === 'mie' ? m.mie[k] + m.mieAbsorb[k] : which === 'ozone' ? m.ozone[k] : m.rayleigh[k] + m.mie[k] + m.mieAbsorb[k] + m.ozone[k]) * dh;
  }
  return tau;
}
