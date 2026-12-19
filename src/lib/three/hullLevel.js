// How bright the Imperial II's paint is drawn, against the light of the scene
// drawing it. The owner made the hull in his own viewer, under a key of 5.15:
// a face of albedo 1 square to that key read 5.15 / π = 1.64 there. The map
// holds one exposure, where the same face reads 0.84 whatever the key
// (lib/three/filmTone.js's ASTRA.exposure), so his paint, 0.26 on the mean,
// came out a stop darker than he made it: a dark steel ship. The owner,
// 2026-12-15: “brighten just the hull to match my viewer make it dyanmic”.
//
// So the paint's level is not a number but a ratio, worked out for the scene:
// what a white face reads at the level aimed at over what it reads here. A
// scene hands in its own white (and may hand in a new one as its exposure
// moves); the hue of his paint is never touched, and what the gain lifts is
// eased under a ceiling, so no texel is brighter than white paint can be.
// Pure: no three, no GLSL (the shader's twin is lib/three/hullSurface.js's hsPaint).
//
// The level aimed at. It was his viewer's (VIEWER, a gain of 1.95 on the map),
// set while the map's key met the hull edge on. Since the system's tilt
// (#3121, 2026-12-17) the key meets the deck square on, and at that gain the
// sunlit deck read as chalk: the hull's lit p90 0.666 and median 0.547 in
// `scripts/destroyer-hull-measure.mjs`'s `sun` view (High, software GL),
// where a photograph of pale painted steel in hard sun puts the lit plate at
// 0.30 to 0.40. The lit p90 goes with the gain, so the aim is a photograph's
// (PHOTO): a white face at 0.88, a gain of 1.05 on the map, the deck's p90
// near 0.36. The owner, asked which, 2026-12-17: "Do whatever you need to".
//
//   VIEWER               his viewer's key, and a white face's reading under it (the level once aimed at, kept as the record)
//   PHOTO                the level aimed at: a white face's reading where his mean paint in hard sun reads as pale painted steel
//   LEVEL                the knee the gain is straight below, and the ceiling it eases under; the gain's own stops
//   paintGain(white)     the gain for a scene where a white face square to its key reads `white` (1: his paint as it is)
//   paintLevel(a, gain)  an albedo under that gain: straight to the knee, eased under the ceiling, never darker than it was
export const VIEWER = Object.freeze({ key: 5.15, white: 5.15 / Math.PI });
export const PHOTO = Object.freeze({ white: 0.88 });
export const LEVEL = Object.freeze({ knee: 0.6, ceiling: 0.82, least: 1, most: 2.5 });

export function paintGain(white) {
  if (!(white > 0) || !Number.isFinite(white)) return 1;
  return Math.max(LEVEL.least, Math.min(LEVEL.most, PHOTO.white / white));
}

export function paintLevel(albedo, gain = 1) {
  const a0 = Math.max(0, albedo);
  if (!(gain > 1)) return a0;
  const a = a0 * gain;
  if (a <= LEVEL.knee) return a;
  const room = LEVEL.ceiling - LEVEL.knee;
  // (an albedo already over the ceiling is his own: it is never brought down)
  return Math.max(a0, LEVEL.knee + room * (1 - Math.exp(-(a - LEVEL.knee) / room)));
}
