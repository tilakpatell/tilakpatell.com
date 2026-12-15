// The sea's waves as a spectrum: three cascades, each a tile of its own size that wraps exactly,
// each the sum of 64 travelling waves. A wave's wavenumber is a whole number of cycles across its
// tile, so the tile repeats with no seam and no wave ever jumps; its wavelength is drawn evenly in
// log frequency, its bearing by the golden angle, so every scale has waves in every sector. What the
// weather changes is each wave's share of the energy, never its phase: a wind that backs turns the
// sea without a jump. From Astra's ocean (astra-universe, src/ocean.js: `lattice`, `shapeModes`),
// with a third, longer cascade for the swell that reaches the horizon.
//
//   CASCADES: the swell (a 960 m tile), the sea (240 m) and the chop (24 m)
//   lattice(cascade, state) → Float32Array(64 × 4): [cycles x, cycles y, ω (rad/s), draw] a wave
//   shapeModes(base, out, cascade, state) → out: the same waves, the last of each its amplitude
//   oceanModes(cascade, state) → the two together
//   metresOf(cascade, state) → the metres one unit of a cascade's summed height stands for
//   heightAt(sea, x, y, t) → the surface's height in metres at a point (the drawing's own sum)
//   varianceTable(sea, wind) → Float32Array(64): the slope variance of all waves past each cut-off wavenumber
//   swellPhase(state, x, y, t) → [phase, phase, kx, ky]: two long trains that never repeat

export const MODES = 64;
const TAU = 2 * Math.PI;
const GOLDEN = 2.39996323;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// longest: the longest wave's metres (the sea's by the basin's fetch); span: the shortest's share of
// it; skew: how much a crest sharpens and a trough flattens; key: its stream's own salt
export const CASCADES = Object.freeze([
  Object.freeze({ name: 'swell', period: 960, longest: 590, span: 0.24, skew: 0.12, key: 5417803 }),
  Object.freeze({ name: 'sea', period: 240, longest: 149, span: 0.027, skew: 0.32, key: 919171 }),
  Object.freeze({ name: 'chop', period: 24, longest: 8.2, span: 0.051, skew: 1.84, key: 3840581 }),
]);

// (each wave's phase at the start: the shader's `float(i) * 64.81377`, the same number)
export const PHASE_STEP = 64.81377;

export function lattice(cascade, state) {
  const { period, longest, span } = cascade;
  const values = new Float32Array(MODES * 4);
  let key = cascade.key ^ Math.imul(Math.floor(512 * state.seed), 0x9e3779b1);
  const random = () => {
    key = (Math.imul(key, 1664525) + 1013904223) >>> 0;
    return key / 4294967296;
  };
  const reach = cascade.name === 'chop' ? 1 : state.fetch;
  for (let i = 0; i < MODES; i++) {
    const t = (i + random()) / MODES;
    const length = longest * reach * Math.pow(span, t);
    const angle = state.heading + GOLDEN * i + (random() - 0.5) * 0.24;
    let x = Math.round((Math.cos(angle) * period) / length);
    let y = Math.round((Math.sin(angle) * period) / length);
    // (a wave is never the tile's flat mean)
    if (x === 0 && y === 0) x = 1;
    const k = (TAU * Math.hypot(x, y)) / period;
    values.set([x, y, Math.sqrt(state.g * k), 0.73 + 0.54 * random()], 4 * i);
  }
  return values;
}

// (the summed height's root mean square, in its own units, that each cascade is normalised to)
export const RMS = Object.freeze({ swell: 0.25, sea: 0.371, chop: 0.047 });

export function shapeModes(base, out, cascade, state) {
  const { period, name } = cascade;
  const small = name === 'chop';
  // (the chop's tile is read turned by a 3-4-5 rotation, so its wind is turned back)
  const dir = state.windHeading + (small ? Math.atan2(0.6, 0.8) : 0);
  const east = Math.cos(dir), north = Math.sin(dir);
  const sx = Math.cos(state.heading), sy = Math.sin(state.heading);
  const peak = small ? 1.28 + 2.95 * state.roughness : clamp(state.waveLength, 10, 134);
  const incoming = small ? 0 : clamp(1 - state.windShare, 0.06, 1);
  let energy = 0;
  for (let i = 0; i < base.length; i += 4) {
    const x = base[i], y = base[i + 1], mag = Math.hypot(x, y), length = period / mag;
    const swell = 0.5 + 0.5 * (sx * x + sy * y) / mag;
    let e;
    if (name === 'swell') {
      // (far storms' waves alone: one narrow fan about the basin's heading, long and regular)
      e = (0.002 + swell ** 16) * Math.exp(-1.9 * Math.log(length / (260 * state.fetch)) ** 2);
    } else {
      const wind = 0.5 + 0.5 * (east * x + north * y) / mag;
      const windSea = (0.009 + wind ** (small ? 4 : 7)) * Math.exp(-0.96 * Math.log(length / peak) ** 2);
      // (a second swell reaches a basin obliquely with a shorter period, so a light breeze still
      // leaves uneven shoulders under the ripples)
      const across = 0.5 + 0.5 * ((0.8 * sx - 0.6 * sy) * x + (0.6 * sx + 0.8 * sy) * y) / mag;
      const longSea = (0.006 + swell ** 12) * Math.exp(-1.35 * Math.log(length / 61) ** 2)
        + 0.32 * (0.003 + across ** 7) * Math.exp(-2.4 * Math.log(length / 19) ** 2);
      e = windSea * (1 - incoming) + incoming * longSea;
    }
    const h = base[i + 3] * Math.sqrt(e);
    out[i + 3] = h;
    energy += h * h;
  }
  // (a calm sea's leftover swell wears little chop; the chop answers a squall far sooner)
  const gain = small ? clamp((0.37 + 1.18 * state.roughness) / state.strength, 0.19, 2.65) : 1;
  const normalization = RMS[name] * gain * Math.sqrt(2 / energy);
  for (let i = 3; i < out.length; i += 4) out[i] *= normalization;
  return out;
}

export function oceanModes(cascade, state) {
  const base = lattice(cascade, state);
  return shapeModes(base, base.slice(), cascade, state);
}

// A lake's waves are the wind's alone and far smaller: the same tiles at a lake's own scale.
export function metresOf(cascade, state) {
  if (cascade.name === 'swell') return state.fresh ? 0 : state.swell;
  if (cascade.name === 'sea') return state.strength * (state.fresh ? 0.075 : 1.42);
  return state.strength * (state.fresh ? 0.44 : 1);
}

// sea: [{ cascade, modes, metres }]. The chop's tile is read turned (crossWind), as the shader reads it.
export function heightAt(sea, x, y, t) {
  let total = 0;
  for (const { cascade, modes, metres } of sea) {
    if (!metres) continue;
    const small = cascade.name === 'chop';
    const u = (small ? 0.8 * x - 0.6 * y : x) / cascade.period;
    const v = (small ? 0.6 * x + 0.8 * y : y) / cascade.period;
    let h = 0;
    for (let i = 0; i < modes.length; i += 4)
      h += Math.sin(TAU * (u * modes[i] + v * modes[i + 1]) - t * modes[i + 2] + (i / 4) * PHASE_STEP) * modes[i + 3];
    total += metres * (h + cascade.skew * h * h);
  }
  return total;
}

// The slope variance of every wave shorter than a cut-off, as a table over the cut-off's wavenumber
// (VARIANCE_K, log-spaced): what a pixel too wide to see those waves must give back as roughness, so
// the sea is as rough at the horizon as under the eye (Bruneton, Neyret and Holzschuch 2010, whose
// table is by footprint; this one is by wavenumber, since the wind here changes). Waves the tiles
// do not carry, the ripples under the chop's shortest, are added so the whole meets Cox and Munk's
// measured slope variance for the wind, 0.003 + 0.00512 U, where the tiles fall short of it.
export const VARIANCE_K = Object.freeze({ n: 64, from: TAU / 4000, to: TAU / 0.02 });
export const coxMunk = (wind) => 0.003 + 0.00512 * Math.max(0, wind);
export function varianceTable(sea, wind, out = new Float32Array(VARIANCE_K.n)) {
  const { n, from, to } = VARIANCE_K;
  const waves = [];
  let carried = 0, shortest = 0;
  for (const { cascade, modes, metres } of sea) {
    if (!metres || !modes) continue;
    for (let i = 0; i < modes.length; i += 4) {
      const k = (TAU / cascade.period) * Math.hypot(modes[i], modes[i + 1]);
      const v = 0.5 * (metres * modes[i + 3] * k) ** 2;
      waves.push([k, v]);
      carried += v;
      shortest = Math.max(shortest, k);
    }
  }
  // (the ripples' share, spread evenly in log wavenumber from the shortest wave carried to the table's end)
  const ripples = Math.max(0, coxMunk(wind) - carried);
  const span = Math.log(to / Math.max(shortest, from));
  for (let j = 0; j < n; j++) {
    const kc = from * (to / from) ** (j / (n - 1));
    let v = 0;
    for (const [k, share] of waves) if (k > kc) v += share;
    out[j] = v + (span > 0 ? ripples * Math.min(1, Math.max(0, Math.log(to / Math.max(kc, shortest)) / span)) : 0);
  }
  return out;
}

// Past the tiles, two long crests carry the light to the horizon. Their phase is taken in doubles
// here and wrapped, so the shader adds only a small offset; the second runs at its own speed.
export function swellPhase(state, x, y, time, target = [0, 0, 0, 0]) {
  const { heading, g, fetch } = state;
  const k = TAU / (169 * fetch);
  const kx = k * Math.cos(heading), ky = k * Math.sin(heading);
  const rx = 1.62 * (0.96 * kx - 0.28 * ky), ry = 1.62 * (0.28 * kx + 0.96 * ky);
  target[0] = (kx * x + ky * y - Math.sqrt(g * k) * time) % TAU;
  target[1] = (rx * x + ry * y - Math.sqrt(g * 1.62 * k) * time) % TAU;
  target[2] = kx;
  target[3] = ky;
  return target;
}
