// The parts a designed sound is made from, as plain numbers: a seeded random,
// oscillators, filters that sweep, a comb that flanges, a small room, and the
// ends a sound needs (a fade, a level, a WAV). Pure: no file, no clock, the
// same seed the same samples. scripts/rick-sounds.mjs designs with them.
//
//   RATE → samples a second
//   rng(seed) → () => 0…1
//   buffer(seconds) → Float32Array; mix(into, from, at?, gain?) adds one into another
//   expo(a, b, x) → a to b along x in 0…1, evenly by ratio
//   decay(t, tau) → 1 falling by e every tau seconds; swell(t, rise, fall) → 0 up to 1 and down
//   sine(n, freqAt, ampAt, phase?) → a tone whose pitch and level are functions of seconds
//   noise(n, rand) → white noise
//   biquad(x, kind, freqAt, q) → x through a low, high or band pass whose corner moves
//   comb(x, delayAt, feedback) → x with a moving, fed-back echo of itself (seconds of delay)
//   room(x, rand, { size, wet }) → x in a small room
//   periodic(n, make) → what `make` gives once its filters have run a whole turn (for a loop)
//   level(channels, peak) → the channels scaled to one peak; rms(x), peakOf(x)
//   wav(channels) → a 16-bit WAV file's bytes

export const RATE = 44100;
const TAU = Math.PI * 2;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const buffer = (seconds) => new Float32Array(Math.round(seconds * RATE));

export function mix(into, from, at = 0, gain = 1) {
  const start = Math.round(at * RATE);
  const n = Math.min(from.length, into.length - start);
  for (let i = Math.max(0, -start); i < n; i++) into[start + i] += from[i] * gain;
  return into;
}

export const expo = (a, b, x) => a * (b / a) ** Math.min(1, Math.max(0, x));
export const decay = (t, tau) => (t < 0 ? 0 : Math.exp(-t / tau));
export const swell = (t, rise, fall) => (t < 0 ? 0 : t < rise ? 0.5 - 0.5 * Math.cos((Math.PI * t) / rise) : Math.exp(-(t - rise) / fall));

export function sine(n, freqAt, ampAt, phase = 0) {
  const out = new Float32Array(n);
  let p = phase;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    out[i] = Math.sin(p) * ampAt(t);
    p += (TAU * freqAt(t)) / RATE;
  }
  return out;
}

export function noise(n, rand) {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = rand() * 2 - 1;
  return out;
}

// (the cookbook's biquads, their coefficients made again every 16 samples as the corner moves)
export function biquad(x, kind, freqAt, q = 0.707) {
  const out = new Float32Array(x.length);
  let b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    if (i % 16 === 0) {
      const f = Math.min(RATE * 0.45, Math.max(10, freqAt(i / RATE)));
      const w = (TAU * f) / RATE;
      const cos = Math.cos(w);
      const alpha = Math.sin(w) / (2 * q);
      const a0 = 1 + alpha;
      if (kind === 'low') [b0, b1, b2] = [(1 - cos) / 2 / a0, (1 - cos) / a0, (1 - cos) / 2 / a0];
      else if (kind === 'high') [b0, b1, b2] = [(1 + cos) / 2 / a0, -(1 + cos) / a0, (1 + cos) / 2 / a0];
      else [b0, b1, b2] = [alpha / a0, 0, -alpha / a0];
      a1 = (-2 * cos) / a0;
      a2 = (1 - alpha) / a0;
    }
    const y = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x[i];
    y2 = y1;
    y1 = y;
    out[i] = y;
  }
  return out;
}

export function comb(x, delayAt, feedback = 0.6) {
  const size = 4096;
  const line = new Float32Array(size);
  const out = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) {
    const d = Math.min(size - 2, Math.max(1, delayAt(i / RATE) * RATE));
    const at = i - d;
    const lo = Math.floor(at);
    const frac = at - lo;
    const a = line[((lo % size) + size) % size];
    const b = line[(((lo + 1) % size) + size) % size];
    const echo = a + (b - a) * frac;
    const y = x[i] + echo * feedback;
    line[i % size] = y;
    out[i] = y;
  }
  return out;
}

// (four fed-back echoes of unlike lengths and two that smear: a small room)
export function room(x, rand, { size = 1, wet = 0.2, tail = 0.4 } = {}) {
  const extra = Math.round(tail * RATE);
  const dry = new Float32Array(x.length + extra);
  dry.set(x);
  const sum = new Float32Array(dry.length);
  for (const ms of [29.7, 37.1, 41.1, 43.7]) {
    const d = Math.round(((ms * size * (0.97 + rand() * 0.06)) / 1000) * RATE);
    const line = new Float32Array(dry.length);
    let low = 0;
    for (let i = 0; i < dry.length; i++) {
      const back = i >= d ? line[i - d] : 0;
      low += (back - low) * 0.45; // (the room's walls take the top off each return)
      line[i] = dry[i] + low * 0.72;
      sum[i] += back * 0.25;
    }
  }
  let y = sum;
  for (const ms of [5, 1.7]) {
    const d = Math.round((ms / 1000) * RATE);
    const next = new Float32Array(y.length);
    for (let i = 0; i < y.length; i++) {
      const back = i >= d ? next[i - d] : 0;
      const inBack = i >= d ? y[i - d] : 0;
      next[i] = -0.5 * y[i] + inBack + 0.5 * back;
    }
    y = next;
  }
  const out = new Float32Array(dry.length);
  for (let i = 0; i < out.length; i++) out[i] = dry[i] * (1 - wet * 0.3) + y[i] * wet;
  return out;
}

// A loop's stretch: `make(2n)` is given twice the length, whose inputs repeat
// every n, and the second turn is kept, so every filter and echo in it has
// already heard what comes before the join.
export function periodic(n, make) {
  const twice = make(n * 2);
  return twice.slice(n, n * 2);
}

export const peakOf = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
export const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / Math.max(1, x.length));

export function level(channels, peak = 0.89) {
  const top = Math.max(...channels.map(peakOf));
  const k = top > 0 ? peak / top : 0;
  return channels.map((c) => c.map((v) => v * k));
}

// (a short fade at each end, so no sound starts or stops on a step)
export function ends(x, inMs = 2, outMs = 12) {
  const a = Math.round((inMs / 1000) * RATE);
  const b = Math.round((outMs / 1000) * RATE);
  for (let i = 0; i < a && i < x.length; i++) x[i] *= i / a;
  for (let i = 0; i < b && i < x.length; i++) x[x.length - 1 - i] *= i / b;
  return x;
}

export function wav(channels) {
  const n = channels[0].length;
  const ch = channels.length;
  const out = Buffer.alloc(44 + n * ch * 2);
  out.write('RIFF', 0);
  out.writeUInt32LE(36 + n * ch * 2, 4);
  out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(ch, 22);
  out.writeUInt32LE(RATE, 24);
  out.writeUInt32LE(RATE * ch * 2, 28);
  out.writeUInt16LE(ch * 2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36);
  out.writeUInt32LE(n * ch * 2, 40);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < ch; c++) {
      const v = Math.max(-1, Math.min(1, channels[c][i]));
      out.writeInt16LE(Math.round(v * 32767), 44 + (i * ch + c) * 2);
    }
  }
  return out;
}
