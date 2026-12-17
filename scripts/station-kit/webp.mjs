// Cuts a surface's maps into the kit's WebP sizes.
//
//   node scripts/station-kit/webp.mjs <out dir> <name> <map png>… [--sizes 8192,4096,2048,1024]
//
// Each map's kind comes from its file name (color, normal, roughness,
// metalness, ao, height, tone…). Colour is lossy at quality 92; every other
// map is lossless, since a data map must not be smeared by the encoder. No
// ICC profile and no other metadata is written (sharp drops them unless asked).
// A normal map is renormalised after each cut, since averaging unit vectors
// shortens them. Out: <out dir>/<name>.<kind>.<size>.webp, plus a line each
// with its bytes and sha256.
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

sharp.concurrency(4);
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const sizes = opt('--sizes', '8192,4096,2048,1024').split(',').map(Number);
const [outDir, name, ...maps] = args;
if (!outDir || !name || !maps.length) { console.error('usage: webp.mjs <out dir> <name> <map png>… [--sizes …]'); process.exit(2); }
mkdirSync(outDir, { recursive: true });

const KINDS = ['color', 'normal', 'roughness', 'metalness', 'ao', 'height', 'tone', 'orm', 'opacity', 'emission'];
const kindOf = (p) => KINDS.find((k) => basename(p).toLowerCase().includes(k)) ?? basename(p).replace(/\.\w+$/, '');
const label = (s) => (s >= 1024 ? `${s / 1024}k` : `${s}`);

async function cut(src, kind, size) {
  const meta = await sharp(src).metadata();
  if (size > meta.width) return null;                   // never scaled up
  let img = sharp(src).resize(size, size, { kernel: 'lanczos3' });
  if (kind === 'normal') {
    const { data, info } = await img.removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const ch = info.channels, n = info.width * info.height;
    const out = Buffer.alloc(n * 3);
    for (let i = 0; i < n; i++) {
      const x = data[i * ch] / 127.5 - 1, y = data[i * ch + 1] / 127.5 - 1, z = data[i * ch + 2] / 127.5 - 1;
      const l = Math.hypot(x, y, z) || 1;
      out[i * 3] = Math.round((x / l + 1) * 127.5);
      out[i * 3 + 1] = Math.round((y / l + 1) * 127.5);
      out[i * 3 + 2] = Math.round((z / l + 1) * 127.5);
    }
    img = sharp(out, { raw: { width: info.width, height: info.height, channels: 3 } });
  }
  const color = kind === 'color' || kind === 'emission';
  img = img.toColourspace(meta.channels === 1 || ['roughness', 'metalness', 'ao', 'height'].includes(kind) ? 'b-w' : 'srgb');
  const file = join(outDir, `${name}.${kind}.${label(size)}.webp`);
  await img.webp(color ? { quality: 92, effort: 6, smartSubsample: true } : { lossless: true, effort: 6 }).toFile(file);
  const bytes = readFileSync(file);
  return { file, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
}

for (const src of maps) {
  const kind = kindOf(src);
  for (const s of sizes) {
    const r = await cut(src, kind, s);
    if (r) console.log(`${r.file}\t${r.bytes}\t${r.sha256}`);
  }
}
