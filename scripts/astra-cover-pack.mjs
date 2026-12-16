// A sourced PBR set packed into the two maps one layer of Astra's ground
// cover reads (src/astra/cover.js, a world's `materials`): the shape of
// Astra's own six under public/astra/cover/.
//
//   node scripts/astra-cover-pack.mjs --color c.png --height h.png --normal n.png --roughness r.png --out public/astra/named/tatooine/dune [--size 2048] [--directx]
//
//   <out>.webp    colour as the scan has it (sRGB), the height in alpha (0 the hollows, 255 the tops)
//   <out>_n.webp  the normal's x and y in red and green (OpenGL's y up; --directx turns a y-down map over),
//                 roughness in blue, as Astra's own six hold it and its shading reads it (until 2026-12-16
//                 this wrote 1 less the roughness, so a matte scan was drawn glossy and ice dull)
//
// A set with no height map takes mid-height (the layer then joins its
// neighbours by weight alone); one with no roughness map takes a matte 0.8.
// The source's author, licence and native size go in the world's credits,
// not here: this only packs.
import sharp from 'sharp';

/** The two maps' raw pixels from a set's raw planes, all `size` square: colour RGB, height, normal RGB and roughness (1 channel each where single). */
export function pack({ size, color, height, normal, roughness, directx = false }) {
  const n = size * size;
  const a = new Uint8Array(4 * n), b = new Uint8Array(3 * n);
  for (let i = 0; i < n; i++) {
    a[4 * i] = color[3 * i]; a[4 * i + 1] = color[3 * i + 1]; a[4 * i + 2] = color[3 * i + 2];
    a[4 * i + 3] = height ? height[i] : 128;
    b[3 * i] = normal ? normal[3 * i] : 128;
    b[3 * i + 1] = normal ? (directx ? 255 - normal[3 * i + 1] : normal[3 * i + 1]) : 128;
    b[3 * i + 2] = roughness ? roughness[i] : 204;
  }
  return { colour: a, surface: b };
}

const plane = async (file, size, channels) => {
  if (!file) return null;
  let img = sharp(file).resize(size, size, { fit: 'fill', kernel: 'lanczos3' }).removeAlpha();
  img = channels === 1 ? img.greyscale().toColourspace('b-w') : img.toColourspace('srgb');
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  if (info.channels !== channels) throw new Error(`${file}: ${info.channels} channels where ${channels} were wanted`);
  return data;
};

async function main() {
  const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
  const out = arg('out'), size = Number(arg('size') ?? 2048);
  if (!arg('color') || !out) throw new Error('usage: node scripts/astra-cover-pack.mjs --color c.png [--height h.png] [--normal n.png] [--roughness r.png] --out <path without extension> [--size 2048] [--directx]');
  const p = pack({ size, color: await plane(arg('color'), size, 3), height: await plane(arg('height'), size, 1), normal: await plane(arg('normal'), size, 3), roughness: await plane(arg('roughness'), size, 1), directx: process.argv.includes('--directx') });
  await sharp(p.colour, { raw: { width: size, height: size, channels: 4 } }).webp({ quality: 92, alphaQuality: 95 }).toFile(`${out}.webp`);
  await sharp(p.surface, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: 92 }).toFile(`${out}_n.webp`);
  console.log(`${out}.webp, ${out}_n.webp at ${size} x ${size}`);
}

if (!process.env.VITEST) await main();
