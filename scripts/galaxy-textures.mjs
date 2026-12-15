// The surfaces the galaxy's worlds build their own buildings and props from
// (galaxy/surface/kit.js: adobe, dressed stone, bare and painted metal, bark,
// planks, concrete), as photo-scanned CC0 materials from Poly Haven: each one
// a colour map made into a detail map (most of its colour taken out and its
// brightness centred, so the part's own colour, kept in its vertices, still
// says what it is: a white Imperial bunker, an orange adobe dome, and the
// texture only adds the grain, the seams, the stains), its OpenGL normal map,
// and its ambient occlusion, roughness and metalness packed into one map (R,
// G, B). How big the scan is in the world (Poly Haven's own dimensions) goes
// into public/cc0/galaxy/index.json, so a wall's bricks come out brick-sized.
//
//   NODE_USE_ENV_PROXY=1 node scripts/galaxy-textures.mjs [role …]
//   NODE_USE_ENV_PROXY=1 node --max-old-space-size=8192 scripts/galaxy-textures.mjs --ultra [role …]
//   node scripts/galaxy-textures.mjs --small role …
//
// --small makes a role's -sm set from its 1K files, nothing fetched: the
// colour and normal maps at 512 (`color-sm`, `normal-sm`, the index's `sm`),
// worn on the lowest tier where a world asks for them (lib/three/core's
// coreFiles `small`); the ARM map stays the 1K one.
//
// --ultra makes the 8192 set worn at ultra only (lib/three/core's
// coreFiles: `color-xl` and `normal-xl` beside the 1K files, the index's
// `xl` saying which kind), from Poly Haven's 8K maps (4K where there's no
// 8K, scaled up). Each map goes out as KTX2 (UASTC, flipped for three's
// UVs: it stays compressed on the graphics chip, 85 MB where an 8192 WebP
// decodes to 256 MB) where scripts/ktx2.mjs's verdict says it's worth it,
// a WebP where it isn't; a normal map is always KTX2 (lossy WebP wrecks
// normals). A KTX2 over XL_MAX is encoded harder until it fits. The set is
// too big to keep in the repository (tens of MB a role): it's made on the
// owner's machine and published with the site (public/ is what's deployed),
// and until it's made, ultra wears the 1K set. A role that Poly Haven
// doesn't have (an id that's moved) is skipped with a line saying so.
//
// Every source is CC0 (https://polyhaven.com/license); public/cc0/README.md
// lists them anyway. The output is committed: the site never calls Poly
// Haven at runtime.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'cc0', 'galaxy');
// (the castle's own go in a folder of their own: CASTLE_ROLES, below)
const CASTLE_OUT = join(ROOT, 'public', 'cc0', 'castle');

// kit role → Poly Haven id, how much of its colour to keep (0 grey … 1 all),
// and the brightness its detail map is centred on (sRGB, 0…1)
export const ROLES = {
  adobe: { id: 'patterned_clay_plaster', keep: 0.1, mean: 0.82 }, // (little of its own warmth: a pale wall stays pale)
  stone: { id: 'large_sandstone_blocks_01', keep: 0.2, mean: 0.8 },
  metal: { id: 'metal_plate_02', keep: 0.1, mean: 0.78 },
  paint: { id: 'blue_metal_plate', keep: 0, mean: 0.86 },
  bark: { id: 'bark_brown_02', keep: 0.3, mean: 0.78 },
  wood: { id: 'weathered_planks', keep: 0.3, mean: 0.8 },
  concrete: { id: 'concrete_wall_008', keep: 0.1, mean: 0.84 },
  rock: { id: 'rock_face', keep: 0.25, mean: 0.8 },
  // the grounds underfoot (ground.js lays one over a world's land up close,
  // by its site's `ground.detail`): sand, snow, grass, a pine floor, leaf
  // litter, swamp mud, burnt ash, red soil, grey gravel, a beach
  sand: { id: 'aerial_sand', keep: 0.15, mean: 0.82 },
  snow: { id: 'snow_02', keep: 0.05, mean: 0.9 },
  grass: { id: 'grass_ground', keep: 0.2, mean: 0.78 },
  needles: { id: 'forrest_ground_03', keep: 0.2, mean: 0.76 },
  leaves: { id: 'forest_floor', keep: 0.2, mean: 0.76 },
  mud: { id: 'brown_mud_leaves_01', keep: 0.2, mean: 0.74 },
  ash: { id: 'burned_ground_01', keep: 0.1, mean: 0.76 },
  redsoil: { id: 'red_laterite_soil_stones', keep: 0.2, mean: 0.78 },
  gravel: { id: 'ground_grey', keep: 0.1, mean: 0.8 },
  beach: { id: 'coast_sand_01', keep: 0.15, mean: 0.84 },
  // the bases' floors (Phase 2): Theed's polished plaza and hangar, and the
  // tread plate of Echo Base's grates and Tipoca's deck
  tiles: { id: 'large_floor_tiles_02', keep: 0.15, mean: 0.84 },
  deck: { id: 'metal_plate', keep: 0.05, mean: 0.8 },
  // the worlds' own rock, where grey rock face reads wrong: Geonosis's red,
  // eroded stone (its spires, hives and arena) and Endor's mossy boulders
  // (the bunker's mound, the forest's rocks and logs)
  redrock: { id: 'rock_boulder_cracked', keep: 0.3, mean: 0.78 },
  mossrock: { id: 'mossy_rock', keep: 0.35, mean: 0.72 },
  // more grounds for the layered ground at ultra (lib/three/splat.js
  // takes the first of each layer's list that's been made): a desert's dry
  // crust and its stony flats, rock seen from above, a snowfield, a forest's
  // mossy floor, swamp mud, a city's paving
  dryground: { id: 'dry_ground_01', keep: 0.2, mean: 0.8 },
  stones: { id: 'rocky_terrain_02', keep: 0.2, mean: 0.78 },
  aerialrock: { id: 'aerial_rocks_02', keep: 0.2, mean: 0.78 },
  snowfield: { id: 'snow_field_aerial', keep: 0.05, mean: 0.9 },
  moss: { id: 'forrest_ground_01', keep: 0.3, mean: 0.74 },
  swampmud: { id: 'brown_mud_02', keep: 0.25, mean: 0.72 },
  paving: { id: 'concrete_floor_02', keep: 0.1, mean: 0.82 },
  // the Rick and Morty worlds' own sets (docs/architecture/rickmorty.md's
  // recipe): a real analogue of each surface its atlas entry names, re-toned
  // toward the entry's colour (`tone`), so the scan's grain carries the
  // world's hue before the palette does. Gazorpazorp: the dust plain's desert
  // pavement, the dry pans' cracked clay, the shelves' bedded sandstone.
  gzdust: { id: 'dry_ground_rocks', keep: 0.25, mean: 0.8, tone: { hex: '#dc9030', amount: 0.35 } },
  gzplaya: { id: 'mud_cracked_dry_riverbed_002', keep: 0.2, mean: 0.84, tone: { hex: '#eb9e32', amount: 0.3 } },
  gzshelf: { id: 'sandstone_cracks', keep: 0.3, mean: 0.76, tone: { hex: '#bd5c27', amount: 0.35 } },
  // Bird World: the humid forest floor's leaf litter and moss, and the
  // flooded basin's tannin mud at the water
  bwfloor: { id: 'forest_leaves_03', keep: 0.25, mean: 0.74, tone: { hex: '#5a5a1c', amount: 0.3 } },
  bwbank: { id: 'mud_forest', keep: 0.25, mean: 0.72, tone: { hex: '#7a6030', amount: 0.3 } },
};

// Hogwarts’ castle’s own (hogwarts/world/castle/materials.js): its walls’
// dressed blocks, the rough stacked stone of its plinths, piers and the
// Owlery, and the dark Highland slate of its roofs and cones. Made the same
// way into a folder and an index of their own (public/cc0/castle/), kept
// out of ROLES and the galaxy's set: those are the surfaces the galaxy’s
// worlds are dressed by, each swapped for a source in the game’s own maps
// on a Star Wars world (lib/bf2017-roles.mjs, lib/three/scans.js), and no
// Star Wars world wears a Scottish castle’s stone.
export const CASTLE_ROLES = {
  // (the ashlar's few black holes and chips healed toward the stone round them: a dark speck every repeat is
  // what lined up into a grid of marks on a curtain wall at arm's length)
  ashlar: { id: 'stone_brick_wall_001', keep: 0.15, mean: 0.78, heal: 0.7 },
  rubble: { id: 'castle_wall_slates', keep: 0.2, mean: 0.76 },
  slate: { id: 'roof_slates_03', keep: 0.1, mean: 0.74 },
};

const get = async (url, as = 'json') => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return as === 'json' ? r.json() : Buffer.from(await r.arrayBuffer());
};

// `heal` (0…1, off when absent): where a pixel is darker than `heal` of the
// stone round it (a blur a block across), how far it is drawn back to that
// stone, 0…1 a pixel; the colour and the normal map both take it, so a hole
// is neither dark nor deep. A scan's outliers are what a repeat is seen by.
async function healMask(buffer, size, heal) {
  const at = (img) => img.resize(size, size, { fit: 'fill' }).removeAlpha().greyscale().raw().toBuffer();
  const [y, round] = await Promise.all([at(sharp(buffer, { limitInputPixels: false })), at(sharp(buffer, { limitInputPixels: false }).blur(size / 64))]);
  const mask = new Float32Array(y.length);
  for (let i = 0; i < y.length; i++) {
    const t = Math.min(1, Math.max(0, (heal - y[i] / Math.max(1, round[i])) / 0.15));
    mask[i] = t * t * (3 - 2 * t);
  }
  return mask;
}
// a box blur of `ch` floats a pixel, three passes each way (near enough a gaussian), wrapping at the edges as
// the tile does
function boxBlur(src, w, h, ch, radius) {
  let a = Float32Array.from(src);
  let b = new Float32Array(a.length);
  const pass = (along) => {
    const [n, m] = along ? [w, h] : [h, w];
    const at = (i, j) => (along ? j * w + i : i * w + j) * ch;
    for (let j = 0; j < m; j++)
      for (let c = 0; c < ch; c++) {
        let sum = 0;
        for (let k = -radius; k <= radius; k++) sum += a[at((k + n) % n, j) + c];
        for (let i = 0; i < n; i++) {
          b[at(i, j) + c] = sum / (2 * radius + 1);
          sum += a[at((i + radius + 1) % n, j) + c] - a[at((i - radius + n) % n, j) + c];
        }
      }
    [a, b] = [b, a];
  };
  for (let k = 0; k < 3; k++) {
    pass(true);
    pass(false);
  }
  return a;
}

async function healed(img, size, mask) {
  if (!mask) return img;
  const { data, info } = await img.clone().removeAlpha().raw().toBuffer({ resolveWithObject: true });
  // (the stone round a hole is the blur of what isn't hole: each pixel weighed by how much it's kept)
  const kept = new Float32Array(mask.length * 4);
  for (let i = 0; i < mask.length; i++) {
    const w = 1 - mask[i];
    for (let c = 0; c < 3; c++) kept[i * 4 + c] = data[i * 3 + c] * w;
    kept[i * 4 + 3] = w * 255;
  }
  const r = boxBlur(kept, info.width, info.height, 4, Math.round(size / 96));
  for (let i = 0; i < mask.length; i++) {
    const w = Math.max(1e-3, r[i * 4 + 3] / 255);
    for (let c = 0; c < 3; c++) data[i * 3 + c] = Math.round(data[i * 3 + c] + (r[i * 4 + c] / w - data[i * 3 + c]) * mask[i]);
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 3 }, limitInputPixels: false });
}

// the colour map as a detail map: mostly grey, its mean brightness `mean`;
// `tone` ({ hex, amount }) re-tones it toward a world's own colour (a Rick
// and Morty world's set, RM_ROLES): each pixel's brightness kept, its hue
// drawn `amount` of the way to the hex's at that brightness
async function detail(buffer, size, { keep, mean, heal = null, tone = null }, given = undefined) {
  const mask = given !== undefined ? given : heal ? await healMask(buffer, size, heal) : null;
  const fitted = await healed(sharp(buffer, { limitInputPixels: false }).resize(size, size, { fit: 'fill' }), size, mask);
  const { data, info } = await fitted.removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = info.width * info.height;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += 0.2126 * data[i * 3] + 0.7152 * data[i * 3 + 1] + 0.0722 * data[i * 3 + 2];
  const scale = (mean * 255) / (sum / n);
  const out = Buffer.alloc(n * 3);
  const hue = tone ? toneOf(tone.hex) : null;
  for (let i = 0; i < n; i++) {
    const [r, g, b] = [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    for (let c = 0; c < 3; c++) {
      const own = y + ([r, g, b][c] - y) * keep;
      const v = hue ? own + (y * hue[c] - own) * tone.amount : own;
      out[i * 3 + c] = Math.max(0, Math.min(255, Math.round(v * scale)));
    }
  }
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 3 }, limitInputPixels: false });
}

// a hex as its colour over its own brightness (so y × it is that hue at brightness y)
export function toneOf(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const y = Math.max(1, 0.2126 * r + 0.7152 * g + 0.0722 * b);
  return [r / y, g / y, b / y];
}

// the 8192 set (--ultra): a map to KTX2 where it's worth it, else WebP;
// returns the kind written
const XL = 8192;
const XL_MAX = 48 * 1024 * 1024;
async function xlMap(img, dir, file, role) {
  const { encodeImage, gpuBytes, verdict } = await import('./ktx2.mjs');
  const png = await img.png().toBuffer();
  const webp = await sharp(png, { limitInputPixels: false }).webp({ quality: 84, effort: 4 }).toBuffer();
  let ktx2 = null;
  for (const rdo of [1, 3, 6]) {
    ({ ktx2 } = await encodeImage(png, { role, rdo, level: 1, flipY: true })); // (level 1: level 2 takes over 20 minutes a map at 8192)
    if (ktx2.byteLength <= XL_MAX) break;
  }
  const say = verdict({ role, mime: 'image/webp', before: webp.byteLength, after: ktx2.byteLength, gpuBefore: gpuBytes(XL, XL, 'rgba'), gpuAfter: gpuBytes(XL, XL, 'uastc'), width: XL });
  const kind = role === 'normal' || say !== 'keep' ? 'ktx2' : 'webp';
  await writeFile(join(dir, `${file}-xl.${kind}`), kind === 'ktx2' ? ktx2 : webp);
  console.log(`  ${file}-xl.${kind}  ${(Math.max(1, kind === 'ktx2' ? ktx2.byteLength : webp.byteLength) / 1048576).toFixed(1)} MB (${say})`);
  return kind;
}

async function roleXl(name, spec, out = OUT) {
  const files = await get(`https://api.polyhaven.com/files/${spec.id}`);
  const url = (k) => (files[k]?.['8k'] ?? files[k]?.['4k'])?.png?.url ?? (files[k]?.['8k'] ?? files[k]?.['4k'])?.jpg?.url;
  const [color, normal] = await Promise.all(['Diffuse', 'nor_gl'].map((k) => (url(k) ? get(url(k), 'buffer') : null)));
  if (!color || !normal) throw new Error(`${spec.id}: no 8K or 4K colour or normal map`);
  const dir = join(out, name);
  await mkdir(dir, { recursive: true });
  const kind = await xlMap((await detail(color, XL, spec)), dir, 'color', 'color');
  await xlMap(sharp(normal, { limitInputPixels: false }).resize(XL, XL, { fit: 'fill' }), dir, 'normal', 'normal');
  return kind;
}

async function role(name, spec, out = OUT) {
  const [files, info] = await Promise.all([get(`https://api.polyhaven.com/files/${spec.id}`), get(`https://api.polyhaven.com/info/${spec.id}`)]);
  const url = (k) => files[k]?.['1k']?.jpg?.url ?? files[k]?.['1k']?.png?.url;
  const [color, normal, arm] = await Promise.all(['Diffuse', 'nor_gl', 'arm'].map((k) => (url(k) ? get(url(k), 'buffer') : null)));
  if (!color || !normal) throw new Error(`${spec.id}: no 1K colour or normal map`);
  const dir = join(out, name);
  await mkdir(dir, { recursive: true });
  const mask = spec.heal ? await healMask(color, 1024, spec.heal) : null;
  await (await detail(color, 1024, spec, mask)).webp({ quality: 82, effort: 6 }).toFile(join(dir, 'color.webp'));
  await (await healed(sharp(normal).resize(1024, 1024, { fit: 'fill' }), 1024, mask)).webp({ quality: 82, effort: 6 }).toFile(join(dir, 'normal.webp'));
  if (arm) await sharp(arm).resize(512, 512, { fit: 'fill' }).webp({ quality: 80, effort: 6 }).toFile(join(dir, 'arm.webp'));
  // (Poly Haven's dimensions are in millimetres, the scan's width first)
  const metres = (info.dimensions?.[0] ?? 2000) / 1000;
  return { source: `https://polyhaven.com/a/${spec.id}`, id: spec.id, name: info.name, authors: Object.keys(info.authors ?? {}), license: 'CC0 1.0', metres, mean: spec.mean, arm: Boolean(arm) };
}

// Three monochrome surfaces in one data texture for the single-draw castle.
// Centre each channel at mid-grey so the distant mesh keeps its painted tones.
async function castleDetail() {
  const size = 128;
  const pixels = Buffer.alloc(size * size * 3);
  for (const [channel, name] of ['ashlar', 'rubble', 'slate'].entries()) {
    const dir = join(CASTLE_OUT, name);
    const luma = await sharp(join(dir, 'color.webp')).resize(size, size).greyscale().raw().toBuffer();
    const shade = await sharp(join(dir, 'arm.webp')).resize(size, size).extractChannel(0).raw().toBuffer();
    const mean = (a) => a.reduce((sum, v) => sum + v, 0) / a.length;
    const base = mean(luma);
    const ambient = mean(shade);
    for (let i = 0; i < luma.length; i++) {
      const detail = (luma[i] - base) * 2.6 + (shade[i] - ambient) * 0.65;
      pixels[i * 3 + channel] = Math.max(0, Math.min(255, Math.round(128 + detail)));
    }
  }
  await sharp(pixels, { raw: { width: size, height: size, channels: 3 } }).png().toFile(join(CASTLE_OUT, 'masonry.png'));
}

// a role's -sm set, halved from its own 1K files
const SMALL = 512;
async function small(names) {
  const indexFile = join(OUT, 'index.json');
  const index = JSON.parse(await readFile(indexFile, 'utf8'));
  for (const name of names) {
    if (!index[name]) {
      console.log(`${name.padEnd(10)} skipped: no 1K set`);
      continue;
    }
    for (const map of ['color', 'normal']) {
      const out = join(OUT, name, `${map}-sm.webp`);
      // (lossy, as the 1K set is: near-lossless made a 512 normal map bigger than the 1K one)
      await sharp(join(OUT, name, `${map}.webp`)).resize(SMALL, SMALL).webp({ quality: map === 'normal' ? 88 : 82 }).toFile(out);
      console.log(`${name.padEnd(10)} ${map}-sm.webp`);
    }
    index[name].sm = true;
  }
  await writeFile(indexFile, `${JSON.stringify(index, null, 2)}\n`);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--castle-detail')) return castleDetail();
  if (args.includes('--small')) return small(args.filter((a) => !a.startsWith('--')));
  const ultra = args.includes('--ultra');
  const only = args.filter((a) => !a.startsWith('--'));
  // (each set into its own folder and index: the galaxy's surfaces, and the castle's own)
  for (const [roles, out] of [[ROLES, OUT], [CASTLE_ROLES, CASTLE_OUT]]) {
    const indexFile = join(out, 'index.json');
    const index = existsSync(indexFile) ? JSON.parse(await readFile(indexFile, 'utf8')) : {};
    for (const [name, spec] of Object.entries(roles)) {
      if (only.length && !only.includes(name)) continue;
      try {
        if (ultra) {
          // (the 8192 set beside a 1K set: the 1K set first, where there's none)
          if (!index[name]) index[name] = await role(name, spec, out);
          index[name].xl = await roleXl(name, spec, out);
        } else index[name] = { ...(await role(name, spec, out)), ...(index[name]?.xl ? { xl: index[name].xl } : {}), ...(index[name]?.sm ? { sm: true } : {}) };
        console.log(`${name.padEnd(10)} ${spec.id.padEnd(28)} ${index[name].metres} m${index[name].arm ? '' : ' (no arm map)'}${index[name].xl ? ` · 8192 ${index[name].xl}` : ''}`);
      } catch (e) {
        console.log(`${name.padEnd(10)} ${spec.id.padEnd(28)} skipped: ${e.message}`);
      }
      // (written as it goes: an 8192 run is long, and one stopped keeps what it made)
      await mkdir(out, { recursive: true });
      await writeFile(indexFile, `${JSON.stringify(index, null, 2)}\n`);
    }
  }
  if (!ultra && (!only.length || only.some((name) => name in CASTLE_ROLES))) await castleDetail();
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
