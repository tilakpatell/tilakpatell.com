// 21-Stop EV100 Log-Luminance Histogram Auto-Exposure (pure TSL + CPU solver).
// Spans 100,000 lux Tatooine binary desert suns (EV100 ~15.3) -> shaded alley
// (2,000 lux, EV100 ~9.6) -> subterranean Rancor Pit (15 lux, EV100 ~2.6) ->
// deep-space starfield (~0.001 lux, EV100 ~-6.0) with trimmed outlier rejection
// and bounded asymmetric eye adaptation. Lives in src/astra/post/ (+0 GLSL sites).

export const HISTOGRAM_BINS = 64;
export const DEFAULT_MIN_LOG_LUM = -10.0;
export const DEFAULT_MAX_LOG_LUM = 12.0;

export const EV100_PRESETS = Object.freeze({
  universal: Object.freeze({
    minEv: -6.0,
    maxEv: 15.5,
    lowPercent: 0.40,
    highPercent: 0.95,
    speedDown: 1.8,
    speedUp: 0.6,
    keyValue: 0.18,
    lockFloor: false,
  }),
  tatooine: Object.freeze({
    minEv: 1.5,
    maxEv: 15.5,
    lowPercent: 0.40,
    highPercent: 0.95,
    speedDown: 1.8,
    speedUp: 0.6,
    keyValue: 0.18,
    lockFloor: false,
  }),
  interior: Object.freeze({
    minEv: 0.5,
    maxEv: 13.0,
    lowPercent: 0.35,
    highPercent: 0.95,
    speedDown: 1.8,
    speedUp: 0.75,
    keyValue: 0.18,
    lockFloor: false,
  }),
  // Deep space honors the owner's "never opens up in space shade" rule:
  // floor locks at reference EV so turning into shadow never pumps noise.
  deepSpace: Object.freeze({
    minEv: -6.0,
    maxEv: 15.0,
    lowPercent: 0.40,
    highPercent: 0.95,
    speedDown: 2.0,
    speedUp: 0.0,
    keyValue: 0.18,
    lockFloor: true,
  }),
});

const clampNum = (v, a, b) => Math.max(a, Math.min(b, v));

/**
 * Physical incident illuminance (lux) to EV100 (ISO 100, C = 250 / K = 12.5):
 * EV100 = log2(lux / 2.5). 100,000 lux -> 15.29, 15 lux -> 2.58, 0.001 lux -> -11.29.
 */
export function luxToEv100(lux) {
  return Math.log2(Math.max(1e-7, lux) / 2.5);
}

/**
 * Average scene luminance L_avg (cd/m^2) to EV100 (Lagarde / Frostbite 2014):
 * EV100 = log2(L_avg * 100 / 12.5) = log2(L_avg * 8).
 */
export function luminanceToEv100(avgLuminance) {
  return Math.log2(Math.max(1e-7, avgLuminance) * 8.0);
}

/**
 * Converts EV100 into a scene-linear exposure multiplier (Frostbite standard):
 * L_max = 1.2 * 2^EV100, exposure = 1 / L_max (scales 18% grey cleanly to 0.18).
 */
export function ev100ToExposure(ev100, { keyScale = 1.0 } = {}) {
  return keyScale / (1.2 * 2 ** ev100);
}

/** Maps linear pixel luminance into a 64-bin log2 histogram bucket index [0..numBins-1]. */
export function luminanceToBin(luma, {
  minLogLum = DEFAULT_MIN_LOG_LUM,
  maxLogLum = DEFAULT_MAX_LOG_LUM,
  numBins = HISTOGRAM_BINS,
} = {}) {
  if (!(luma > 1e-6)) return 0;
  const range = Math.max(1e-4, maxLogLum - minLogLum);
  const norm = clampNum((Math.log2(luma) - minLogLum) / range, 0, 1);
  return Math.min(numBins - 1, Math.max(1, Math.floor(norm * (numBins - 2) + 1)));
}

/**
 * Computes the outlier-trimmed log-average luminance and EV100 from a 64-bin
 * histogram. Trims the bottom `lowPercent` (40%) dark void pixels and top
 * `1 - highPercent` (5%) blazing sun/bolt outliers so neither deep space black
 * nor a binary sun disc jerks camera exposure.
 */
export function solveHistogramEv100(bins, {
  lowPercent = 0.40,
  highPercent = 0.95,
  minLogLum = DEFAULT_MIN_LOG_LUM,
  maxLogLum = DEFAULT_MAX_LOG_LUM,
  minEv = -6.0,
  maxEv = 15.5,
} = {}) {
  const n = bins.length;
  if (!n) return { avgLuminance: 0.18, ev100: clampNum(luminanceToEv100(0.18), minEv, maxEv), trimmedSamples: 0 };

  let total = 0;
  for (let i = 0; i < n; i++) total += Math.max(0, bins[i]);
  if (!(total > 0)) return { avgLuminance: 0.18, ev100: clampNum(luminanceToEv100(0.18), minEv, maxEv), trimmedSamples: 0 };

  const lowCut = total * clampNum(lowPercent, 0, 0.9);
  const highCut = total * clampNum(highPercent, lowPercent + 0.05, 1.0);
  const range = Math.max(1e-4, maxLogLum - minLogLum);

  let seen = 0;
  let weightedLogSum = 0;
  let kept = 0;
  for (let i = 0; i < n; i++) {
    const c = Math.max(0, bins[i]);
    if (c === 0) continue;
    const prev = seen;
    seen += c;
    const lo = Math.max(prev, lowCut);
    const hi = Math.min(seen, highCut);
    const take = Math.max(0, hi - lo);
    if (take > 0) {
      // Bin 0 represents below-floor black (minLogLum); bins 1..n-1 span [minLogLum, maxLogLum]
      const t = i === 0 ? 0 : (i - 0.5) / Math.max(1, n - 1);
      const binLogLum = minLogLum + t * range;
      weightedLogSum += take * binLogLum;
      kept += take;
    }
  }

  const meanLogLum = kept > 0 ? weightedLogSum / kept : minLogLum;
  const avgLuminance = 2 ** meanLogLum;
  const rawEv = luminanceToEv100(avgLuminance);
  return {
    avgLuminance,
    ev100: clampNum(rawEv, minEv, maxEv),
    trimmedSamples: kept,
  };
}

/**
 * Bounded asymmetric eye-adaptation integrator in EV100 stops.
 * - Stepping into bright sunlight (`targetEv > currentEv`): fast stop-down (`speedDown = 1.8 stops/s`).
 * - Stepping into dark pit/cave (`targetEv < currentEv`): slower dark-adaptation (`speedUp = 0.6 stops/s`).
 * - `lockFloor: true` prevents EV from dropping below `floorEv` (space shade never opens up).
 * - `reduced: true` snaps immediately with no motion ramp.
 */
export function adaptEv100({
  currentEv = 10.0,
  targetEv = 10.0,
  dt = 1 / 60,
  speedDown = 1.8,
  speedUp = 0.6,
  minEv = -6.0,
  maxEv = 15.5,
  lockFloor = false,
  floorEv = currentEv,
  reduced = false,
} = {}) {
  const effectiveMin = lockFloor ? Math.max(minEv, floorEv) : minEv;
  const goal = clampNum(targetEv, effectiveMin, maxEv);
  if (reduced || !Number.isFinite(currentEv)) return goal;
  const delta = goal - currentEv;
  const rate = delta > 0 ? Math.max(0, speedDown) : Math.max(0, speedUp);
  const maxStep = rate * Math.max(0, dt);
  return clampNum(currentEv + clampNum(delta, -maxStep, maxStep), effectiveMin, maxEv);
}

/**
 * Creates a pure-TSL 21-stop EV100 Auto-Exposure controller and scene-linear
 * exposure multiplication node (zero GLSL sites). Supports both WebGPU compute
 * histogram readback / CPU luminance buffer updates and deterministic preset locks.
 */
export function createAutoExposureNode(tsl, inputNode, {
  preset = 'universal',
  initialEv = 10.0,
  keyScale = 1.0,
  ...overrides
} = {}) {
  const cfg = { ...(EV100_PRESETS[preset] ?? EV100_PRESETS.universal), ...overrides };
  let currentEv = clampNum(initialEv, cfg.minEv, cfg.maxEv);
  const exposureUniform = tsl.uniform(ev100ToExposure(currentEv, { keyScale }));
  const evUniform = tsl.uniform(currentEv);

  const outputNode = tsl.Fn(() => {
    const src = tsl.vec4(inputNode);
    return tsl.vec4(src.rgb.mul(exposureUniform), src.a);
  })();

  function updateFromBins(bins, { dt = 1 / 60, reduced = false } = {}) {
    const solved = solveHistogramEv100(bins, cfg);
    currentEv = adaptEv100({
      currentEv,
      targetEv: solved.ev100,
      dt,
      speedDown: cfg.speedDown,
      speedUp: cfg.speedUp,
      minEv: cfg.minEv,
      maxEv: cfg.maxEv,
      lockFloor: cfg.lockFloor,
      floorEv: initialEv,
      reduced,
    });
    const mult = ev100ToExposure(currentEv, { keyScale });
    evUniform.value = currentEv;
    exposureUniform.value = mult;
    return { ev100: currentEv, targetEv: solved.ev100, exposure: mult, avgLuminance: solved.avgLuminance };
  }

  function updateFromLux(lux, { dt = 1 / 60, reduced = false } = {}) {
    const targetEv = luxToEv100(lux);
    currentEv = adaptEv100({
      currentEv,
      targetEv,
      dt,
      speedDown: cfg.speedDown,
      speedUp: cfg.speedUp,
      minEv: cfg.minEv,
      maxEv: cfg.maxEv,
      lockFloor: cfg.lockFloor,
      floorEv: initialEv,
      reduced,
    });
    const mult = ev100ToExposure(currentEv, { keyScale });
    evUniform.value = currentEv;
    exposureUniform.value = mult;
    return { ev100: currentEv, targetEv, exposure: mult };
  }

  return {
    node: outputNode,
    exposureUniform,
    evUniform,
    config: cfg,
    get currentEv() {
      return currentEv;
    },
    setEv(ev) {
      currentEv = clampNum(ev, cfg.minEv, cfg.maxEv);
      evUniform.value = currentEv;
      exposureUniform.value = ev100ToExposure(currentEv, { keyScale });
    },
    updateFromBins,
    updateFromLux,
  };
}
