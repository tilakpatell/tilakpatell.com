// The soils a generated planet's flat ground wears in its flight (/fly): scanned
// CC0 materials from Poly Haven, a colour map and an OpenGL normal map each,
// at 4,096 px (Ultra) and 2,048 px (High), under public/astra/soil/. The
// flight's shader reads the colour as reflectance against the scan's own mean
// (the planet's palette stays its albedo) and the normal as relief
// (src/components/expanse/flight/astraStone.js). The output is committed: the
// site never calls Poly Haven at runtime. Every source is CC0
// (https://polyhaven.com/license); docs/assets/flight-soils.md credits them.
//
//   NODE_USE_ENV_PROXY=1 node scripts/flight-soils.mjs [name …]
//
// Prints each file's size in bytes: the transfer a visit pays for it.

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'astra', 'soil');

// name in the flight → Poly Haven id, and the metres its tile is across
export const SOILS = {
  sand: { id: 'sand_01', metres: 1.5 },
  snow: { id: 'snow_02', metres: 2 },
  gravel: { id: 'gravelly_sand', metres: 2.48 },
};
// the sizes kept: the file's suffix and its side
export const SIZES = { '': 4096, '-2k': 2048 };

const url = (id, map) => `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/${id}/${id}_${map}_4k.jpg`;

async function fetched(id, map) {
  const res = await fetch(url(id, map));
  if (!res.ok) throw new Error(`${id} ${map}: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function main() {
  const asked = process.argv.slice(2);
  const names = asked.length ? asked : Object.keys(SOILS);
  await mkdir(OUT, { recursive: true });
  for (const name of names) {
    const soil = SOILS[name];
    if (!soil) throw new Error(`no soil called ${name}`);
    const [colour, normal] = await Promise.all([fetched(soil.id, 'diff'), fetched(soil.id, 'nor_gl')]);
    for (const [suffix, side] of Object.entries(SIZES)) {
      // (the colour's bytes as they are, sRGB: the shader divides by the scan's mean; the normal at a
      // higher quality, a lossy normal map's blocks show in a grazing light)
      const files = [
        [`${name}${suffix}.webp`, await sharp(colour).resize(side, side).webp({ quality: 82, effort: 5 }).toBuffer()],
        [`${name}-normal${suffix}.webp`, await sharp(normal).resize(side, side).webp({ quality: 90, effort: 5 }).toBuffer()],
      ];
      for (const [file, bytes] of files) {
        await writeFile(join(OUT, file), bytes);
        console.log(`${file} ${bytes.length}`);
      }
    }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
