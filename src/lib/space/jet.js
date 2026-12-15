// The wind aloft on a generated world: the jet stream by the thermal wind,
// and the climb from the surface wind to it. Astra's climate gives the wind
// at the ground (climate.js's climateAt, on the world at its real size: its
// Earth reads 5 to 11 m/s by latitude); what it does not give is the wind
// over it, so the flight's air had none of its own above the ground.
//
// The thermal wind: the wind's change with height is the temperature's fall
// toward the poles, over the Coriolis parameter, U = (g / (f T)) · (ΔT / L) ·
// Δz, with f = 2 Ω sin 45°, the fall ΔT across the baroclinic zone L (a
// third of the way from the equator to the pole, where the real fall
// gathers), and Δz the tropopause's height. A world that turns slowly would
// have a jet past any real one: it is held to the speed a thermal contrast
// can drive at all, √(g Δz ΔT / T). On Earth's numbers it is 47 m/s at
// 11.8 km, inside the 30 to 60 m/s of the real jets.
//
// Pure; proved in proofs/Proofs/AstraWind.lean (the jet is never negative
// and never past its bound; the wind climbs from the surface's to the jet's
// and stays between them).
//
//   AIR → { R, zone, top, polar, temp, gravity, molar, redistribution, ground }
//   jetSpeed({ g, T, dT, radius, omega, top }) → { jet (m/s), top (m) }
//   windAt(surface, jet, top, height) → m/s at `height` metres over the ground

export const AIR = Object.freeze({
  R: 8.314, // J / (mol K)
  zone: Math.PI / 6, // the baroclinic zone, in radians of latitude
  top: 1.4, // the tropopause over the scale height
  polar: 0.28, // the poles' shortfall, a share of the mean temperature, where no heat is carried
  temp: 288, // K: a body with no temperature of its own (the Solar System's), Earth's
  gravity: 9.81,
  molar: 29, // g / mol
  redistribution: 0.5,
  ground: 10, // m: where the surface wind is read
});

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

export function jetSpeed({ g, T, dT, radius, omega, top }) {
  if (!(g > 0 && T > 0 && dT > 0 && radius > 0 && top > 0)) return { jet: 0, top: Math.max(0, top || 0) };
  const f = 2 * omega * Math.SQRT1_2;
  const bound = Math.sqrt((g * top * dT) / T);
  const thermal = f > 0 ? (g / (f * T)) * (dT / (AIR.zone * radius)) * top : Infinity;
  return { jet: Math.min(thermal, bound), top };
}

export function windAt(surface, jet, top, height) {
  if (!(top > AIR.ground)) return surface;
  return surface + (jet - surface) * smooth((height - AIR.ground) / (top - AIR.ground));
}
