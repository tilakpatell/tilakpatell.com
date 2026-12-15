// The entry cloud's march (./entryCloud.js's FRAG), summed in JavaScript: the phase, the octaves of the sun's
// light, the two taps toward the sun and the energy-conserving step, as the shader takes them. It calibrates
// the cloud's light: what a thick deck gives back to the eye is not its top skin's octave sum but the light
// integrated through its depth, the sun let in by e^(−τ) and the view let out by e^(−σt) (the lighting review
// of #2709: a scale taken from the skin left a sunlit deck at about a third of a white face). entryCloud.js
// takes its key's scale from deckReturn, so a change to the phase, the octaves or the taps here moves the
// scale with it; entryCloud.test.js holds the shader to the same constants. Pure; tested beside. The step
// and the octaves are proved in proofs/Proofs/EntryShow.lean; this is their sum.
//
//   DECK, THICK → the deck's place and density (./entryCloud.js re-exports them)
//   CLOUD_REFLECT → a cloud's reflectance: a thick deck lit square-on reads as a white face times it
//   OCTAVES → { count, a, b, c, most }: Wrenninge's octaves (the light, the path's extinction and the phase's
//     lean each halved), and their most, summed at the skin
//   TAPS → [[the tap's distance, its weight]…] toward the sun, in light steps (`ls`)
//   phaseOf(mu) → the phase (Cornette–Shanks, leaning forward, a little back-scatter), averaging 1
//   octaveLight({ tau, mu, edge }) → the sun's light at a point, in units of the key: the octaves summed,
//     the later ones weighed by `edge` (1 − e^(−τ) unless given: the cloud toward the sun deep enough)
//   deckReturn({ sigma, depth, mu, steps }) → what a deck of even density `sigma`, `depth` deep, lit from
//     straight above, gives back to an eye looking along `mu` (the cosine to the sun: −1 from above), in
//     units of the key and an albedo of one

// the deck, in the planet frame's units (the map's): its floor and top from where the ship met it, how far the
// far pass looks at most, the grain's size there (a cell about three units across), and the murk's grain in
// ship lengths (the grain's cube across five of them)
export const DECK = Object.freeze({ low: -0.5, high: 0.9, far: 14, freq: 0.34, belowShip: 0.25, wisp: 5 });
// extinction per unit at the deck's densest; the murk's reach past the ship and the white-out's span, in ship
// lengths, so a held dive sees as far into the cloud whatever its scale
export const THICK = Object.freeze({ deck: 3.5, murkLengths: 12, whiteLengths: 0.6 });
export const CLOUD_REFLECT = 0.75;
export const OCTAVES = Object.freeze({ count: 3, a: 0.5, b: 0.5, c: 0.5, most: 1.75 });
export const TAPS = Object.freeze([Object.freeze([1, 1]), Object.freeze([3, 2])]);
// the light step's share of the deck's depth (the shader's `ls`)
export const LIGHT_STEP = 0.12;
// the phase's two lobes and how much of the back one
export const LOBES = Object.freeze({ forward: 0.62, back: -0.25, share: 0.18 });

const cs = (mu, g) => {
  const g2 = g * g;
  return (3 * (1 - g2) * (1 + mu * mu)) / (8 * Math.PI * (2 + g2) * (1 + g2 - 2 * g * mu) ** 1.5);
};

export const phaseOf = (mu) => (cs(mu, LOBES.forward) * (1 - LOBES.share) + cs(mu, LOBES.back) * LOBES.share) * 4 * Math.PI;

export function octaveLight({ tau, mu, edge = 1 - Math.exp(-tau) }) {
  const phase = phaseOf(mu);
  let sum = 0;
  let a = 1;
  let b = 1;
  let c = 1;
  for (let k = 0; k < OCTAVES.count; k++) {
    sum += a * Math.exp(-b * tau) * (1 + c * (phase - 1)) * (k === 0 ? 1 : edge);
    a *= OCTAVES.a;
    b *= OCTAVES.b;
    c *= OCTAVES.c;
  }
  return sum;
}

export function deckReturn({ sigma = THICK.deck, depth = DECK.high - DECK.low, mu = -1, steps = 400 } = {}) {
  const ls = depth * LIGHT_STEP;
  // (the eye's ray down through the deck at its angle: the path is the depth over the cosine, held to ten
  // depths for a ray along the deck)
  const cos = Math.max(0.1, Math.abs(mu));
  const path = Math.min(depth / cos, depth * 10);
  const dt = path / steps;
  let light = 0;
  let through = 1;
  for (let i = 0; i < steps; i++) {
    const z = (i + 0.5) * dt * cos; // (how deep the step is under the deck's top)
    let tau = 0;
    for (const [at, w] of TAPS) if (z > at * ls) tau += sigma * ls * w;
    const S = octaveLight({ tau, mu }) * sigma;
    const keep = Math.exp(-sigma * dt);
    light += (through * (S - S * keep)) / sigma;
    through *= keep;
  }
  return light;
}
