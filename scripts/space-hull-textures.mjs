// The plating every built thing in space wears (src/lib/three/hull/): tiled
// PBR sets from ambientCG's scans and authored materials, all CC0, each at
// its native 4,096 for High and Ultra, 2,048 for Mid and 1,024 for Low, as
// KTX2 (scripts/ktx2.mjs's encoder), so a 4K map is 21 MB on the chip with its
// mipmaps where the RGBA of a WebP would be 85. The plating and the worn
// plate, whose seams and scratches are seen close, are UASTC; the dark steel
// and the rock, all grain, are ETC1S (`etc1s`): a fifth of the download and
// half the chip's memory, their loss lost in the grain.
//
//   plating  baked here      panels of many sizes with recessed seams, hatches, louvres and rivet
//                            rows (scripts/lib/platesBake.mjs's height field, drawn at 4,096),
//                            under MetalPlates014's scratches and smudges: a hull's skin
//   worn     MetalPlates014  big scratched plates: trim, decks, a used hull
//   dark     Metal046A       dark pitted steel: trusses, machinery, undersides
//   rust     MetalPlates013  plates run with rust: the weathered stations, wrecks (ETC1S: grain)
//   rock     Rock030         craggy stone: the rock a station is built on (its colour and normal alone)
//   fabric   Fabric061       an upholstery weave (ETC1S)  } the Curve Rift's junk
//   wood     Wood049         varnished grain (ETC1S)      } (portalSpillMaterials.js),
//   composite Plastic010     scratched moulded plastic    } beside worn and dark
//
// A set is three pictures a size: <set>-color (sRGB; made a detail map, its
// mean raised to DETAIL_MEAN and its hue mostly taken out, so a part's own
// paint shows through it: `keep` leaves a set's colour as it came, `soften`
// draws its tones that far toward their mean, where panels a tone each read
// as a chequer from far off),
// <set>-normal (OpenGL, +y up) and <set>-arm packed as three's maps read it
// (red the occlusion, 1 where the set has none; green the roughness; blue the
// metalness, 0 where it has none). Stored bottom row first, as three's UVs want a KTX2.
//
//   NODE_USE_ENV_PROXY=1 node scripts/space-hull-textures.mjs [set …] [--sizes 4096,2048,1024] [--rdo 1] [--again]
//
// The 4K masters are fetched once into lab/space-hull-src/ (git-ignored);
// the site never asks ambientCG for anything. Credited in public/cc0/README.md
// and docs/assets/space-hull.md.

import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodeImage } from './ktx2.mjs';
import { panelLayout, plateFields } from './lib/platesBake.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = resolve(ROOT, 'lab/space-hull-src');
const OUT = resolve(ROOT, 'public/textures/space/hull');
export const SETS = {
  plating: { bake: { seed: 'space-hull-plating', min: 150, worn: 0.3, tone: 0.07, hatches: 0.16, louvres: 0.1, rivets: 0.28 }, wear: 'MetalPlates014' },
  worn: { id: 'MetalPlates014' },
  dark: { id: 'Metal046A', etc1s: true },
  rust: { id: 'MetalPlates013', keep: true, etc1s: true },
  rock: { id: 'Rock030', roles: ['color', 'normal'], etc1s: true }, // (matt and no metal throughout: lib/three/hull/materials.js)
  // (what the Curve Rift's junk is made of besides metal and glass: src/components/universe/portalSpillMaterials.js)
  fabric: { id: 'Fabric061', etc1s: true }, // upholstery weave: a couch's cover
  wood: { id: 'Wood049', etc1s: true }, // varnished grain: feet, a cabinet's case
  composite: { id: 'Plastic010' }, // scratched moulded plastic: shells, cases, handles (UASTC: its scratches are seen close)
};
export const SIZES = { 4096: '4k', 2048: '2k', 1024: '1k' };
const DETAIL_MEAN = 0.78; // (a detail map's mean, linear-ish in sRGB bytes: a part's paint times this is its colour)
const HUE_KEPT = 0.35; // (how much of a set's own hue a detail map keeps)

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const value = (name, d) => (argv.includes(`--${name}`) ? argv[argv.indexOf(`--${name}`) + 1] : d);
const names = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && ['--sizes', '--rdo'].includes(argv[i - 1])));
const rdo = Number(value('rdo', 1));
const sizes = String(value('sizes', Object.keys(SIZES).join(',')))
  .split(',')
  .map(Number);

async function fetchSet(id) {
  const dir = join(SRC, id);
  if (existsSync(join(dir, `${id}_4K-JPG_Color.jpg`))) return dir;
  await mkdir(dir, { recursive: true });
  const res = await fetch(`https://ambientcg.com/get?file=${id}_4K-JPG.zip`);
  if (!res.ok) throw new Error(`${id}: ${res.status}`);
  const zip = join(SRC, `${id}.zip`);
  await writeFile(zip, Buffer.from(await res.arrayBuffer()));
  execFileSync('unzip', ['-qo', zip, '-d', dir]);
  return dir;
}

// a colour map made a detail map: its mean raised to DETAIL_MEAN, its hue mostly taken out
async function detailColour(file, soften = 0) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = info.width * info.height;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += 0.2126 * data[i * 3] + 0.7152 * data[i * 3 + 1] + 0.0722 * data[i * 3 + 2];
  const k = (DETAIL_MEAN * 255) / (sum / n);
  const out = Buffer.alloc(n * 3);
  for (let i = 0; i < n; i++) {
    const r = data[i * 3];
    const g = data[i * 3 + 1];
    const b = data[i * 3 + 2];
    const l0 = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const l = l0 + (sum / n - l0) * soften;
    out[i * 3] = Math.min(255, Math.round((l + (r - l0) * HUE_KEPT) * k));
    out[i * 3 + 1] = Math.min(255, Math.round((l + (g - l0) * HUE_KEPT) * k));
    out[i * 3 + 2] = Math.min(255, Math.round((l + (b - l0) * HUE_KEPT) * k));
  }
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 3 } });
}

// occlusion, roughness and metalness packed red, green, blue
async function packed(dir, id) {
  const one = async (kind, fallback) => {
    const f = join(dir, `${id}_4K-JPG_${kind}.jpg`);
    if (!existsSync(f)) return null;
    return (await sharp(f).greyscale().raw().toBuffer({ resolveWithObject: true })) ?? fallback;
  };
  const rough = await one('Roughness');
  const metal = await one('Metalness');
  const ao = await one('AmbientOcclusion');
  const { width, height } = rough.info;
  const n = width * height;
  const out = Buffer.alloc(n * 3);
  for (let i = 0; i < n; i++) {
    out[i * 3] = ao ? ao.data[i] : 255;
    out[i * 3 + 1] = rough.data[i];
    out[i * 3 + 2] = metal ? metal.data[i] : 0; // (a set with no metalness map is no metal: stone)
  }
  return sharp(out, { raw: { width, height, channels: 3 } });
}

// The plating, drawn here: platesBake's panels at 4,096 (its seams, hatches, louvres and rivets are the
// normal and the occlusion), with a scan's scratches and smudges over them (its colour's fine tones on
// the colour, its roughness mixed into the roughness, a share of its normal's slope added).
async function bakedSet(bake, wearDir, wearId) {
  const n = 4096;
  const panels = panelLayout({ n, seed: bake.seed, min: bake.min });
  const f = plateFields({ n, panels, ...bake });
  const scan = async (kind) => (await sharp(join(wearDir, `${wearId}_4K-JPG_${kind}.jpg`)).removeAlpha().raw().toBuffer({ resolveWithObject: true })).data;
  const [sc, sr, sn] = [await scan('Color'), await scan('Roughness'), await scan('NormalGL')];
  let mean = 0;
  for (let i = 0; i < n * n; i++) mean += sc[i * 3 + 1];
  mean /= n * n;
  const color = Buffer.alloc(n * n * 3);
  const normal = Buffer.alloc(n * n * 3);
  const arm = Buffer.alloc(n * n * 3);
  const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let i = 0; i < n * n; i++) {
    const wear = 1 + ((sc[i * 3 + 1] - mean) / 255) * 0.55; // (the scan's scratches, about its own mean)
    for (let c = 0; c < 3; c++) color[i * 3 + c] = byte(f.colour[i * 3 + c] * DETAIL_MEAN * 1.12 * wear);
    const nx = f.normal[i * 3] + (sn[i * 3] / 127.5 - 1) * 0.4;
    const ny = f.normal[i * 3 + 1] + (sn[i * 3 + 1] / 127.5 - 1) * 0.4;
    const nz = f.normal[i * 3 + 2];
    const l = Math.hypot(nx, ny, nz);
    normal[i * 3] = byte((nx / l) * 0.5 + 0.5);
    normal[i * 3 + 1] = byte((ny / l) * 0.5 + 0.5);
    normal[i * 3 + 2] = byte((nz / l) * 0.5 + 0.5);
    arm[i * 3] = byte(f.ao[i]);
    arm[i * 3 + 1] = byte(f.rough[i] * 0.6 + (sr[i * 3] / 255) * 0.4);
    arm[i * 3 + 2] = byte(f.metal[i]);
  }
  const raw = { raw: { width: n, height: n, channels: 3 } };
  return { color: sharp(color, raw), normal: sharp(normal, raw), arm: sharp(arm, raw) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await mkdir(OUT, { recursive: true });
  const rows = [];
  for (const [name, set] of Object.entries(SETS)) {
    if (names.length && !names.includes(name)) continue;
    const dir = await fetchSet(set.id ?? set.wear);
    const maps = set.bake
      ? await bakedSet(set.bake, dir, set.wear)
      : {
          color: set.keep ? sharp(join(dir, `${set.id}_4K-JPG_Color.jpg`)).removeAlpha() : await detailColour(join(dir, `${set.id}_4K-JPG_Color.jpg`), set.soften ?? 0),
          normal: sharp(join(dir, `${set.id}_4K-JPG_NormalGL.jpg`)).removeAlpha(),
          arm: set.roles && !set.roles.includes('arm') ? null : await packed(dir, set.id),
        };
    for (const [role, img] of Object.entries(maps)) {
      if (set.roles && !set.roles.includes(role)) continue;
      const master = await img.png().toBuffer();
      for (const size of sizes) {
        const file = join(OUT, `${name}-${role}-${SIZES[size]}.ktx2`);
        if (existsSync(file) && !flag('again')) continue;
        const png = size === 4096 ? master : await sharp(master).resize(size, size, { kernel: 'lanczos3' }).png().toBuffer();
        const { ktx2 } = await encodeImage(png, set.etc1s ? { role, flipY: true, etc1s: true, quality: 255 } : { role, flipY: true, rdo });
        await writeFile(file, ktx2);
        rows.push(`${name}-${role}-${SIZES[size]}.ktx2 ${((await stat(file)).size / 1048576).toFixed(2)} MB`);
        console.log(rows.at(-1));
      }
    }
  }
  console.log(`${rows.length} files written`);
}
