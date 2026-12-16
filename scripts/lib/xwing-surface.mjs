// How each texel of the X-wing's colour maps takes the light (scripts/xwing-layers.mjs). Pure.
//
//   surfaceOf(r, g, b, grime, wear) → { metalness, roughness }
//     r, g, b: the colour map's texel, sRGB 0–255
//     grime: how much darker than its neighbourhood (0 none … 1 much: soot, oil)
//     wear: how convex the hull is there (0 flat … 1 a sharp edge), from the baked normal
//   The pale hull paint, the red stripes and the grey-blue panels are paint
//   (dielectric, a satin); the exposed machinery (the brown and rust, the
//   mid greys of the engines' and the wells' insides) bare metal; the near
//   black, recesses. Worn edges and grime are rougher. Every value within
//   RANGE.
//
//   paintColour(rgba) → the median of the map's plain hull paint, linear
//     [r, g, b], for a part that has no map of its own (the nose)

export const RANGE = { metalness: [0, 0.85], roughness: [0.3, 0.92] };

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function kinds(r, g, b) {
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B);
  const sat = max > 0 ? (max - min) / max : 0;
  const lum = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  const recess = 1 - smooth(0.07, 0.15, max);
  const red = smooth(1.35, 1.7, R / Math.max(G, 0.02)) * smooth(1.3, 1.6, R / Math.max(B, 0.02)) * smooth(0.45, 0.6, max);
  const pale = smooth(0.42, 0.55, lum) * (1 - smooth(0.22, 0.32, sat));
  const steelBlue = smooth(1.02, 1.12, B / Math.max(R, 0.02)) * smooth(0.38, 0.48, lum);
  const paint = Math.max(red, pale, steelBlue) * (1 - recess);
  const metal = (1 - recess) * (1 - paint);
  return { recess, paint, metal, lum };
}

export function surfaceOf(r, g, b, grime = 0, wear = 0) {
  const { recess, paint, metal, lum } = kinds(r, g, b);
  const metalness = paint * 0.02 + metal * (0.55 + 0.3 * smooth(0.15, 0.45, lum)) + recess * 0.25;
  let roughness = paint * (0.45 + 0.25 * grime + 0.22 * wear) + metal * (0.42 + 0.3 * grime + 0.1 * wear) + recess * 0.88;
  roughness = Math.min(RANGE.roughness[1], Math.max(RANGE.roughness[0], roughness));
  return { metalness: Math.min(RANGE.metalness[1], Math.max(RANGE.metalness[0], metalness)), roughness };
}

const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

export function paintColour(rgba) {
  const picked = [[], [], []];
  for (let i = 0; i < rgba.length / 4; i += 7) {
    const [r, g, b] = [rgba[4 * i], rgba[4 * i + 1], rgba[4 * i + 2]];
    const k = kinds(r, g, b);
    if (k.paint > 0.9 && k.lum > 0.5 && Math.max(r, g, b) - Math.min(r, g, b) < 40) {
      picked[0].push(r);
      picked[1].push(g);
      picked[2].push(b);
    }
  }
  if (!picked[0].length) return [0.6, 0.6, 0.6];
  return picked.map((c) => {
    c.sort((a, b) => a - b);
    return +linear(c[c.length >> 1] / 255).toFixed(4);
  });
}
