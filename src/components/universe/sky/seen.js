// How much of the map's sky is seen: one pair of numbers every layer of it reads, so the
// stars, the galaxies, the band and the far specks are thinned and dimmed together.
//
// The owner, 2026-12-15: "too many stars and too much going on, it's not empty enough in the
// background"; "Look at Rick and Morty space and stars density and stuff I like it like that";
// "A little less in the curve and regular might be nice too". So the map's sky shows about as many
// points as the Curve's, drawn as Astra draws them, and fewer: about half the Curve's, counted in squares
// of empty sky with one counter (docs/superpowers/evidence/sky-choices/README.md).
//
// `dim` is the points' cut, in magnitudes: every point of light on the sky (a catalogue or a
// neighbour star, a live system's star, a far speck, a galaxy) is drawn as if it were `dim`
// magnitudes fainter, so the faint ones fall under the cut each draw keeps and are not drawn, the
// bright ones are where they are, a little fainter. The data are untouched. The band's diffuse light
// is not a point and keeps its level (Astra's faint band).
//
// `lit` is the exposure a sunlit thing in the frame sets, in magnitudes: a lens set for a lit hull
// sees the whole sky that much fainter, the band too, as a real photograph taken in space does
// (dark adapted it is 0). It adds to `dim` for the points.
//
// `band` is the band's own light and the regions' gas's, a share of Astra's (1).
//
// SEEN → { dim, lit } (magnitudes), band (a share)
// seenUniforms() → { uSeenDim, uSeenLit, uSeenBand }: the one pair of uniforms every sky material shares (the same
//   objects each call), set by setSeen
// setSeen({ dim, lit, band }) → the uniforms updated
// STOPS_PER_MAG → stops of light a magnitude (2.5 log2 10 over 2.5 ... 0.4 log2 10)
// SEEN_GLSL → GLSL: float seenMag() (dim + lit), float seenStops() (seenMag in stops of light),
//   float seenAmp(float k) (2^(-k seenMag): an amplitude law k stops a magnitude), float seenLit() (the
//   band's and gas's share of light at `lit`)

// (S1, the owner's pick of the choices, 2026-12-15, made emptier at his next look: "I don't like how many stars
// and how cluttered it is ... the less dense B Curve is better". About half the Curve's points counted in a square
// of empty sky, the band and the gas at 0.6 of Astra's; docs/superpowers/evidence/sky-choices/)
export const SEEN = Object.freeze({ dim: 2.25, lit: 0, band: 0.6 });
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
float seenAmp(float k) { return exp2(-k * seenMag()); }
float seenLit() { return exp2(-uSeenLit * ${STOPS_PER_MAG.toFixed(6)}); }
`;

// (DEV: set from a page script, for a picture of each setting: scripts/sky-choices.mjs)
if (import.meta.env?.DEV && typeof window !== 'undefined') window.__skySeen = setSeen;
