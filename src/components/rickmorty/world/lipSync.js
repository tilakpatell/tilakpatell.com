const BANDS = [85, 400, 1600, 4500];
const DB_TO_POWER = Math.LN10 / 10;
const JAW = /^(?:jaw|facial_(?:lod\d+_)?c_jaw)$/i;
const MORPHS = new Map([
  ['visemepp', 'viseme_PP'], ['visemeff', 'viseme_FF'], ['visemeaa', 'viseme_aa'],
  ['visemee', 'viseme_E'], ['visemeo', 'viseme_O'], ['visemeu', 'viseme_U'],
  ['jawopen', 'open'], ['mouthopen', 'open'], ['mouthclose', 'viseme_PP'],
  ['mouthwide', 'wide'], ['mouthsmile', 'wide'], ['mouthsmileleft', 'wide'], ['mouthsmileright', 'wide'],
  ['mouthround', 'round'], ['mouthpucker', 'round'], ['mouthfunnel', 'round'],
]);

const unit = (x) => Math.max(0, Math.min(1, x));
const nonnegative = (x, fallback) => Number.isFinite(x) && x >= 0 ? x : fallback;
const overlap = (left, right, band) =>
  Math.max(0, Math.min(right, BANDS[band + 1]) - Math.max(left, BANDS[band]));

function bind(root) {
  const morphs = [];
  const bones = new Set();
  const addJaw = (bone) => {
    if (bone.isBone && JAW.test(bone.name)) bones.add(bone);
  };
  root.traverse((node) => {
    addJaw(node);
    if (node.isSkinnedMesh && node.skeleton) node.skeleton.bones.forEach(addJaw);
    if (!node.isMesh || !node.morphTargetDictionary || !node.morphTargetInfluences) return;
    for (const [name, index] of Object.entries(node.morphTargetDictionary)) {
      const key = MORPHS.get(name.toLowerCase().replaceAll('_', ''));
      if (key) morphs.push({ influence: node.morphTargetInfluences, index, key });
    }
  });
  const jaws = Array.from(bones, (bone) => ({
    bone, angle: 0, last: bone.quaternion.clone(),
  }));
  return { morphs, jaws };
}

function applyJaw(binding, angle) {
  const { bone, last } = binding;
  // If another animation set the quaternion this frame, layer onto that pose.
  // Otherwise apply only the delta so the offset never accumulates.
  const priorAngle = bone.quaternion.equals(last) ? binding.angle : 0;
  if (angle !== priorAngle) bone.rotateX(angle - priorAngle);
  last.copy(bone.quaternion);
  binding.angle = angle;
}

/**
 * Envelope and broad-band cues approximate speech shapes. Sample with dt in
 * seconds from the caller's frame tick and consume the reused result in place.
 */
export function createLipSync({ fftSize = 256, attack = 22, release = 14, floor = 0.015, gain = 3.2 } = {}) {
  const fft = Number.isInteger(fftSize) && fftSize >= 32 && fftSize <= 32768 && (fftSize & (fftSize - 1)) === 0
    ? fftSize : 256;
  const time = new Float32Array(fft);
  const spectrum = new Float32Array(fft / 2);
  const lowBin = new Float32Array(spectrum.length);
  const midBin = new Float32Array(spectrum.length);
  const highBin = new Float32Array(spectrum.length);
  const bindings = new WeakMap();
  const weights = {
    open: 0, wide: 0, round: 0, viseme_PP: 1, viseme_FF: 0,
    viseme_aa: 0, viseme_E: 0, viseme_O: 0, viseme_U: 0, jawAngle: 0,
  };
  const attackRate = nonnegative(attack, 22);
  const releaseRate = nonnegative(release, 14);
  const noiseFloor = nonnegative(floor, 0.015);
  const levelGain = nonnegative(gain, 3.2);
  let analyser = null;
  let firstBin = 0;
  let endBin = 0;
  let low = 0;
  let mid = 0;
  let high = 0;

  // Supply a voice-only analyser owned by the caller. Configure its FFT once.
  function attach(source) {
    analyser = source ?? null;
    if (!analyser) return;
    analyser.fftSize = fft;
    const sampleRate = analyser.context?.sampleRate;
    const hz = (Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 48000) / fft;
    firstBin = Math.max(1, Math.floor(BANDS[0] / hz + 0.5));
    endBin = Math.min(spectrum.length, Math.ceil(BANDS[3] / hz + 0.5));
    // Split edge bins by overlap so the narrow low band survives coarse FFTs.
    for (let i = firstBin; i < endBin; i++) {
      const left = (i - 0.5) * hz;
      const right = (i + 0.5) * hz;
      lowBin[i] = overlap(left, right, 0) / hz;
      midBin[i] = overlap(left, right, 1) / hz;
      highBin[i] = overlap(left, right, 2) / hz;
    }
  }

  function rms(externalLevel) {
    if (Number.isFinite(externalLevel)) return unit(externalLevel);
    if (!analyser?.getFloatTimeDomainData) return 0;
    analyser.getFloatTimeDomainData(time);
    let sum = 0;
    for (let i = 0; i < time.length; i++) {
      const value = time[i];
      if (Number.isFinite(value)) sum += value * value;
    }
    return Math.sqrt(sum / time.length);
  }

  function sample(dt, externalLevel) {
    if (!Number.isFinite(dt) || dt <= 0) return weights;
    const level = unit((rms(externalLevel) - noiseFloor) * levelGain);
    const rise = -Math.expm1(-dt * attackRate);
    const fall = -Math.expm1(-dt * releaseRate);
    let lo = 0;
    let mi = 0;
    let hi = 0;
    if (level > 0 && analyser?.getFloatFrequencyData) {
      analyser.getFloatFrequencyData(spectrum);
      for (let i = firstBin; i < endBin; i++) {
        const db = spectrum[i];
        if (!Number.isFinite(db)) continue;
        const power = Math.exp(Math.min(db, 0) * DB_TO_POWER);
        lo += power * lowBin[i];
        mi += power * midBin[i];
        hi += power * highBin[i];
      }
    }
    const total = lo + mi + hi;
    // With an envelope alone, approximate a neutral voiced vowel.
    const nextLow = level * (total ? lo / total : 0.6);
    const nextMid = level * (total ? mi / total : 0.4);
    const nextHigh = total ? level * hi / total : 0;
    low += (nextLow - low) * (nextLow > low ? rise : fall);
    mid += (nextMid - mid) * (nextMid > mid ? rise : fall);
    high += (nextHigh - high) * (nextHigh > high ? rise : fall);
    weights.open += (level - weights.open) * (level > weights.open ? rise : fall);
    weights.wide = unit(mid * 0.55 + high * 0.85);
    weights.round = unit(low * 0.7 + mid * 0.15);
    weights.viseme_PP = 1 - unit(weights.open * 4);
    weights.viseme_FF = high * 0.9;
    weights.viseme_aa = unit(low * 0.8 + mid * 0.25);
    weights.viseme_E = unit(mid * 0.65 + high * 0.55);
    weights.viseme_O = low * 0.6;
    weights.viseme_U = low * 0.35;
    // The BF2 facial jaw opens downward about positive local X.
    weights.jawAngle = weights.open * 0.22 * (1 - weights.viseme_FF * 0.55);
    return weights;
  }

  // Resolve names once per actor. No allocations on steady-state frame ticks.
  function applyToObject(root, values) {
    if (!root?.traverse || !values) return;
    let binding = bindings.get(root);
    if (!binding) {
      binding = bind(root);
      bindings.set(root, binding);
    }
    for (let i = 0; i < binding.morphs.length; i++) {
      const { influence, index, key } = binding.morphs[i];
      influence[index] = unit(nonnegative(values[key], 0));
    }
    const angle = nonnegative(values.jawAngle, 0);
    for (let i = 0; i < binding.jaws.length; i++) applyJaw(binding.jaws[i], angle);
  }

  function reset() {
    low = 0;
    mid = 0;
    high = 0;
    for (const key in weights) weights[key] = key === 'viseme_PP' ? 1 : 0;
  }

  return { attach, sample, applyToObject, reset };
}
