// How a far body shows: one law for every body at every range, hand-made
// or generated, so nothing in the distance is drawn bigger or brighter than
// its size and its light make it (the owner, 2026-12-14: “I dont like how
// we can see our custom planets in the distance too”). Pure numbers, no
// three.js; APPARENT_GLSL is the same sums for a shader.
//
// Size: the angle a body truly covers, 2 atan(r / d), in the pixels of the
// lens in use. No least size. Light: its surface brightness times the
// pixels it truly covers, so it falls with the square of how far it is by
// no rule of its own. While it is resolved it is a disc of that size; as it
// falls under a few pixels the disc hands over to a point carrying the same
// light (Astra's hand-over, its companions.js: wholly a point by 0.68
// pixels, wholly a disc from 5.2), and only the camera's point spread is
// ever enlarged, never the body. A point fainter than the cut is not drawn
// at all.
//
// APPARENT → the numbers: hand [point by, disc from] (pixels across), least (the smallest disc drawn), cut (the faintest peak drawn, Astra's 0.007, on every level:
//   which points exist is not a level's to change), sun (a photosphere's surface brightness), body (a lit body's, by its tone, phase and light),
//   peak { body, sun } (the most a point's middle is: Astra's 3.15 for reflected light, 12 for a sun, into the
//   bloom), wing [least, gain] (a point's sprite radius in pixels: least + gain √min(peak, peak.body), Astra's),
//   spread (the pixels a point's light is summed over: the least sprite's two Gaussians, lib/three/starLook.js)
// pxPerRadian(p11, height) → pixels a radian at the middle of the frame (p11: projectionMatrix[1][1]; height in the
//   pixels wanted, CSS or drawn)
// apparentPx(r, d, perRadian) → pixels across, its true angle
// phaseOf(cosine) → the lit share of a sphere's face seen at that cosine between the way to its light and the way
//   to the eye (1 full, 0 new: Lambert's, as Astra's phaseFraction)
// discWeight(px), pointWeight(px) → how much disc and how much point (they sum to 1)
// fluxOf(brightness, px) → its light summed over its face: brightness × π/4 × px²
// peakOf(flux, most = APPARENT.peak.body) → a point's middle carrying that light, capped
// pointAcross(peak) → the point's sprite, pixels across
// apparentOf({ r, d, perRadian, brightness, most, solo }) → { px, disc, point, flux, peak, across, shown }: `point`
//   the peak the point is drawn at (its share of the hand-over taken; whole when `solo`, no disc being drawn for
//   it), `shown` whether anything of it is drawn

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export const APPARENT = Object.freeze({
  hand: Object.freeze([0.68, 5.2]),
  least: 0.46,
  cut: 0.007,
  sun: 40,
  body: 0.8,
  peak: Object.freeze({ body: 3.15, sun: 12 }),
  wing: Object.freeze([4.7, 3.1]),
  // (the least sprite is 9.4 pixels across; its two Gaussians sum to π × 9.4² × (1/100 + 0.13/22))
  spread: Math.PI * 9.4 * 9.4 * (1 / 100 + 0.13 / 22),
});

// A flight system’s radii are enlarged against the gaps between systems.
// Ease back to sky scale over one more approach distance. At 1/96 even a
// 220-unit star 16,000 away is a point through the 34° lens at 1080p.
// This is a projected radius only. No orbit, collision or light moves.
export function skyRadius(r, d, near, scale = 1 / 96) {
  const k = 1 - smooth(near, 2 * near, d);
  return r * (scale + (1 - scale) * k);
}

export const pxPerRadian = (p11, height) => (p11 * height) / 2;
export const apparentPx = (r, d, perRadian) => 2 * Math.atan(r / Math.max(d, 1e-9)) * perRadian;
export function phaseOf(cosine) {
  const a = Math.acos(Math.max(-1, Math.min(1, cosine)));
  return clamp01((Math.sin(a) + (Math.PI - a) * Math.cos(a)) / Math.PI);
}
export const discWeight = (px) => smooth(APPARENT.hand[0], APPARENT.hand[1], px);
export const pointWeight = (px) => 1 - discWeight(px);
export const fluxOf = (brightness, px) => brightness * (Math.PI / 4) * px * px;
export const peakOf = (flux, most = APPARENT.peak.body) => Math.min(most, Math.max(0, flux) / APPARENT.spread);
export const pointAcross = (peak) => 2 * (APPARENT.wing[0] + APPARENT.wing[1] * Math.sqrt(Math.min(Math.max(peak, 0), APPARENT.peak.body)));

export function apparentOf({ r, d, perRadian, brightness, most = APPARENT.peak.body, solo = false }) {
  const px = apparentPx(r, d, perRadian);
  const disc = solo ? 0 : discWeight(px);
  const flux = fluxOf(brightness, px);
  const peak = peakOf(flux, most);
  const point = peak * (1 - disc);
  const seen = point >= APPARENT.cut;
  // (Astra's: a body is passed over only when it is under 0.46 of a pixel and its point under the cut)
  return { px, disc, point: seen ? point : 0, flux, peak, across: pointAcross(peak), shown: seen || (!solo && px >= APPARENT.least) };
}

const f = (n) => (Number.isInteger(n) ? `${n}.0` : `${n}`);
// float apparentDisc(float px): discWeight, for a shader that is handed a body's true pixels
export const APPARENT_GLSL = /* glsl */ `
float apparentDisc(float px) { return smoothstep(${f(APPARENT.hand[0])}, ${f(APPARENT.hand[1])}, px); }`;
