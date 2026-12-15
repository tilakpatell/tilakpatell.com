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
// SEEN → { dim, lit } (magnitudes), band (a share)
// seenUniforms() → { uSeenDim, uSeenLit, uSeenBand }: the one pair of uniforms every sky material shares (the same
//   objects each call), set by setSeen
// setSeen({ dim, lit, band }) → the uniforms updated
// STOPS_PER_MAG → stops of light a magnitude (2.5 log2 10 over 2.5 ... 0.4 log2 10)
// SEEN_GLSL → GLSL: float seenMag() (dim + lit), float seenStops() (seenMag in stops of light),
//   float seenLit() (the light left at `lit`), float seenDiffuse() (the diffuse light's share: band × seenLit)

// (the owner's pick of the choices, 2026-12-15: "Left for sure", the Curve's sky as it is, B: the map's sky shows
// the Curve's count of bright points, 34 to 39 standing 32 of 255 over their floor in a square of empty sky, the
// band and the gas soft and faint at 0.6 of Astra's; docs/superpowers/evidence/sky-choices/)
export const SEEN = Object.freeze({ dim: 5.5, lit: 0, band: 1 });
export const STOPS_PER_MAG = 0.4 * Math.log2(10);

const uniforms = Object.freeze({ uSeenDim: { value: SEEN.dim }, uSeenLit: { value: SEEN.lit }, uSeenBand: { value: SEEN.band } });
export const seenUniforms = () => uniforms;
export function setSeen({ dim = uniforms.uSeenDim.value, lit = uniforms.uSeenLit.value, band = uniforms.uSeenBand.value } = {}) {
  uniforms.uSeenDim.value = dim;
  uniforms.uSeenLit.value = Math.max(0, lit);
  uniforms.uSeenBand.value = Math.max(0, band);
  return uniforms;
}

export const SEEN_GLSL = /* glsl */ `
uniform float uSeenDim;
uniform float uSeenLit;
uniform float uSeenBand;
float seenMag() { return uSeenDim + uSeenLit; }
float seenStops() { return seenMag() * ${STOPS_PER_MAG.toFixed(6)}; }
float seenLit() { return exp2(-uSeenLit * ${STOPS_PER_MAG.toFixed(6)}); }
float seenDiffuse() { return uSeenBand * seenLit(); }
`;

// (DEV: set from a page script, for a picture of each setting: scripts/sky-choices.mjs)
if (import.meta.env?.DEV && typeof window !== 'undefined') window.__skySeen = setSeen;
