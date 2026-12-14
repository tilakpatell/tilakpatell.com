// How bright dust is by where it is seen from: brighter looking towards its
// star, dimmer with the star behind you (Henyey and Greenstein's phase
// function, the one lobe every engine's dust and rings use). Grains about the
// size of light's wavelength throw most of it on forward, so a ring seen
// against its star glows and a belt seen with the star behind you is dull.
//
// hg(c, g) → the phase, normalised so the whole sphere averages 1 (4π times the
//   textbook's): c the cosine between the light's way and the way to the eye
//   (1 looking straight at the star through the dust), g how forward (0 even)
// lift(c, { g, weight }) → 1 + weight × (hg − 1): a part of the light taken by the
//   phase and the rest even, so the dust's mean over the sphere is as it was
// PHASE: each thing's g and weight. `dust`: the specks round the ship in flight
//   (belt.js, beltNodes.js); `ring`: a generated ring and a belt's dust
//   (expanse/scene/ringLook.js); `deep`: a hand-made deep-space ring
//   (universe/deepspaceShaders.js)
// PHASE_GLSL: hgPhase(c, g) and phaseLift(c, g, weight), the same sums in GLSL

export const PHASE = Object.freeze({
  dust: Object.freeze({ g: 0.45, weight: 0.5 }),
  ring: Object.freeze({ g: 0.5, weight: 0.45 }),
  deep: Object.freeze({ g: 0.55, weight: 0.4 }),
});

export function hg(c, g) {
  const k = 1 + g * g - 2 * g * c;
  return (1 - g * g) / (k * Math.sqrt(k));
}

export function lift(c, { g, weight }) {
  return 1 + weight * (hg(c, g) - 1);
}

export const PHASE_GLSL = /* glsl */ `
float hgPhase(float c, float g) {
  float k = 1.0 + g * g - 2.0 * g * c;
  return (1.0 - g * g) / (k * sqrt(k));
}
float phaseLift(float c, float g, float weight) {
  return 1.0 + weight * (hgPhase(c, g) - 1.0);
}
`;
