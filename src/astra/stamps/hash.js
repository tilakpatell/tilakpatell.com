// The stamps' only source of chance: an integer hash of words, so a world's
// placements are a pure function of its seed, its baker version and a slot,
// the same in Node, in a browser's worker and in every later visit. Only
// Math.imul, shifts and xor decide it (exact in every engine); a unit is the
// 32-bit result over 2^32, exact in a double.
function mix(h) {
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d)
  h ^= h >>> 15; h = Math.imul(h, 0x846ca68b)
  h ^= h >>> 16
  return h >>> 0
}

export function hash32(...words) {
  let h = 0x9e3779b9
  for (const w of words) h = mix((h ^ mix((w | 0) >>> 0)) + 0x6a09e667 | 0)
  return h
}

export const unit = (...words) => hash32(...words) / 4294967296

// A run of draws under one key, in order.
export class Stream {
  constructor(...key) { this.key = key; this.i = 0 }
  next() { return unit(...this.key, this.i++) }
  range(lo, hi) { return lo + (hi - lo) * this.next() }
  pick(list) { return list[Math.floor(this.next() * list.length)] }
}
