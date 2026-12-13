// Fetches the scanned surfaces the secret world's museum, its terraces and its
// gate are built of and saves them, ready for the web, under
// public/dickansh/tex/. All are Poly Haven's and CC0 (https://polyhaven.com/license); public/cc0/README.md keeps
// the credit anyway.
//
//   tex/<name>/{color,normal,arm}.webp     1K (the velvet 512: it covers a
//                                          pedestal's top, a metre across)
//   tex/<name>/{color,normal,arm}-sm.webp  half that a side, for phones
//
// `arm` is ambient occlusion (R), roughness (G), metalness (B); the normal
// map is OpenGL's. Run with `node scripts/dickansh-textures.mjs`; behind a
// proxy, set NODE_USE_ENV_PROXY=1 so Node's fetch uses it. The output is
// committed, so the site never asks Poly Haven for anything.

import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'dickansh', 'tex');
const UA = { 'User-Agent': 'cc0-texture-fetch' };

// name in the world → [Poly Haven id, pixels a side, which maps]
export const SETS = {
  // the island's floor (its slabs, stained dark) and the plinths' stone
  slab: ['marble_01', 1024, ['color', 'normal', 'arm']],
  // the cloth each exhibit stands on: only its nap, the colour is the world's own red
  velvet: ['velour_velvet', 512, ['normal', 'arm']],
  // the terraces under the rim (src/components/dickansh/scans.js), each in
  // place of a picture painted on a canvas: the net centre's cabins, desk and
  // counter (plywood), its floor (marble chips set in squares) and its awning
  // (galvanised sheet, weathered); the picture hall's carpet (only its pile:
  // the colour is the hall's wine red)
  plywood: ['plywood', 1024, ['color', 'normal', 'arm']],
  mosaic: ['marble_mosaic_tiles', 1024, ['color', 'normal', 'arm']],
  tin: ['worn_corrugated_iron', 1024, ['color', 'normal', 'arm']],
  carpet: ['dirty_carpet', 1024, ['normal', 'arm']],
  // the towel area's floor: a roadside stall's cement, stained and worn
  cement: ['concrete_floor_02', 1024, ['color', 'normal', 'arm']],
  // the gate: the laterite beyond the courtyard
  sand: ['red_sand', 1024, ['color', 'normal', 'arm']],
};
const SOURCE = { color: 'Diffuse', normal: 'nor_gl', arm: 'arm' };

async function get(url, as = 'json') {
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch(url, { headers: UA, redirect: 'follow' });
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      return as === 'json' ? await res.json() : Buffer.from(await res.arrayBuffer());
    } catch (e) {
      if (i === 3) throw e;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
    }
  }
  return null;
}

// (`node scripts/dickansh-textures.mjs plywood tin` fetches only those)
const only = process.argv.slice(2);
for (const [name, [id, size, maps]] of Object.entries(SETS)) {
  if (only.length && !only.includes(name)) continue;
  const files = await get(`https://api.polyhaven.com/files/${id}`);
  const dir = join(OUT, name);
  await mkdir(dir, { recursive: true });
  for (const map of maps) {
    const from = files[SOURCE[map]]?.['1k'];
    const raw = await get(from?.jpg?.url ?? from?.png?.url, 'buffer');
    for (const [suffix, side] of [['', size], ['-sm', size / 2]]) await sharp(raw).resize(side, side, { fit: 'fill' }).webp({ quality: map === 'color' ? 80 : 78, effort: 6 }).toFile(join(dir, `${map}${suffix}.webp`));
  }
  console.log(`${name}: ${id}, ${maps.join(', ')}`);
}
