// The city's light, as rules: how much sky a street sees, how many windows are
// lit at an hour, and what a pattern becomes when it falls under a pixel.

// The share of the sky seen from the middle of the floor of a long canyon of
// height H between walls W apart: cos(atan(2H / W)). 1 on open ground, 0.45
// when as deep as wide, a tenth at five deep (proofs/Proofs/CityCanyon.lean).
export const skyShare = (height, width) => (height <= 0 ? 1 : width / Math.hypot(width, 2 * height));

// What a wall sees at height z in a long canyon W wide whose facing wall stands
// H high: the shares of sky (with whatever lies past a lower facing roof), of
// ground and of the facing wall. Each is half the difference of the sines of
// the angles that bound it, so the three sum to 1; a wall sees more sky the
// higher it is, and no facing wall on open ground (proofs/Proofs/CityWall.lean).
// shade.js's csWallView is the same in GLSL.
export function wallView(z, H, W) {
  const rise = (x) => x / Math.hypot(W, x), top = rise(H - z), foot = rise(-z);
  return { sky: (1 - top) / 2, ground: (1 + foot) / 2, wall: (top - foot) / 2 };
}

// A street needs its lamps at noon once it sees less than this share of sky.
export const LAMP_LIT_SHARE = 0.1;

// The share of windows lit at a local hour (0..24). Homes: dark by day, two in
// five at 20:30 (a lit city is mostly dark windows), a few through the night. Offices: lit through the working day and the
// evening, cleaners' floors after. Both are smooth and never 0 or 1.
const bump = (h, centre, width) => { const d = Math.abs(((h - centre + 36) % 24) - 12); return Math.exp(-(d * d) / (2 * width * width)); };
export function litShare(hour, homes) {
  const h = ((hour % 24) + 24) % 24;
  return homes
    ? 0.03 + 0.38 * bump(h, 20.5, 2.6) + 0.08 * bump(h, 6.8, 1.1)
    : 0.06 + 0.36 * bump(h, 17.5, 3.4) + 0.14 * bump(h, 9, 2.5);
}

// A pattern and its mean, blended by how much of a period a pixel covers
// (0: the pattern, sharp; 1: its mean). Because the weight does not depend on
// the pattern, the blend's mean over a period is the pattern's own mean for
// every weight: a far tower keeps its light (proofs/Proofs/CityMean.lean).
export const filtered = (pattern, mean, weight) => pattern + (mean - pattern) * Math.min(1, Math.max(0, weight));

// The weight for a pixel that covers `periods` of the pattern.
export const filterWeight = (periods) => { const x = Math.min(1, Math.max(0, (periods - 0.25) / 0.5)); return x * x * (3 - 2 * x); };

// A lamp's colour in linear Rec. 709, by era: old sectors burn sodium, new ones
// white LED, with mercury's blue-green in between.
export const LAMPS = Object.freeze({
  sodium: [1, 0.56, 0.16],
  mercury: [0.62, 0.92, 0.86],
  led: [1, 0.88, 0.74],
});
export const lampOf = (age, h) => (h < age * 0.75 ? 'sodium' : h < age * 0.75 + 0.12 ? 'mercury' : 'led');
