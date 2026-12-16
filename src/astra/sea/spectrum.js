// The sea's waves as measured: how much energy a wind puts at each frequency and bearing, and how
// fast a wave of each length runs. Pure and engine-free: the new planet engine and Astra's ocean.js
// read the same numbers (the GLSL twin reads the tiles field.js makes from them).
//
//   jonswap(ω, sea) → S(ω), m²·s: a fetch-limited wind sea (Hasselmann et al. 1973, the JONSWAP
//     experiment): α = A (U² / F g)^0.22, ωp = 22 (g² / U F)^⅓, γ = 3.3, σ 0.07 / 0.09. The paper's
//     A = 0.076 with this shape holds 1.6 to 1.7 times the energy its own growth law measured
//     (g² m0 / U⁴ = 1.6e-7 g F / U², i.e. g Hs / U² = 1.6e-3 (g F / U²)^½) at every fetch tried, so
//     A is 0.076 × 0.6: the height a sea reaches is the measured one (spectrum.test.js)
//   jonswapPeak(sea) → ωp, rad/s
//   moments(sea) → { m0, m1, hs, tm01 }: the variance, Hs = 4 √m0 and the mean period 2π m0 / m1
//   spreading(θ, θwind, ω/ωp) → D(θ), 1/rad: cos-2s spreading, s by frequency (Hasselmann et al.
//     1980: 9.77 (ω/ωp)^4.06 below the peak, 9.77 (ω/ωp)^-2.33 above), normalised to one over the circle
//   dispersion(k, depth, { capillary }) → ω: ω² = (g k + σ k³ / ρ) tanh(k d)
//   groupSpeed(k, depth) → dω/dk, m/s
//
// sea: { windMs (10 m wind, m/s), fetchM (m) }. depth in metres, Infinity for the open ocean.

export const G = 9.81;
// surface tension over density, m³/s² (water at 20 °C)
export const SIGMA_RHO = 7.28e-5;
const GAMMA = 3.3;
const ALPHA = 0.076 * 0.6;

export function jonswapPeak({ windMs, fetchM }) {
  return 22 * Math.cbrt((G * G) / (windMs * fetchM));
}

export function jonswap(w, sea) {
  const { windMs, fetchM } = sea;
  if (!(w > 0) || !(windMs > 0) || !(fetchM > 0)) return 0;
  const alpha = ALPHA * Math.pow((windMs * windMs) / (fetchM * G), 0.22);
  const wp = jonswapPeak(sea);
  const sigma = w <= wp ? 0.07 : 0.09;
  const r = Math.exp(-((w - wp) ** 2) / (2 * sigma * sigma * wp * wp));
  return ((alpha * G * G) / w ** 5) * Math.exp(-1.25 * (wp / w) ** 4) * Math.pow(GAMMA, r);
}

// The spectrum's moments over 0.2 to 12 times the peak (Simpson's rule: below and above, a JONSWAP sea holds under 1%).
export function moments(sea) {
  const wp = jonswapPeak(sea), a = 0.2 * wp, b = 12 * wp, n = 4000, h = (b - a) / n;
  let m0 = 0, m1 = 0;
  for (let i = 0; i <= n; i++) {
    const w = a + i * h, c = i === 0 || i === n ? 1 : i % 2 ? 4 : 2, s = jonswap(w, sea);
    m0 += c * s;
    m1 += c * s * w;
  }
  m0 *= h / 3;
  m1 *= h / 3;
  return { m0, m1, hs: 4 * Math.sqrt(m0), tm01: m1 > 0 ? (2 * Math.PI * m0) / m1 : 0 };
}

// ln Γ(x), Lanczos (g = 7, n = 9): good to 1e-14 for x > 0.5
const LANCZOS = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
export function lnGamma(x) {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lnGamma(1 - x);
  x -= 1;
  let a = LANCZOS[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += LANCZOS[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

export function spreadingPower(ratio) {
  return ratio < 1 ? 9.77 * ratio ** 4.06 : 9.77 * ratio ** -2.33;
}

export function spreading(theta, thetaWind, ratio) {
  const s = spreadingPower(ratio);
  const q = Math.exp(lnGamma(s + 1) - lnGamma(s + 0.5)) / (2 * Math.sqrt(Math.PI));
  return q * Math.abs(Math.cos((theta - thetaWind) / 2)) ** (2 * s);
}

export function dispersion(k, depth = Infinity, { capillary = false } = {}) {
  const t = Number.isFinite(depth) ? Math.tanh(k * depth) : 1;
  return Math.sqrt((G * k + (capillary ? SIGMA_RHO * k ** 3 : 0)) * t);
}

export function groupSpeed(k, depth = Infinity, opts) {
  const h = Math.max(1e-9, k * 1e-5);
  return (dispersion(k + h, depth, opts) - dispersion(k - h, depth, opts)) / (2 * h);
}
