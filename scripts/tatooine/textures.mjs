// Tatooine's surfaces: scanned CC0 PBR sets from Poly Haven, fetched ahead
// and packed into public/textures/tatooine/<material>/ for the standalone
// Tatooine world (the owner's ruling of 16 Dec: its own page, its own scene;
// this lane only makes what it draws with). The site never calls Poly Haven
// at run time.
//
//   node scripts/tatooine/textures.mjs [material …]      # fetch and pack (all when none named)
//   node scripts/tatooine/textures.mjs --list            # what would be made, nothing fetched
//
// Each material is four maps, every one the scan's own (never enlarged):
//   color   the albedo (sRGB)
//   normal  OpenGL normal (y up, as three.js reads it)
//   arm     occlusion, roughness, metalness in R, G, B (glTF's packing)
//   height  the displacement, grey (for parallax or a blend by height)
// at 4096 (`<map>.webp`, Ultra and High), 2048 (`<map>.2k.webp`, Mid) and
// 1024 (`<map>.1k.webp`, Low): the same surface at every level, lighter.
// The ground underfoot (`height16`) also has its height as a 16-bit PNG,
// `height.16.png`, at 4096.
// A set marked `eight` also gets its colour and normal at 8192
// (`<map>.8k.webp`) for Ultra's near ground. `index.json` says, for each, its
// scan, authors, real size in metres (a repeat of the map) and the files.
// Raw downloads stay in node_modules/.cache/tatooine-textures/ (git-ignored).

import { existsSync } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const OUT = join(ROOT, 'public', 'textures', 'tatooine');
const CACHE = join(ROOT, 'node_modules', '.cache', 'tatooine-textures');
const API = 'https://api.polyhaven.com';

// material → its scan, what it is on Tatooine, and whether Ultra gets an 8K
// colour and normal (the ground the camera stands on, and the cliffs)
export const MATERIALS = {
  sand: { scan: 'dense_sand', role: 'the fine wind-packed sand of the dune seas and the flats', eight: true, height16: true },
  ripples: { scan: 'aerial_beach_01', role: 'wind ripples on the dunes’ windward faces' },
  gravel: { scan: 'sandy_gravel_02', role: 'the stony desert floor between dunes and under the towns' },
  hardpan: { scan: 'dry_ground_01', role: 'cracked dry flats (the Jundland’s salt pans and old water beds)' },
  sandstone: { scan: 'worn_rock_natural_01', role: 'the sandstone cliffs, mesas and canyon walls', eight: true },
  outcrop: { scan: 'sandstone_cracks', role: 'sand-scoured sandstone outcrops and boulders' },
  rubble: { scan: 'dry_ground_rocks', role: 'scree and rubble at the foot of cliffs' },
  adobe: { scan: 'clay_plaster', role: 'the towns’ and homesteads’ rough adobe plaster' },
  stucco: { scan: 'white_stucco_02', role: 'sun-bleached limewashed plaster on domes and walls' },
  paintedmetal: { scan: 'rusty_metal_02', role: 'painted metal with flaking paint and rust (vaporators, sandcrawler, wrecks)' },
  baremetal: { scan: 'rusty_metal_03', role: 'bare weathered and pitted metal (wrecks, machinery)' },
  // the landing's flat pan and its gully (the owner's pictures, #3001 7775621704)
  saltcrust: { scan: 'mud_cracked_dry_03', role: 'the salt pan’s crust polygons, toned grey-beige (no CC0 salt-pan scan exists: a dry crust, recoloured)', tone: { sat: 0.25, gain: 1.18, tint: [1.0, 0.98, 0.93] } },
  saltmargin: { scan: 'mud_cracked_dry_03', role: 'the pan’s damp margin: the crust darker and less rough', tone: { sat: 0.35, gain: 0.72, tint: [0.98, 0.96, 0.92] }, damp: 0.55 },
  mudstone: { scan: 'rock_boulder_dry', role: 'soft, rounded, pale mudstone with pitting and honeycomb hollows (the gully)', eight: true, height16: true },
  softrock: { scan: 'rock_surface', role: 'smooth wind-worn soft sandstone faces' },
  bedded: { scan: 'cliff_side', role: 'bedded sandstone cliff with visible strata, toned from red to pale ochre', tone: { sat: 0.55, gain: 1.25, tint: [1.0, 0.95, 0.86] } },
  badlands: { scan: 'dirt_aerial_02', role: 'badlands clay cut by rills' },
  lag: { scan: 'sand_03', role: 'coarse lag sand and grit in the dune troughs (a 2 m close-up scan: grains at the feet)', eight: true, height16: true },
  pavement: { scan: 'rocks_ground_03', role: 'desert pavement: a packed floor of small stones', eight: true, height16: true },
};

// the sizes made of every map, by level, and their file names
export const SIZES = [
  { px: 4096, suffix: '' },
  { px: 2048, suffix: '.2k' },
  { px: 1024, suffix: '.1k' },
];
export const MAPS = ['color', 'normal', 'arm', 'height'];
// Poly Haven's name for each of our maps
const SOURCE = { color: 'Diffuse', normal: 'nor_gl', arm: 'arm', height: 'Displacement' };
// (high on the lead's word: Ultra loads the WebP itself at full size)
const QUALITY = { color: 92, normal: 95, arm: 90, height: 95 };

// every file a material is packed into, in the order they are made
export function filesOf(name, material = MATERIALS[name]) {
  if (!material) throw new Error(`no material ${name}`);
  const files = [];
  for (const map of MAPS) for (const { px, suffix } of SIZES) files.push({ map, px, file: `${map}${suffix}.webp` });
  if (material.eight) for (const map of ['color', 'normal']) files.push({ map, px: 8192, file: `${map}.8k.webp` });
  // (the ground a visitor walks on: its height in 16 bits, for parallax that
  // holds at the feet, where 8 bits step)
  if (material.height16) files.push({ map: 'height', px: 4096, file: 'height.16.png' });
  return files;
}

// a scan's size on the ground in metres, from Poly Haven's `dimensions` (mm)
export function metresOf(info) {
  const [w = 0, h = 0] = info?.dimensions ?? [];
  const m = Math.max(w, h) / 1000;
  return m > 0 ? Math.round(m * 100) / 100 : null;
}

// a scan recoloured: desaturated toward its own grey by `sat` (1 keeps it),
// brightened by `gain`, multiplied by `tint` (pure in its numbers: tested)
export function toneMatrix({ sat = 1, gain = 1, tint = [1, 1, 1] }) {
  const w = [0.2126, 0.7152, 0.0722];
  return [0, 1, 2].map((r) => [0, 1, 2].map((c) => ((r === c ? sat : 0) + (1 - sat) * w[c]) * gain * tint[r]));
}
const toned = (img, tone) => img.recomb(toneMatrix(tone));

async function json(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'tilakpatell.com asset fetch' } });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

async function download(url, to) {
  if (existsSync(to) && (await stat(to)).size > 0) return to;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  await mkdir(dirname(to), { recursive: true });
  await writeFile(to, Buffer.from(await res.arrayBuffer()));
  return to;
}

async function pack(name) {
  const { default: sharp } = await import('sharp');
  sharp.cache(false);
  const material = MATERIALS[name];
  const [info, files] = await Promise.all([json(`${API}/info/${material.scan}`), json(`${API}/files/${material.scan}`)]);
  const dir = join(OUT, name);
  await mkdir(dir, { recursive: true });
  const out = [];
  for (const { map, px, file } of filesOf(name)) {
    const res = px > 4096 ? '8k' : '4k';
    const sixteen = file.endsWith('.16.png');
    const entry = sixteen ? files[SOURCE[map]]?.[res]?.png : (files[SOURCE[map]]?.[res]?.jpg ?? files[SOURCE[map]]?.[res]?.png);
    if (!entry) throw new Error(`${material.scan}: no ${SOURCE[map]} at ${res}`);
    const raw = await download(entry.url, join(CACHE, material.scan, entry.url.split('/').pop()));
    const meta = await sharp(raw).metadata();
    if (meta.width < px) throw new Error(`${material.scan} ${map}: ${meta.width} px, under ${px} (never enlarged)`);
    let img = sharp(raw, { limitInputPixels: false }).resize(px, px, { kernel: 'lanczos3' });
    if (map === 'height') img = img.toColourspace('b-w');
    if (map === 'color' && material.tone) img = toned(img, material.tone);
    if (map === 'arm' && material.damp) img = img.linear([1, material.damp, 1], [0, 0, 0]);
    const target = join(dir, file);
    if (sixteen) await sharp(raw, { limitInputPixels: false }).resize(px, px, { kernel: 'lanczos3' }).toColourspace('grey16').png({ compressionLevel: 9 }).toFile(target);
    else await img.webp({ quality: map === 'normal' && px > 4096 ? 90 : QUALITY[map], effort: 5, smartSubsample: map === 'color' }).toFile(target);
    const bytes = (await stat(target)).size;
    out.push({ file, map, px, bytes });
    console.log(`  ${name}/${file}  ${(bytes / 1e6).toFixed(2)} MB`);
  }
  return {
    scan: material.scan,
    url: `https://polyhaven.com/a/${material.scan}`,
    name: info.name,
    authors: Object.keys(info.authors ?? {}),
    licence: 'CC0',
    role: material.role,
    ...(material.tone ? { toned: material.tone } : {}),
    ...(material.damp ? { damp: material.damp } : {}),
    metres: metresOf(info),
    files: out,
  };
}

async function main(argv) {
  if (argv.includes('--list')) {
    for (const name of Object.keys(MATERIALS)) console.log(name, MATERIALS[name].scan, filesOf(name).map((f) => f.file).join(' '));
    return;
  }
  const names = argv.filter((a) => !a.startsWith('--'));
  const todo = names.length ? names : Object.keys(MATERIALS);
  const indexFile = join(OUT, 'index.json');
  const index = existsSync(indexFile) ? JSON.parse(await readFile(indexFile, 'utf8')) : {};
  for (const name of todo) {
    console.log(`${name} ← ${MATERIALS[name]?.scan}`);
    index[name] = await pack(name);
    const sorted = Object.fromEntries(Object.keys(MATERIALS).filter((k) => index[k]).map((k) => [k, index[k]]));
    await writeFile(indexFile, `${JSON.stringify(sorted, null, 2)}\n`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2)).catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
