// Roughness for the fandom planets whose bakers made none, derived from the
// colour map each already has (the high-definition audit, 2026-12-13): a
// world wears one value everywhere without it, so its light lies on it like
// paint. 1024 × 512 greyscale WebP (three reads a roughness map’s green),
// worn at every level from 1024 down (one file: a roughness this soft has
// nothing a finer copy would add):
//
//   music-rough       the Banarasi silk’s bands matte (0.95), its gold zari
//                     threads a satin sheen (down to 0.42): a gas giant does
//                     not glint, but its gold catches the sun
//   transformers-rough  Cybertron’s plating polished where it is bright and
//                     grey (0.34 to 0.6), the Sea of Rust and the war’s
//                     scorch rough (0.88), the chasms between (0.7)
//
//   node scripts/planets/rough.mjs        reads public/textures/universe/<name>.webp
//
// The bytes each comes to are in the architecture’s planets entry.
import path from 'node:path';
import sharp from 'sharp';

const DIR = path.join(path.dirname(new URL(import.meta.url).pathname), '../../public/textures/universe');
const W = 1024;
const H = 512;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// hue (degrees), saturation and lightness of an sRGB texel, each 0 to 1 but hue
function hsl(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d < 1e-6) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}

const RULES = {
  // gold: a warm yellow hue, saturated and bright
  music: ([h, s, l]) => 0.95 - 0.53 * smooth(30, 42, h) * (1 - smooth(56, 66, h)) * smooth(0.45, 0.7, s) * smooth(0.45, 0.62, l),
  transformers: ([h, s, l]) => {
    const rust = smooth(0.25, 0.45, s) * smooth(5, 15, h) * (1 - smooth(38, 50, h));
    const steel = 0.6 - 0.26 * smooth(0.25, 0.65, l);
    const chasm = 1 - smooth(0.08, 0.2, l);
    return clamp(steel + (0.7 - steel) * chasm + (0.88 - steel) * rust);
  },
};

for (const [name, rule] of Object.entries(RULES)) {
  const { data } = await sharp(path.join(DIR, `${name}.webp`)).resize(W, H, { kernel: 'lanczos3' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(W * H);
  for (let i = 0; i < W * H; i++) out[i] = Math.round(255 * rule(hsl(data[i * 3] / 255, data[i * 3 + 1] / 255, data[i * 3 + 2] / 255)));
  const file = path.join(DIR, `${name}-rough.webp`);
  const info = await sharp(out, { raw: { width: W, height: H, channels: 1 } }).webp({ quality: 72 }).toFile(file);
  console.log(`${name}-rough.webp ${W}×${H} ${info.size} bytes`);
}
