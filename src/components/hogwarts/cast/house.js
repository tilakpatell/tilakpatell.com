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
//   TRIM: { body → { gold, goldFrom? } }: which bodies have a gold that can be told from their hair or robe
//     goldFrom: the least hue (°) of that body's gold, where its hair is as warm and as bright below it;
//     goldV: the least value of its gold, where a darker brown (hair, skin in shade) shares its hue;
//     goldS: the least saturation of its gold, where a brown skin's highlights share its hue and value
//   recolour(pixels, house, { gold, width, keep }) → a new RGBA byte array (the same one back for Gryffindor)
//     width: the picture's, in texels; given it, the crest on the chest is dyed too (crestOf)
//     keep: a mask, 1 a texel never dyed: the hair (cloth.js's headOf), which an auburn head paints in the gold's hues
//   crestOf(pixels, width) → a mask, 1 a texel of the painted crest
//
// The crest is the house's lion in orange and gold, and its texels are as
// warm as a face's shading: by colour alone it can't be told from the
// edges of the skin's islands in the picture. But a crest sits on the black
// of the robe, never against skin; so a warm, saturated texel with no skin
// within a few texels of it is the crest's (or a stripe's), and takes the
// house's second colour.

export const HOUSES = Object.freeze({
  gryffindor: { first: [128, 22, 26], second: [214, 160, 52] },
  slytherin: { first: [26, 92, 52], second: [178, 184, 190] },
  ravenclaw: { first: [30, 52, 120], second: [168, 120, 70] },
  hufflepuff: { first: [222, 170, 34], second: [34, 30, 28] },
});

export const houseOf = (name) => (typeof name === 'string' && Object.hasOwn(HOUSES, name.toLowerCase()) ? name.toLowerCase() : null);

// (Harry’s scarf has gold stripes of its own, as warm as a face but far more saturated; Ron’s hair and
// Hermione’s brown jumper sit where a gold would)
// (the school's six, made from words, were asked for crimson-and-gold stripes and nothing else as warm and
// saturated: each one's gold is told by the dye sheet, docs/superpowers/evidence/hogwarts/README.md)
const SIX = ['student-a', 'student-b', 'student-c', 'student-d', 'student-e', 'student-f'];
// (student-d's auburn hair is painted at 24° to 32°, its stripes' gold at 34° and over; student-e's brown skin
// under 36° and student-f's brown hair at 16° to 28° and darker than their gold: measured on their pictures)
export const TRIM = Object.freeze({ harry: { gold: true }, ron: { gold: false }, hermione: { gold: false }, ...Object.fromEntries(SIX.map((b) => [b, { gold: true }])), 'student-d': { gold: true, goldFrom: 34 }, 'student-e': { gold: true, goldFrom: 36, goldV: 0.6 }, 'student-f': { gold: true, goldFrom: 26, goldV: 0.6 } });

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
export function trimOf(r, g, b, { gold = true, goldFrom = 16, goldV = 0.35, goldS = 0.62 } = {}) {
  const [h, s, v] = hsv(r / 255, g / 255, b / 255);
  if (h >= -16 && h <= 9 && s >= 0.6 && v >= 0.08 && v <= 0.62) return 1;
  if (gold && h >= goldFrom && h <= 52 && s >= goldS && v >= goldV && v <= 0.92) return 2;
  return 0;
}

const SKIN_GAP = 3; // texels: how near skin a warm texel may be and still be the crest's

const skinOf = (h, s, v) => h >= 5 && h <= 25 && s >= 0.25 && s < 0.6 && v >= 0.55;
const warmOf = (h, s, v) => h >= 16 && h <= 50 && s >= 0.45 && v >= 0.3;

export function crestOf(pixels, width) {
  return nearSkin(pixels, width, warmOf).hit;
}

// which texels of a kind (`want`) have no skin within SKIN_GAP texels, and which texels at all are that clear
function nearSkin(pixels, width, want) {
  const n = Math.floor(pixels.length / 4);
  const height = Math.floor(n / width);
  const skin = new Uint8Array(n);
  const warm = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    const [h, s, v] = hsv(pixels[p * 4] / 255, pixels[p * 4 + 1] / 255, pixels[p * 4 + 2] / 255);
    const hh = h < 0 ? h + 360 : h;
    if (skinOf(hh, s, v)) skin[p] = 1;
    else if (want(hh, s, v)) warm[p] = 1;
  }
  const hit = new Uint8Array(n);
  const clearOf = new Uint8Array(n);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      if (skin[p]) continue;
      let clear = true;
      for (let dy = -SKIN_GAP; dy <= SKIN_GAP && clear; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) continue;
        for (let dx = -SKIN_GAP; dx <= SKIN_GAP; dx++) {
          const xx = x + dx;
          if (xx >= 0 && xx < width && skin[yy * width + xx]) {
            clear = false;
            break;
          }
        }
      }
      if (!clear) continue;
      clearOf[p] = 1;
      if (warm[p]) hit[p] = 1;
    }
  return { hit, clear: clearOf };
}

export function recolour(pixels, house, { gold = true, goldFrom = 16, goldV = 0.35, goldS = 0.62, width = 0, keep = null } = {}) {
  const to = HOUSES[houseOf(house)];
  if (!to || houseOf(house) === 'gryffindor') return pixels;
  const out = new Uint8ClampedArray(pixels);
  // (given the picture's width: the crest found, and the trim dyed only where no skin is near, so a face's
  // edge, where the paint between islands runs dark red and orange, stays a face's)
  const near = width > 0 ? nearSkin(pixels, width, gold ? (h, s, v) => h >= goldFrom && v >= goldV && s >= goldS && warmOf(h, s, v) : () => false) : null;
  for (let i = 0; i < out.length; i += 4) {
    const r = out[i];
    const g = out[i + 1];
    const b = out[i + 2];
    if (keep?.[i / 4]) continue;
    let k = trimOf(r, g, b, { gold, goldFrom, goldV, goldS });
    if (near && k && !near.clear[i / 4]) k = 0;
    if (!k && near?.hit[i / 4]) k = 2;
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

// The same trim, told in the light's own (linear) values, for a shader that
// dyes a crowd's seats by their house (crowd.js): a texel is the crimson when
// its red stands far over its green and blue (a face's red is not half so
// far over, and red hair's green is twice the crimson's share). And crimson
// is a red with as much blue in it as green, where red hair, in its darkest
// shades as red as the trim, is an orange: far more green than blue. The
// house's first colour is laid on it in proportion to the texel's red.
export const CRIMSON_LINEAR = Object.freeze({ red: 0.11, green: 0.08, blue: 0.12, cool: 0.45, least: 0.004 });
export const crimsonLinear = (r, g, b) => r > CRIMSON_LINEAR.least && g < r * CRIMSON_LINEAR.green && b < r * CRIMSON_LINEAR.blue && b > g * CRIMSON_LINEAR.cool;
const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
// a house's first colour in linear values, or null (Gryffindor's own is painted, and anything else isn't a house)
export function trimLinear(house) {
  const h = houseOf(house);
  if (!h || h === 'gryffindor') return null;
  return HOUSES[h].first.map((c) => toLinear(c / 255));
}

// Both of a house's colours in linear values, { first, second }, or null (Gryffindor's own is painted): a
// crowd's seat dyes the gold as well as the crimson, so a Slytherin table reads green and silver and not
// green and gold (crowd.js).
export function trimPairLinear(house) {
  const h = houseOf(house);
  if (!h || h === 'gryffindor') return null;
  return { first: HOUSES[h].first.map((c) => toLinear(c / 255)), second: HOUSES[h].second.map((c) => toLinear(c / 255)) };
}

// A crowd seat's dye of one texel, as its shader does it (pure, for the tests): linear in, linear out. The
// crimson as crimsonLinear tells it takes the first colour; the gold, told as trimOf tells it in the
// picture's own (sRGB) values with the body's floors (TRIM), takes the second, each at its own shade.
const toSrgb = (c) => Math.max(0, c) ** (1 / 2.2);
export function seatDye([r, g, b], pair, { gold = true, goldFrom = 16, goldV = 0.35, goldS = 0.62 } = {}) {
  if (!pair) return [r, g, b];
  if (crimsonLinear(r, g, b)) return pair.first.map((c) => c * Math.min(2.2, r / CRIMSON_LINEAR.red));
  const [sr, sg, sb] = [r, g, b].map(toSrgb);
  const mx = Math.max(sr, sg, sb);
  const d = mx - Math.min(sr, sg, sb);
  const h = d > 0 ? (60 * (sg - sb)) / d : 0;
  const isGold = gold && sr >= sg && sr >= sb && d > 0 && h >= goldFrom && h <= 52 && d / mx >= goldS && mx >= goldV && mx <= 0.92;
  if (!isGold) return [r, g, b];
  const shade = Math.min(2.2, mx / GOLD_V) ** 2.2;
  return pair.second.map((c) => c * shade);
}
export const GOLD_SHADE = GOLD_V;