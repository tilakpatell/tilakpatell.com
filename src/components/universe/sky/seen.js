// How much of the map's sky is seen: one pair of numbers every layer of it reads, so the
// stars, the galaxies, the band and the far specks are thinned and dimmed together.
//
// The owner, 2026-12-15: "too many stars and too much going on, it's not empty enough in the
// background"; "Look at Rick and Morty space and stars density and stuff I like it like that";
// "A little less in the curve and regular might be nice too". So the map's sky shows about as many
// points as the Curve's, drawn as Astra draws them, counted in squares of empty sky with one counter
// (docs/superpowers/evidence/sky-choices/README.md).
//
// `dim` is the points' cut, in magnitudes: a point of light on the sky (a catalogue or a neighbour
// star, a live system's star, a far speck) is drawn only if it would still pass its own draw's cut
// were it `dim` magnitudes fainter, and then at its own light: the faint ones go, the bright ones are
// as bright and as coloured as they are (the Curve's sky has its brightest and its colours; dimming
// every star left the map's grey). The data are untouched.
//
// `lit` is the exposure a sunlit thing in the frame sets, in magnitudes: a lens set for a lit hull
// sees the whole sky that much fainter, as a real photograph taken in space does (dark adapted it is
// 0). It adds to `dim` for the cut, and takes the diffuse light down with it.
//
// `band` is the diffuse light's share of Astra's (1): the band's, the regions' gas's and the galaxies'.
//
// `sat` is the share of its colour the band and the regions' gas keep (1 all of it, 0 grey): the light of
// unresolved stars and the gas between them is a faint, nearly white glow to an eye or a camera, its colour
// only where something glows (the owner's rule: white stars on black, colour from nebulae, galaxies and wonders).
//
// TWINKLE → { most, least, faint, bright, rates }: how far a star's light wanders about its own, the faint ones
//   by `most` and the bright by `least` (`faint` and `bright` the amplitudes between), at two slow rates of its own
//   (`rates`: radians a second, each star's between the pair's ends), never in step with another star's
// seenTime(clock, on) → the twinkle's clock (seconds) set, and whether it moves (off for reduced motion)
//
// SEEN → { dim, lit } (magnitudes), band, sat (shares)
// seenUniforms() → { uSeenDim, uSeenLit, uSeenBand, uSeenSat }: the uniforms every sky material shares (the same
//   objects each call), set by setSeen
// setSeen({ dim, lit, band, sat }) → the uniforms updated
// STOPS_PER_MAG → stops of light a magnitude (2.5 log2 10 over 2.5 ... 0.4 log2 10)
// SEEN_GLSL → GLSL: float seenMag() (dim + lit), float seenStops() (seenMag in stops of light),
//   float seenLit() (the light left at `lit`), float seenDiffuse() (the diffuse light's share: band × seenLit),
//   vec3 seenChroma(vec3) (a colour with `sat` of its chroma kept about its luminance),
//   float seenGrainMag() (the band's grain's cut: GRAIN + lit),
//   float seenTwinkle(float seed, float amp) (a star's light this moment over its own: 1 ± its depth)

// (the owner's pick of the choices, 2026-12-15: "Left for sure", the Curve's sky as it is, B: the map's sky shows
// the Curve's count of bright points, 34 to 39 standing 32 of 255 over their floor in a square of empty sky, the
// band and the gas soft and faint at 0.6 of Astra's; docs/superpowers/evidence/sky-choices/)
//
// The owner, 2026-12-15, of a 4K Ultra frame: "make space background more like space it should be [pitch] black
// background ... its too bright right now"; "its hard to see all the stars bc the black and sky is overwhelming";
// "nebulae are beautiful but make it more natural". A camera exposed for a sunlit hull sees the Milky Way several
// stops down: near black with the band just readable, its stars the points over it; and the owner again: "not
// too overwhelming and not too underwhelming", a sky that "looks like space" as space simulators draw it. The band's
// light goes through Astra's decode (about x^2.2), so its share counts more than once: `band` 0.7 keeps about a third
// of its light (the band's median on screen from 29 of 255 to 17, the sky off it from a median 21 to 0 to 3, its
// true black from 5% of the frame to half and more), its colour `sat` 0.65 of what it was (dust brown and a little
// rose, no longer a painted cloud), and the points' cut `dim` 2 (a deep field of faint stars over it). Chosen from
// seven settings shot from the same six directions (option F, docs/superpowers/evidence/sky/README.md), measured by
// scripts/sky-views.mjs.
export const SEEN = Object.freeze({ dim: 2, lit: 0, band: 0.7, sat: 0.65 });
// The owner, 2026-12-15: "twinke it". A star seen through no air does not scintillate, but the eye reads a
// still field as painted: each star's light wanders a little and slowly, by its own two rates, so no two move
// together and no beat can be counted; the faint ones most, as the eye's own noise lifts and drops them most.
export const TWINKLE = Object.freeze({ most: 0.24, least: 0.06, faint: 0.05, bright: 0.6, rates: [[0.45, 1.25], [1.1, 2.6]] });
// The band's own unresolved stars (astraBandShader.js's fieldStars: three layers of specks a pixel or less
// across, thousands a frame) are not the sky's stars but its grain: at 4K they lifted the black into a grey
// speckle (the owner's Ultra frame of the fight, 2026-12-15: "dim and grainy"). So they keep the Curve's cut,
// GRAIN magnitudes, whatever `dim` lets through of the catalogue's and the neighbours' stars, which are points.
export const GRAIN = 5.5;
export const STOPS_PER_MAG = 0.4 * Math.log2(10);

const uniforms = Object.freeze({
  uSeenDim: { value: SEEN.dim }, uSeenLit: { value: SEEN.lit }, uSeenBand: { value: SEEN.band }, uSeenSat: { value: SEEN.sat },
  uSeenTime: { value: 0 }, uSeenTwinkle: { value: 1 },
});
export const seenUniforms = () => uniforms;
export function seenTime(clock, on = true) {
  // (kept inside an hour's worth, where a float's sine is still smooth)
  uniforms.uSeenTime.value = clock % 3600;
  uniforms.uSeenTwinkle.value = on ? 1 : 0;
  return uniforms;
}
export function setSeen({ dim = uniforms.uSeenDim.value, lit = uniforms.uSeenLit.value, band = uniforms.uSeenBand.value, sat = uniforms.uSeenSat.value } = {}) {
  uniforms.uSeenDim.value = dim;
  uniforms.uSeenLit.value = Math.max(0, lit);
  uniforms.uSeenBand.value = Math.max(0, band);
  uniforms.uSeenSat.value = Math.min(1, Math.max(0, sat));
  return uniforms;
}

export const SEEN_GLSL = /* glsl */ `
uniform float uSeenDim;
uniform float uSeenLit;
uniform float uSeenBand;
uniform float uSeenSat;
uniform float uSeenTime;
uniform float uSeenTwinkle;
float seenMag() { return uSeenDim + uSeenLit; }
float seenGrainMag() { return ${GRAIN.toFixed(2)} + uSeenLit; }
float seenStops() { return seenMag() * ${STOPS_PER_MAG.toFixed(6)}; }
float seenLit() { return exp2(-uSeenLit * ${STOPS_PER_MAG.toFixed(6)}); }
float seenDiffuse() { return uSeenBand * seenLit(); }
vec3 seenChroma(vec3 c) { return mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, uSeenSat); }
float seenTwinkle(float seed, float amp) {
  float depth = uSeenTwinkle * mix(${TWINKLE.most.toFixed(3)}, ${TWINKLE.least.toFixed(3)}, smoothstep(${TWINKLE.faint.toFixed(3)}, ${TWINKLE.bright.toFixed(3)}, amp));
  float a = ${TWINKLE.rates[0][0].toFixed(3)} + ${(TWINKLE.rates[0][1] - TWINKLE.rates[0][0]).toFixed(3)} * fract(seed * 7.131);
  float b = ${TWINKLE.rates[1][0].toFixed(3)} + ${(TWINKLE.rates[1][1] - TWINKLE.rates[1][0]).toFixed(3)} * fract(seed * 3.717);
  return 1.0 + depth * (0.6 * sin(uSeenTime * a + seed * 6.2832) + 0.4 * sin(uSeenTime * b + seed * 19.13));
}
`;

// (DEV: set from a page script, for a picture of each setting: scripts/sky-choices.mjs)
if (import.meta.env?.DEV && typeof window !== 'undefined') window.__skySeen = setSeen;
