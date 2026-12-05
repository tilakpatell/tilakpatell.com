// A student’s house in their robes. The students’ bodies are painted in one
// house’s trim (the scarf’s and the tie’s crimson and gold, the robe’s
// lining), so a Slytherin and the Slytherin table wore Gryffindor’s. Their
// picture is recoloured here, once a body and a house: a texel of the
// trim’s crimson takes the house’s first colour and one of its gold the
// second, each keeping its own light and shade (the texel’s brightness
// against the trim’s, so a fold stays a fold). Skin, hair and the robe’s
// black are left as they were: the trim is told from them by hue,
// saturation and value together (a face is as warm, but paler and duller;
// red hair is as saturated, but more orange). Pure: bytes in, bytes out.
//
//   HOUSES: { gryffindor, slytherin, ravenclaw, hufflepuff } → { first, second }: sRGB bytes
//   houseOf(name) → a house’s id, or null (anything else)
//   TRIM: { body → { gold } }: which bodies have a gold that can be told from their hair or robe
//   recolour(pixels, house, { gold }) → a new RGBA byte array (the same one back for Gryffindor)

export const HOUSES = Object.freeze({
  gryffindor: { first: [128, 22, 26], second: [214, 160, 52] },
  slytherin: { first: [26, 92, 52], second: [178, 184, 190] },
  ravenclaw: { first: [30, 52, 120], second: [168, 120, 70] },
  hufflepuff: { first: [222, 170, 34], second: [34, 30, 28] },
});

export const houseOf = (name) => (typeof name === 'string' && Object.hasOwn(HOUSES, name.toLowerCase()) ? name.toLowerCase() : null);

// (Harry’s scarf has gold stripes of its own, as warm as a face but far more saturated; Ron’s hair and
// Hermione’s brown jumper sit where a gold would)
export const TRIM = Object.freeze({ harry: { gold: true }, ron: { gold: false }, hermione: { gold: false } });

// the painted trim’s own colours, as the bodies have them (the mean of their texels, measured)
const CRIMSON_V = 0.36;
const GOLD_V = 0.62;

function hsv(r, g, b) {
  const mx = Math.max(r, g, b);
  const d = mx - Math.min(r, g, b);
  if (d <= 0) return [0, 0, mx];
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  if (h > 180) h -= 360;
  if (h <= -180) h += 360;
  return [h, d / mx, mx];
}

// which trim a texel is: 1 crimson, 2 gold, 0 neither
export function trimOf(r, g, b, { gold = true } = {}) {
  const [h, s, v] = hsv(r / 255, g / 255, b / 255);
  if (h >= -16 && h <= 9 && s >= 0.6 && v >= 0.08 && v <= 0.62) return 1;
  if (gold && h >= 16 && h <= 52 && s >= 0.62 && v >= 0.35 && v <= 0.92) return 2;
  return 0;
}

export function recolour(pixels, house, { gold = true } = {}) {
  const to = HOUSES[houseOf(house)];
  if (!to || houseOf(house) === 'gryffindor') return pixels;
  const out = new Uint8ClampedArray(pixels);
  for (let i = 0; i < out.length; i += 4) {
    const r = out[i];
    const g = out[i + 1];
    const b = out[i + 2];
    const k = trimOf(r, g, b, { gold });
    if (!k) continue;
    // (its brightness against the trim’s own, laid on the house’s colour)
    const v = Math.max(r, g, b) / 255;
    const c = k === 1 ? to.first : to.second;
    const shade = Math.min(2.2, v / (k === 1 ? CRIMSON_V : GOLD_V));
    out[i] = c[0] * shade;
    out[i + 1] = c[1] * shade;
    out[i + 2] = c[2] * shade;
  }
  return out;
}
