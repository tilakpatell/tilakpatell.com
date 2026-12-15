// The weather's physics, in SI units and pure: the formulas the forecast
// (./forecast.js) reads, each from a published source, each tested beside
// this file. Nothing here knows a world: it takes temperatures, pressures,
// rates and winds and gives back numbers a meteorologist would recognise.
// The spec and its sources: docs/research/2026-12-15-weather-model.md.
//
//   airDensity(pressureBar, kelvin, molarMass) → kg/m³ (ideal gas)
//   soundSpeed(kelvin, molarMass, gamma) → m/s (thunder's delay)
//   wetBulb(celsius, rh) → °C (Stull 2011)
//   phaseOf(condensate, celsius, rh, warmNose) → fractions { rain, snow, sleet, freezing, hail: 0 }
//   koschmieder(extinction) → visibility in metres (contrast 2 %)
//   rainExtinction(mmPerHour), snowExtinction(mmPerHour), fogExtinction(lwc), dustExtinction(gPerM3) → 1/m
//   dustThreshold(density, gravity) → the 10 m wind that lifts sand (m/s)
//   blowingSnowThreshold(celsius, density, gravity) → the 10 m wind that lifts snow (m/s)
//   flashRate(cloudTopKm, overSea) → flashes a minute from one storm (Price and Rind 1992)
//   gustFactor(turbulence, seconds) → peak gust over mean (Harper, Kepert and Ginger 2010)
//   hailSize(updraft) → hail diameter in metres an updraft holds up (NWS's table)

const { sqrt, atan, pow, max, min, log } = Math;
const sat = (x) => min(1, max(0, x));
const ramp = (a, b, x) => {
  const t = sat((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export const GAS = 8.314462618; // J/(mol K)
export const EARTH = Object.freeze({ density: 1.225, gravity: 9.80665 });

export function airDensity(pressureBar, kelvin, molarMass = 29) {
  if (!(pressureBar > 0) || !(kelvin > 0)) return 0;
  return (pressureBar * 1e5 * molarMass * 1e-3) / (GAS * kelvin);
}

// c = √(γRT/M). Diatomic air γ = 1.4; CO₂ about 1.29; H₂/He about 1.45.
export function soundSpeed(kelvin, molarMass = 29, gamma) {
  const g = gamma ?? (molarMass > 40 ? 1.29 : molarMass < 5 ? 1.45 : 1.4);
  return sqrt((g * GAS * max(1, kelvin)) / (molarMass * 1e-3));
}

// Stull, R. (2011), "Wet-bulb temperature from relative humidity and air
// temperature", J. Appl. Meteor. Climatol. 50, 2267–2269. rh in percent;
// good to ±1 °C for 5–99 % and −20 to 50 °C, and clamped to that range.
export function wetBulb(celsius, rh) {
  const T = min(50, max(-20, celsius));
  const RH = min(99, max(5, rh));
  const w =
    T * atan(0.151977 * sqrt(RH + 8.313659)) +
    atan(T + RH) -
    atan(RH - 1.676331) +
    0.00391838 * pow(RH, 1.5) * atan(0.023101 * RH) -
    4.686035;
  return celsius < -20 ? celsius - (T - w) : w;
}

// What falls, by the wet-bulb at the ground. Snow survives a fall through
// air above freezing until the wet-bulb passes about +1 °C; between −0.5
// and +1 it lands as wet snow and sleet; above it, rain (Ding et al. 2014,
// J. Hydrology 513, 154–163, the wet-bulb's thresholds for phase over
// 30 000 Chinese station reports). A warm layer aloft over air below
// freezing (warmNose 0..1, a warm front's overrunning) melts the snow,
// which refreezes as sleet in a deep cold layer or on contact as freezing
// rain in a shallow one. Hail is a convective cell's, not the ground's:
// the forecast adds it.
//
// The condensate names Astra's (src/astra/worlds.js): water freezes at
// 0 °C, methane at −182.5 °C (90.7 K, Titan's rain), nitrogen at −210 °C.
const FREEZE = { water: 0, methane: -182.5, nitrogen: -210, ammonia: -77.7, sulfuric: 10.3 };

export function freezingOf(condensate = 'Water') {
  const c = String(condensate).toLowerCase();
  if (c.includes('methane')) return FREEZE.methane;
  if (c.includes('nitrogen')) return FREEZE.nitrogen;
  if (c.includes('ammonia')) return FREEZE.ammonia;
  if (c.includes('sulfuric')) return FREEZE.sulfuric;
  return FREEZE.water;
}

export function phaseOf(condensate, celsius, rh = 80, warmNose = 0) {
  const zero = freezingOf(condensate);
  // (the wet-bulb's depression is a water-vapour formula; another vapour is
  // taken at the same relative depression of its own freezing point)
  const tw = zero === 0 ? wetBulb(celsius, rh) : celsius - (100 - min(99, rh)) * 0.08;
  // (another condensate's air sits nearer its freezing point on its own
  // worlds, Titan 3 K above methane's, so its band is taken half as wide)
  const t = (tw - zero) * (zero === 0 ? 1 : 2);
  let snow = ramp(1.2, -0.6, t);
  let sleet = (1 - snow) * ramp(2.2, 0.6, t) * 0.8;
  let rain = 1 - snow - sleet;
  let freezing = 0;
  if (warmNose > 0 && t < 0.5) {
    const melted = sat(warmNose) * ramp(0.5, -1.5, t);
    const deepCold = ramp(-3, -8, t);
    freezing = melted * snow * (1 - deepCold);
    const refrozen = melted * snow * deepCold;
    snow -= freezing + refrozen;
    sleet += refrozen;
  }
  if (freezing > 0) rain = max(0, rain);
  return { rain, snow, sleet, freezing, hail: 0 };
}

// Koschmieder (1924): visibility V = −ln(0.02)/σ = 3.912/σ for the WMO's
// 2 % contrast threshold (WMO-No. 8, the guide to instruments, part I ch. 9).
export function koschmieder(extinction) {
  return extinction > 0 ? 3.912 / extinction : Infinity;
}

// Rain: σ = a·R^b with b ≈ 0.63, the form of Atlas (1953, J. Meteor. 10,
// 486–488); a is set so 7.6 mm/h (the NWS's "heavy" boundary) leaves about
// 4.4 km and a 50 mm/h cloudburst about 1.3 km.
export function rainExtinction(mmPerHour) {
  return mmPerHour > 0 ? 0.25e-3 * pow(mmPerHour, 0.63) : 0;
}
// Snow scatters far more for the same water: σ = 4.7·S^0.8 km⁻¹ (S in mm/h
// of melted water), set so 2.5 mm/h (heavy) leaves the NWS's ¼ mile (400 m)
// and 1 mm/h about 830 m (moderate); Rasmussen et al. (1999, J. Appl.
// Meteor. 38, 1542–1563) measure the same order and its spread.
export function snowExtinction(mmPerHour) {
  return mmPerHour > 0 ? 4.7e-3 * pow(mmPerHour, 0.8) : 0;
}
// Fog: V = 0.024·LWC^(−0.65) km for LWC in g/m³ (Kunkel 1984, J. Clim. Appl.
// Meteor. 23, 34–41): 0.05 g/m³ is about 170 m, 0.01 g/m³ about 480 m.
export function fogExtinction(lwc) {
  return lwc > 0 ? 3.912 / (24 * pow(lwc, -0.65)) : 0;
}
// Dust: C = 56·V^(−1.25) mg/m³ with V in km near the source (Chepil and
// Woodruff 1957, Am. J. Sci. 255, 104–114): 1 km at 56 mg/m³, 200 m (a
// severe dust storm's) at about 420 mg/m³.
export function dustExtinction(gPerM3) {
  if (!(gPerM3 > 0)) return 0;
  const km = pow(56 / (gPerM3 * 1000), 0.8);
  return 3.912 / (km * 1000);
}

// The wind that starts sand moving: Bagnold's threshold friction velocity
// u*t = A·√(g·d·(ρp − ρa)/ρa) with d = 100 µm (the most mobile size),
// ρp = 2650 kg/m³ and A ≈ 0.2 once cohesion is allowed for (Shao and Lu
// 2000, JGR 105, 22437), carried to 10 m by the log law over a 1 mm rough
// bed (U10 = u*/κ·ln(10/z0), κ = 0.4): 6.8 m/s on Earth, about 32 m/s in
// Mars's 0.6 kPa, as landers saw it.
export function dustThreshold(density, gravity = EARTH.gravity) {
  if (!(density > 0)) return Infinity;
  const d = 100e-6,
    rp = 2650;
  const ustar = 0.2 * sqrt((gravity * d * (rp - density)) / density);
  return (ustar / 0.4) * log(10 / 1e-3);
}

// Dry snow lifts at U10 = 9.43 + 0.18T + 0.0033T² m/s (Li and Pomeroy 1997,
// J. Appl. Meteor. 36, 205–213, from Canadian prairie stations), scaled to
// other air by the same √(g/ρ) that sets a grain's threshold.
export function blowingSnowThreshold(celsius, density, gravity = EARTH.gravity) {
  if (!(density > 0)) return Infinity;
  const T = min(0, max(-40, celsius));
  const earth = 9.43 + 0.18 * T + 0.0033 * T * T;
  return earth * sqrt((EARTH.density / density) * (gravity / EARTH.gravity));
}

// Price, C. and Rind, D. (1992), JGR 97, 9919–9933: a storm's flashes a
// minute from its cloud top height H in km: 3.44·10⁻⁵·H^4.9 over land,
// 6.4·10⁻⁴·H^1.73 over the sea. A 12 km continental storm: about 7 a minute.
export function flashRate(cloudTopKm, overSea = false) {
  if (!(cloudTopKm > 0)) return 0;
  return overSea ? 6.4e-4 * pow(cloudTopKm, 1.73) : 3.44e-5 * pow(cloudTopKm, 4.9);
}

// Peak gust over the mean for a gust lasting `seconds` in turbulence of
// intensity I (σu/U): G = 1 + 0.5·I·ln(3600/t) (Harper, Kepert and Ginger
// 2010, WMO/TD-1555, the guideline for converting between averaging periods,
// its form for open terrain). I = 0.1 over sea, 0.2 over land, 0.3+ in
// convection: a 3 s gust over land is about 1.7 times the hourly mean.
export function gustFactor(turbulence, seconds = 3) {
  return 1 + 0.5 * max(0, turbulence) * log(3600 / max(1, seconds));
}

// Hail grows until its fall speed outruns the updraft. A stone's terminal
// velocity goes as √(gDρi/ρa), so the largest one an updraft holds goes as
// v²·ρa/g; the constant is fitted to the NWS's table of hail size against
// updraft (pea, 0.64 cm at 11 m/s; golf ball, 4.4 cm at 25 m/s; softball,
// 10 cm at 44 m/s), with ρa ≈ 0.7 kg/m³ where hail grows, near 5 km.
export function hailSize(updraft, gravity = EARTH.gravity, density = 0.7) {
  if (!(updraft > 0) || !(density > 0)) return 0;
  return 6.2e-5 * updraft * updraft * (EARTH.gravity / gravity) * (density / 0.7);
}
