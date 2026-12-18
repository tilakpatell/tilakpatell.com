// The air between the eye and the ground, as numbers: what a planet's air
// takes out of the light from a far hill and puts in its place. The air thins
// with height (an exponential, each kind on its own scale height), so the
// path's depth is the integral of that along the ray, in closed form; what
// comes through is e^(−depth), a colour at a time, since the gas scatters
// blue first; what is put in its place is the sky's own colour that way
// (lib/three/house.js draws it: `look.air`). So distance goes blue, then
// pale, in layers: haze lies in the low ground and a ridge stands out of it.
//
// A generated planet's numbers are its own air's (lib/space/astra.js: the
// optical depth of its whole column a colour, its scale height, its haze, as
// ./astraAir.js reads them for the dome). A world with no such numbers gets a
// grey haze from the distance its fog always closed at. No air, no haze.
//
// Pure: runs in Node. Proved in proofs/Proofs/Aerial.lean.
//
//   aerialOf(spec, far) → { ray: [r, g, b] (per metre at the datum), rayH (m),
//     mie (per metre at the datum), mieH (m) }
//   pathOf(k) → the mean density along a path that climbs k scale heights, as
//     a share of the density where it starts: (1 − e^(−k)) / k, 1 at k = 0
//   depthOf(air, eye, rise, d, extra = 0) → [r, g, b]: the optical depth of d
//     metres of path from `eye` m over the datum to a point `rise` m higher
//   throughOf(air, eye, rise, d, extra) → [r, g, b] in (0, 1]: what comes through
//   closingOf(far, clear) → the haze (per metre) the weather adds when it
//     closes the distance in from `clear` to `far` (Koschmieder's 2 % contrast)
//   FADE → the last of the ground, melted into the sky before the leaves end
//   volumeOf(astraAir, exposure) → the house look's `volume` (lib/three/house.js's air()) from a
//     planet renderer's aerial-perspective volume (src/astra/airvolume.js: { glow, through, grid,
//     range, exposure }), its glow scaled to three's film at `exposure`; null when there is none
//   FILM_MATCH → three's ACES curve (Hill's fit, after exposure / 0.6) at FILM_MATCH x y is Astra's
//     film (Narkowicz's fit) at y, for a grey: fitted in the test

// the aerosol's scale height against the gas's (astraAir.js's asColumn: 6.25 times shallower)
export const MIE_SHALLOW = 6.25;
// a world with no air of its own numbers: its haze's scale height (m) and depth at the old fog's end
const PLAIN = { mieH: 1500, depth: 2.2 };
// ln(1 / 0.02): the depth at which a far thing's contrast is 2 %, the eye's limit
const KOSCHMIEDER = 3.912;
// (the terminal fade starts this share of the way to the fog's end)
export const FADE = 0.72;
// (an eye under the datum, a canyon's floor: the air no denser than this many scale heights down)
const DEEP = 2;

export function aerialOf(spec, far = 21000) {
  const p = spec?.astra;
  if (p && !(p.air > 0)) return { ray: [0, 0, 0], rayH: 8000, mie: 0, mieH: 1280 };
  if (!p || !Array.isArray(p.ray)) return { ray: [0, 0, 0], rayH: 8000, mie: PLAIN.depth / Math.max(1, far), mieH: PLAIN.mieH };
  const rayH = Math.max(100, (p.scaleHeight || 1) * 1000);
  const mieH = rayH / MIE_SHALLOW;
  // (the aerosol's whole column, as astraAir.js's airUniforms has it)
  // (src/astra/aerosol.js's measured column: 0.12 on an Earth-like world)
  const column = (0.03 + 0.6 * (p.haze ?? 0)) * Math.sqrt(Math.max(0, p.ray[1]) / 0.122);
  return { ray: p.ray.map((v) => Math.max(0, v) / rayH), rayH, mie: column / mieH, mieH };
}

export function pathOf(k) {
  return Math.abs(k) < 1e-4 ? 1 - k / 2 : -Math.expm1(-k) / k;
}

const startOf = (eye, H) => Math.exp(-Math.max(-DEEP, eye / H));

export function depthOf(air, eye, rise, d, extra = 0) {
  const gas = startOf(eye, air.rayH) * pathOf(rise / air.rayH) * d;
  const dust = (air.mie + extra) * startOf(eye, air.mieH) * pathOf(rise / air.mieH) * d;
  return air.ray.map((v) => v * gas + dust);
}

export function throughOf(air, eye, rise, d, extra = 0) {
  return depthOf(air, eye, rise, d, extra).map((t) => Math.exp(-t));
}

export function closingOf(far, clear) {
  if (!(far > 0) || !(clear > 0)) return 0;
  return Math.max(0, KOSCHMIEDER * (1 / far - 1 / clear));
}

// the same sums for the fog's shader (lib/three/house.js's FOG_AIR): the uniforms' values
//   ray: [r, g, b, 1 / rayH], mie: [mie, 1 / mieH]
export function aerialUniforms(air) {
  return { ray: [...air.ray, 1 / air.rayH], mie: [air.mie, 1 / air.mieH] };
}

// One air with the planet's renderer: where Astra draws the ground and gives
// its aerial-perspective volume (a hosted planet), the site's things take the
// same air as the hill beside them, cloud and fog included, read at their own
// place in the frame and distance before the film, in place of the closed form
// above. Astra's glow is light before Astra's film at Astra's exposure; three's
// film is another fit of the same curve, so the glow is carried across by the
// two exposures and FILM_MATCH: G x astra x FILM_MATCH x 0.6 / three reaches
// the screen as G does in Astra's own frame.
export const FILM_MATCH = 2.07;

export function volumeOf(astraAir, exposure) {
  if (!astraAir?.glow || !astraAir.through || !(exposure > 0)) return null;
  const [near, span] = astraAir.range;
  return { glow: astraAir.glow, through: astraAir.through, grid: [...astraAir.grid], range: [near, span, (astraAir.exposure * FILM_MATCH * 0.6) / exposure] };
}
