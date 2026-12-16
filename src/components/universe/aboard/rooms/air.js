// The air under a walked ship's ceiling lamps, for the walk's picture (src/runtime/imperial/picture.js's
// `room(scene, camera, air)`): a shaft and its haze under each lamp hung at or above CEILING, read from the lights
// the build hung, so a beam is only ever under a lamp. Each build puts it on what it returns (`air`), with the
// exposure its lamps were set for where that is not the walk's own (`exposure`). Pure over the lamps.
//
//   airOf({ lamps }, { exposure }) → { beams, haze, sigma, reach[, exposure] }
// (a ceiling lamp lights a pool about its reach across; below 2.3 m it is a wall or screen light, which puts no shaft
// in the air)
const CEILING = 1.7;
export const FALCON_AIR = Object.freeze({ haze: [0.011, 0.0105, 0.0098], sigma: 0.028, reach: 30, strength: 0.55, spread: 0.7, size: [0.7, 0.18] });

export function airOf({ lamps = [] } = {}, { exposure } = {}) {
  const beams = lamps
    .filter((l) => l.position.y >= CEILING && l.intensity > 0)
    .map((l) => ({
      at: [l.position.x, l.position.y, l.position.z],
      size: FALCON_AIR.size,
      drop: l.position.y,
      spread: FALCON_AIR.spread,
      colour: [l.color.r, l.color.g, l.color.b],
      strength: FALCON_AIR.strength * Math.min(1, l.intensity / 2.2),
    }));
  return { beams, haze: FALCON_AIR.haze, sigma: FALCON_AIR.sigma, reach: FALCON_AIR.reach, ...(exposure ? { exposure } : {}) };
}
