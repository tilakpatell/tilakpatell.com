// Every random choice a city makes is an integer hash of an integer address:
// the answer at a place never depends on what else was asked, in what order or
// from how far. The same mix is written in GLSL for the march (glsl.js, later),
// so it uses only 32-bit integer steps both languages share.

// lowbias32 (Chris Wellons, public domain): a full-period 32-bit finaliser.
export function mix(h) {
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b);
  h ^= h >>> 16;
  return h >>> 0;
}

// A hash of up to any number of integers, order-sensitive.
export function hash(...ints) {
  let h = 0x9e3779b9;
  for (const n of ints) h = mix((h ^ (n | 0)) >>> 0) + 0x85ebca6b >>> 0;
  return mix(h);
}

// A hash as a number in [0, 1): its top 24 bits, so a shader's 32-bit float
// holds the very same number and the two never disagree at a threshold.
export const unit = (...ints) => (hash(...ints) >>> 8) / 16777216;
// The same in [-1, 1).
export const signed = (...ints) => (hash(...ints) >>> 8) / 8388608 - 1;

// A standard normal from two hashes of the same address (Box and Muller).
export function normal(...ints) {
  const a = ((hash(...ints, 0x51ed) >>> 8) + 1) / 16777217;
  const b = unit(...ints, 0x2f6b);
  return Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * b);
}
