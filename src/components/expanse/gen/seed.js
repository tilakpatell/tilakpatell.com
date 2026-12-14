// The expanse's seeds: one word makes the universe, and every sector,
// system and planet in it gets its own seed from its parent's and where it
// sits, so any of them can be rebuilt alone, the same every time. Pure (no
// three.js), so it runs in Node.
//
// UNIVERSE_SEED, UNIVERSE (the bigint from it)
// hash64(...parts) → bigint: FNV-1a 64 over the parts joined by '\0'; hash64Big the same, in BigInt
// universeOf(word = UNIVERSE_SEED) → bigint
// sectorSeed(universe, sx, sz), systemSeed(sectorSeed, i), planetSeed(systemSeed, j) → bigint
// rngOf(seed) → () => number in [0, 1) (splitmix64); rngOfBig the same, in BigInt
// sectorSeedOf(universe, sx, sy, sz) → bigint: sectorSeed on the middle layer (sy 0), its own above and below
// moonSeed(planetSeed, k) → bigint
// range(rng, a, b) → [a, b); int(rng, a, b) → a..b inclusive; pick(rng, list)
// weighted(rng, list, w = (x) => x.weight) → one of list, by weight

export const UNIVERSE_SEED = "tilakverse";

const MASK = 0xffffffffffffffffn;
const OFFSET = 0xcbf29ce484222325n;
const PRIME = 0x100000001b3n;
const utf8 = new TextEncoder();

// FNV-1a 64, worked in two 32-bit halves with plain numbers: the same hash
// as the BigInt loop (hash64Big, kept for the test that holds them equal),
// several times faster, and the generator calls it thousands of times a
// sector. h × PRIME mod 2^64 is h × 0x1b3 + (h << 40); a byte goes into the
// low half. An ASCII string's bytes are its char codes; anything else goes
// through the encoder as before.
const OFF_HI = 0xcbf29ce4;
const OFF_LO = 0x84222325;
const ascii = (str) => {
  for (let i = 0; i < str.length; i++) if (str.charCodeAt(i) > 127) return false;
  return true;
};
export function hash64(...parts) {
  const str = parts.map(String).join("\0");
  const bytes = ascii(str) ? null : utf8.encode(str);
  const n = bytes ? bytes.length : str.length;
  let hi = OFF_HI;
  let lo = OFF_LO;
  for (let i = 0; i < n; i++) {
    lo = (lo ^ (bytes ? bytes[i] : str.charCodeAt(i))) >>> 0;
    const l = lo * 0x1b3; // (< 2^41: exact)
    const carry = Math.floor(l / 4294967296);
    // The high word wraps at 32 bits. Only the low product needs its carry.
    hi = (Math.imul(hi, 0x1b3) + carry + (lo << 8)) >>> 0;
    lo = l >>> 0;
  }
  return (BigInt(hi) << 32n) | BigInt(lo);
}

export function hash64Big(...parts) {
  let h = OFFSET;
  for (const b of utf8.encode(parts.map(String).join("\0")))
    h = ((h ^ BigInt(b)) * PRIME) & MASK;
  return h;
}

export const universeOf = (word = UNIVERSE_SEED) => hash64(word);
export const UNIVERSE = universeOf();

export const sectorSeed = (universe, sx, sz) =>
  hash64(universe, "sector", sx, sz);
export const systemSeed = (sector, i) => hash64(sector, "system", i);
export const planetSeed = (system, j) => hash64(system, "planet", j);
export const moonSeed = (planet, k) => hash64(planet, "moon", k);
// (the middle layer keeps the seeds it always had)
export const sectorSeedOf = (universe, sx, sy, sz) =>
  sy === 0 ? sectorSeed(universe, sx, sz) : hash64(universe, "sector", sx, sz, sy);

// splitmix64, worked in two 32-bit halves with plain numbers: the same draws as the BigInt loop (rngOfBig,
// kept for the test that holds them equal), several times faster and with nothing for the collector, and the
// generator draws hundreds of thousands a sector. A product mod 2^64 is the low halves' whole product, taken
// in 16-bit pieces so each is exact, with the cross terms' low 32 bits (Math.imul) added to its high half; a
// shift right moves the high half's low bits into the low half; a draw is z's top 53 bits over 2^53.
const TWO32 = 4294967296;
let MUL_HI = 0;
let MUL_LO = 0;
function mul64(ah, al, bh, bl) {
  const a0 = al & 0xffff;
  const a1 = al >>> 16;
  const b0 = bl & 0xffff;
  const b1 = bl >>> 16;
  const mid = a1 * b0 + a0 * b1; // (< 2^33)
  const low = a0 * b0 + (mid & 0xffff) * 65536; // (< 2^33)
  MUL_LO = low >>> 0;
  MUL_HI = (a1 * b1 + Math.floor(mid / 65536) + Math.floor(low / TWO32) + Math.imul(ah, bl) + Math.imul(al, bh)) >>> 0;
}
export function rngOf(seed) {
  const s = BigInt(seed) & MASK;
  let hi = Number(s >> 32n);
  let lo = Number(s & 0xffffffffn);
  return () => {
    const l = lo + 0x7f4a7c15;
    lo = l >>> 0;
    hi = (hi + 0x9e3779b9 + (l >= TWO32 ? 1 : 0)) >>> 0;
    mul64(hi ^ (hi >>> 30), (lo ^ ((lo >>> 30) | (hi << 2))) >>> 0, 0xbf58476d, 0x1ce4e5b9);
    let zh = MUL_HI;
    let zl = MUL_LO;
    mul64(zh ^ (zh >>> 27), (zl ^ ((zl >>> 27) | (zh << 5))) >>> 0, 0x94d049bb, 0x133111eb);
    zh = MUL_HI;
    zl = (MUL_LO ^ ((MUL_LO >>> 31) | (zh << 1))) >>> 0;
    zh = (zh ^ (zh >>> 31)) >>> 0;
    return (zh * 2097152 + (zl >>> 11)) / 9007199254740992;
  };
}

export function rngOfBig(seed) {
  let state = BigInt(seed) & MASK;
  return () => {
    state = (state + 0x9e3779b97f4a7c15n) & MASK;
    let z = state;
    z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK;
    z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK;
    z ^= z >> 31n;
    return Number(z >> 11n) / 2 ** 53;
  };
}

export const range = (rng, a, b) => a + rng() * (b - a);
export const int = (rng, a, b) => a + Math.floor(rng() * (b - a + 1));
export const pick = (rng, list) => list[Math.floor(rng() * list.length)];
export const weighted = (rng, list, w = (x) => x.weight) => {
  let r = rng() * list.reduce((s, x) => s + w(x), 0);
  for (const x of list) if ((r -= w(x)) <= 0) return x;
  return list[list.length - 1];
};
