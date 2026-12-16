// What right looks like, in numbers: how the universe's ships should take
// light. The reference renderer (scripts/light/) and the bench that holds
// the real-time paths to it read these; a lighting lane reads them for its
// materials and its light. Pure, no three. Every number says where it is from;
// where a number is judged rather than measured, the comment says so.
//
// Units are the site's (lib/three/pictureRules.js): a star at full strength
// puts SUN on a face square to it, so a white Lambert face sends back SUN / π,
// and the film's EXPOSURE is Astra's on that unit. Colours are linear Rec. 709
// (three's working space), the reflectance at normal incidence (F0) for a
// metal and the albedo for paint.
//
// MATERIALS: { [name]: { metal, f0 | albedo, roughness: [least, most], source } }
// SPACE: the light of space: the Sun's constant, its disc, starlight, a planet's albedo, a camera's exposure
// f0OfIor(n) → a dielectric's reflectance at normal incidence, ((n − 1) / (n + 1))²
// f0OfConductor(n, k) → a metal's, ((n − 1)² + k²) / ((n + 1)² + k²)
// luma(rgb) → Rec. 709 luminance of a linear colour
// discOf({ irradiance, radius }) → the radiance of a star's disc of that angular radius that puts
//   `irradiance` on a face square to it: E / (π sin²θ)
// angularRadius(r, d) → a disc's angular radius, asin(r / d)
// penumbraWidth(gap, radius) → the soft edge of a shadow cast `gap` behind its edge by a disc of
//   angular radius `radius`: 2 · gap · tan θ
// planetIrradiance({ sun, albedo, r, d, phase }) → the most a lit planet puts on a face turned to it: its
//   disc taken as bright all over as under the star, sun · albedo · phase · (r / d)² (`phase` its lit share,
//   1 when full). Right for a ship low over the sunlit side; a full Lambert sphere far off gives two thirds
//   of it (its limb is dimmer: FAR_SPHERE), and the reference draws the sphere itself (benchScene.js's
//   planetRadiance; scripts/light/trace.test.mjs holds it between the two)
// discAlpha(alpha, radius) → the GGX α a point light must be drawn with for its glint to peak as the disc's
//   does: √(α² + (sin θ / 2)²). A point's glint peaks at F·E / (4π α²) and grows without end as a surface is
//   polished; a disc's cannot pass the disc's own radiance. The half-vector turns half as far as the light,
//   so the disc is a patch of half its radius on the lobe.
// glintPeak({ irradiance, radius, alpha, f0 }) → the radiance a polished face sends down the mirror's line of
//   a star's disc, the star near the face's normal: F0 · E / (4π (α² + (sin θ / 2)²)), which is F0 times the
//   disc's radiance times the share of the lobe the disc covers (a mirror: all of it)
// ev100OfSite(exposure) → the EV at ISO 100 a camera would be set to for the site's exposure (Lagarde's
//   saturation-based exposure, 1 / (1.2 · 2^EV))
// harshness({ key, fill }) → stops between what the key lights and what is left in its shade

export const MATERIALS = Object.freeze({
  // bare metals: F0 from measured optical constants, linear (Real-Time Rendering, 4th ed., Table 9.2, after
  // Hoffman's “Physics and Math of Shading”, SIGGRAPH 2015 course); roughness by finish (judged: polished,
  // brushed and weathered ranges as Unreal's and Frostbite's material charts give them)
  aluminium: Object.freeze({ metal: 1, f0: Object.freeze([0.913, 0.922, 0.924]), roughness: Object.freeze([0.15, 0.45]), source: 'RTR4 Table 9.2' }),
  steel: Object.freeze({ metal: 1, f0: Object.freeze([0.562, 0.565, 0.578]), roughness: Object.freeze([0.25, 0.55]), source: 'RTR4 Table 9.2 (iron)' }),
  stainless: Object.freeze({ metal: 1, f0: Object.freeze([0.556, 0.561, 0.566]), roughness: Object.freeze([0.1, 0.35]), source: 'RTR4 Table 9.2 (iron and chromium, averaged)' }),
  titanium: Object.freeze({ metal: 1, f0: Object.freeze([0.542, 0.497, 0.449]), roughness: Object.freeze([0.2, 0.5]), source: 'RTR4 Table 9.2' }),
  // gunmetal as blued or parkerised steel: iron under a thin black oxide (magnetite), whose reflectance at
  // normal incidence is about a fifth (n ≈ 2.4, k ≈ 0.2, near the middle of the visible; Querry 1985);
  // judged, not measured: a thin film's colour varies with its thickness
  gunmetal: Object.freeze({ metal: 1, f0: Object.freeze([0.2, 0.2, 0.21]), roughness: Object.freeze([0.3, 0.6]), source: 'magnetite n≈2.4 k≈0.2 (Querry 1985), judged' }),
  // paint: a dielectric (n ≈ 1.5, F0 0.04) over a diffuse pigment; its metalness is 0 whatever is under it.
  // Albedo: white paint about 0.8, the Empire's light grey about 0.45, Rebel grey about 0.35, dark grey about
  // 0.1, charcoal 0.04 (RTR4 Table 9.1's range, 0.04 to 0.9 for non-metals); flat military paint is rough,
  // a gloss coat smooth
  paintWhite: Object.freeze({ metal: 0, albedo: Object.freeze([0.8, 0.8, 0.8]), f0: 0.04, roughness: Object.freeze([0.35, 0.75]), source: 'RTR4 Table 9.1' }),
  paintGrey: Object.freeze({ metal: 0, albedo: Object.freeze([0.45, 0.45, 0.47]), f0: 0.04, roughness: Object.freeze([0.45, 0.8]), source: 'RTR4 Table 9.1, judged for Imperial grey' }),
  paintDark: Object.freeze({ metal: 0, albedo: Object.freeze([0.1, 0.1, 0.11]), f0: 0.04, roughness: Object.freeze([0.4, 0.8]), source: 'RTR4 Table 9.1' }),
  // canopy glass: soda-lime n 1.52 (F0 0.043), polycarbonate n 1.585 (0.051); smooth
  glass: Object.freeze({ metal: 0, albedo: Object.freeze([0, 0, 0]), f0: 0.043, roughness: Object.freeze([0, 0.05]), transmit: true, source: 'f0OfIor(1.52)' }),
  // a glowing part is its own light: its radiance is set against the sunlit hull's, not lit by the key. A
  // signal lamp of about 10,000 cd/m² is under a third of sunlit white paint at 1 AU (about 34,000 cd/m²),
  // so in full sun a lamp barely shows; a drive's plasma is far over it
  lamp: Object.freeze({ metal: 0, albedo: Object.freeze([0.05, 0.05, 0.05]), f0: 0.04, roughness: Object.freeze([0.2, 0.4]), glow: 0.3, source: 'luminance against sunlit white, judged' }),
  drive: Object.freeze({ metal: 0, albedo: Object.freeze([0.02, 0.02, 0.02]), f0: 0.04, roughness: Object.freeze([0.3, 0.5]), glow: 30, source: 'plasma far over the hull, judged' }),
  // chipped paint over metal: the paint (dielectric) wherever it holds, bare aluminium in the chips, the
  // mask binary: metalness 0 or 1 per texel, never a grey between that makes the whole hull half a mirror
  chipped: Object.freeze({ over: 'aluminium', under: 'paintGrey', chips: Object.freeze([0, 0.25]), source: 'metalness is binary in a measured material (Burley 2012, §5.2)' }),
});

export const SPACE = Object.freeze({
  // the Sun at 1 AU: 1,361 W/m² (Kopp and Lean 2011), 133,000 lux outside the air; its disc 0.533° across
  solarConstant: 1361,
  solarLux: 133000,
  sunRadius: (0.2665 * Math.PI) / 180,
  // the sky with no sun: all the stars together about 2 × 10⁻⁴ lux on a face turned to the Milky Way (Roach
  // and Gordon, The Light of the Night Sky), so with no planet near, the shade is darker than the sunlit
  // side by about 29 stops: black
  starlightLux: 2e-4,
  // Bond albedo: Earth 0.30, the Moon 0.12, an icy moon to 0.9 (NASA planetary fact sheets)
  albedo: Object.freeze({ earth: 0.3, moon: 0.12, mars: 0.25, ice: 0.8 }),
  // Sunny 16: a camera in full sun sits near EV 15 at ISO 100
  sunnyEv100: 15,
});

const clamp01 = (v) => Math.min(1, Math.max(0, v));

export const f0OfIor = (n) => ((n - 1) / (n + 1)) ** 2;
export const f0OfConductor = (n, k) => ((n - 1) ** 2 + k * k) / ((n + 1) ** 2 + k * k);
export const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

export const angularRadius = (r, d) => Math.asin(clamp01(r / d));
export function discOf({ irradiance, radius }) {
  const s = Math.sin(radius);
  return s > 0 ? irradiance / (Math.PI * s * s) : Infinity;
}
export const discAlpha = (alpha, radius) => Math.hypot(alpha, Math.sin(radius) / 2);
export const glintPeak = ({ irradiance, radius, alpha, f0 = 1 }) => (f0 * irradiance) / (4 * Math.PI * discAlpha(alpha, radius) ** 2);
export const penumbraWidth = (gap, radius) => 2 * Math.max(0, gap) * Math.tan(radius);
// a full Lambert sphere seen from far: its geometric albedo is two thirds of its Bond albedo
export const FAR_SPHERE = 2 / 3;
export const planetIrradiance = ({ sun, albedo, r, d, phase = 1 }) => (d > r ? sun * albedo * clamp01(phase) * (r / d) ** 2 : sun * albedo * clamp01(phase));

// The site's exposure as a camera's: the site's unit puts a white face square to the star at SUN / π and holds
// it at `exposure`; a camera's saturation-based exposure is 1 / (1.2 · 2^EV) on luminance. Scaled so the
// site's sunlit white is SPACE.solarLux · 0.8 / π cd/m², EV = log2(1 / (1.2 · exposure · scale)).
export function ev100OfSite(exposure, sun) {
  const nits = (SPACE.solarLux * 0.8) / Math.PI; // sunlit white paint at 1 AU
  const site = (sun * 0.8) / Math.PI; // the same face in the site's unit
  const perNit = site / nits;
  return Math.log2(1 / (1.2 * exposure * perNit));
}

export const harshness = ({ key, fill }) => (fill > 0 ? Math.log2(key / fill) : Infinity);
