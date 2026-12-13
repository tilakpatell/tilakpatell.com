// The mela's games' dice: a small seeded generator, so a round can be played
// again in a test exactly as it fell (mulberry32).
//
// seeded(seed) → () → a number in [0, 1)

export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
