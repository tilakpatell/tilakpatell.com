// Colour as plain numbers, for code that works out light without three.js
// (the universe map's lights, its palette, its worlds' tones and its
// landings' daylight, the sky's stars and gas, the night side's tint, a
// world's own light, the flight's ground, flora and orbit map, the
// cockpit's exposure, stone's fill, a kit map's mean, the worlds' air
// and the space light's sky and probes): one copy of the sRGB curve and
// of the luminance, where each kept its own. No imports, so a worker and
// Node take it as it is.
//
// toLinear(v) → a channel, 0 … 1 in sRGB, as linear light (IEC 61966-2-1)
// toSrgb(v) → a channel of linear light, 0 … 1, in sRGB
// LINEAR[b] → an sRGB byte, 0 … 255, as linear light (toLinear's, made once; read, never written)
// byteOf(v) → a channel of linear light as an sRGB byte, clamped to 0 … 255
// linearOf('#rrggbb') → linear [r, g, b] (the '#' may be left off)
// luma([r, g, b]) → its luminance (Rec. 709's weights, on linear light)

export const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

// (typed, so the per-texel loops that read it stay on unboxed numbers)
export const LINEAR = Float64Array.from({ length: 256 }, (_, b) => toLinear(b / 255));
export const byteOf = (v) => Math.round(Math.min(1, Math.max(0, toSrgb(Math.min(1, Math.max(0, v))))) * 255);

export function linearOf(hex) {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  return [toLinear(((n >> 16) & 255) / 255), toLinear(((n >> 8) & 255) / 255), toLinear((n & 255) / 255)];
}

export const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
