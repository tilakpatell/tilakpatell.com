// The real bodies' maps, from measured public-domain data: fetched ahead of
// time, checked against the sizes and SHA-256 below, and baked into the tiers
// the Universe serves (docs/assets/real-bodies.md says which file each
// level wears, and credits each source). Nothing is enlarged: every output is
// at or below its source's own size.
//
//   node scripts/real-maps.mjs fetch <folder>     download every source into <folder>
//                                                 (skips a file already there and whole;
//                                                 fails on a size or a hash that differs)
//   node scripts/real-maps.mjs verify <folder>    only check what is there
//   node scripts/real-maps.mjs bake <folder> [earth] [scans] [--16k]
//   node scripts/real-maps.mjs bake <folder> solar [moon] [mars] …   the other bodies, under public/textures/solar/
//                                                 write the maps under public/textures/universe/
//                                                 (--16k also bakes earth-16k.ktx2 through
//                                                 scripts/ktx2.mjs and lists it in real16.json;
//                                                 it needs about 6 GB of memory and ten minutes)
//
// The sources (about 9.5 GB in all, 8 GB of it the other bodies’):
//   Earth by day    NASA Blue Marble Next Generation, July 2004, with topography
//                   and bathymetry, 21,600 × 10,800 (R. Stöckli, NASA Earth Observatory)
//   Earth by night  NASA Black Marble 2016, 13,500 × 6,750 (NASA Earth Observatory,
//                   J. Stevens, from Suomi NPP VIIRS data by M. Román, NASA GSFC)
//   Earth's relief  NOAA NCEI ETOPO 2022, 60 arc-second surface elevation,
//                   21,600 × 10,800 metres as 32-bit floats (doi:10.25921/fd45-gt74)
//   The Moon        NASA SVS CGI Moon Kit (E. Wright): the LROC WAC colour mosaic,
//                   16,384 × 8,192
//   Mars            USGS Astrogeology, Viking MDIM 2.1 colourised global mosaic,
//                   the 1 km copy, 21,339 × 10,670
//   Mercury         USGS Astrogeology, MESSENGER MDIS MD3 colour global mosaic,
//                   665 m, 23,040 × 11,520 (NASA/JHUAPL/Carnegie Institution)
//
// Run from the repository root with Node 22 and the locked dependencies.

import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { heights } from './lib/int16-tiff.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'textures', 'universe');
const EO = 'https://assets.science.nasa.gov/content/dam/science/esd/eo/images/';
const SVS = 'https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/';

export const SOURCES = Object.freeze([
  { file: 'world.topo.bathy.200407.3x21600x10800.jpg', url: `${EO}bmng/bmng-topography-bathymetry/july/world.topo.bathy.200407.3x21600x10800.jpg`, bytes: 27201049, sha256: 'd225f1f35a6448a4d1d8f6de6e48f3433e470085b70a35800e64f384f269a7b0' },
  { file: 'BlackMarble_2016_3km.jpg', url: `${EO}imagerecords/144000/144898/BlackMarble_2016_3km.jpg`, bytes: 8106233, sha256: '230aac448ae68c358be433dd518888cccb3a85ccf66f7b44326441c324ad6725' },
  { file: 'ETOPO_2022_v1_60s_N90W180_surface.tif', url: 'https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/60s/60s_surface_elev_gtif/ETOPO_2022_v1_60s_N90W180_surface.tif', bytes: 465969062, sha256: '9d27d4b8ea8e76977e2988bca667d7c8fa68b927355feffcddd6b4875a7fd08e' },
  { file: 'lroc_color_poles_16k.tif', url: `${SVS}lroc_color_poles_16k.tif`, bytes: 187004094, sha256: 'dbff4356479764d89f9fd7722140043eddbc2cafbad4dec5950858e2df77ac54' },
  { file: 'mars_viking_mdim21_clrmosaic_1km.jpg', url: 'https://astrogeology.usgs.gov/ckan/dataset/7131d503-cdc9-45a5-8f83-5126c0fd397e/resource/5ea881c6-01b3-41fa-a7af-42d2131b54f1/download/mars_viking_mdim21_clrmosaic_1km.jpg', bytes: 36708552, sha256: 'fdfcd335559c3dc67052b7e8a9565d850e336ac0d1f3ea7f5eb7826ffb44ecb2' },
  { file: 'Mercury_MESSENGER_MDIS_Basemap_MD3Color_Mosaic_Global_665m.tif', url: 'https://planetarymaps.usgs.gov/mosaic/Mercury_MESSENGER_MDIS_Basemap_MD3Color_Mosaic_Global_665m.tif', bytes: 796539539, sha256: '1f7af8fe53a02e46d9dca74b68b4eead8a451bf2578845a5a303a695bfd1c666' },
  // (the Solar System's other bodies: `bake <folder> solar`)
  { file: 'ldem_16.tif', url: `${SVS}ldem_16.tif`, bytes: 66378634, sha256: '1ea42bf44f7e9d694f79c3afa7145f97fbf06cc67372067d9fe73dce43bad796' },
  { file: 'Mars_MGS_MOLA_DEM_mosaic_global_463m.tif', url: 'https://planetarymaps.usgs.gov/mosaic/Mars_MGS_MOLA_DEM_mosaic_global_463m.tif', bytes: 2125771142, sha256: '38a4eb0b4452855b8dabfac40a367b458555ab4c01b31235807ad0a53c031f4c' },
  { file: 'Mercury_Messenger_USGS_DEM_Global_665m_v2.tif', url: 'https://planetarymaps.usgs.gov/mosaic/Mercury_Messenger_USGS_DEM_Global_665m_v2.tif', bytes: 530934581, sha256: 'defce776241dcaf44cb0f081ee508c17dbea28aa5a22880bf7a5e8c25f96cbea' },
  { file: 'Venus_Magellan_C3-MDIR_Colorized_Global_Mosaic_4641m.tif', url: 'https://planetarymaps.usgs.gov/mosaic/Venus_Magellan_C3-MDIR_Colorized_Global_Mosaic_4641m.tif', bytes: 100762261, sha256: '6bfcd1ccaa79bad8b6d6943a86b6c77b65c7cf48a6ecbf900e429e334f584f43' },
  { file: 'Venus_Magellan_Topography_Global_4641m_v02.tif', url: 'https://planetarymaps.usgs.gov/mosaic/Venus_Magellan_Topography_Global_4641m_v02.tif', bytes: 67142279, sha256: '92dd2c8850b128f9dcceb400f1367e3df96229f5309840fee4275b74f192ea11' },
  { file: 'PIA07782.tif', url: 'https://assets.science.nasa.gov/content/dam/science/psd/photojournal/pia/pia07/pia07782/PIA07782.tif', bytes: 19456427, sha256: 'f92ffc7a2fa0235c47ec8f1f168dd36bffeb6acc318292b237878a00a48cf7d9' },
  { file: 'Mars_Viking_ClrMosaic_global_925m.tif', url: 'https://planetarymaps.usgs.gov/mosaic/Mars_Viking_ClrMosaic_global_925m.tif', bytes: 797888177, sha256: '5b3c6bea36cec0ec65b9ce5927db6b1c555c5fae60a227c774f9fcaecdf5bb33' },
  { file: 'Mercury_MESSENGER_MDIS_Basemap_BDR_Mosaic_Global_166m.tif', url: 'https://planetarymaps.usgs.gov/mosaic/Mercury_MESSENGER_MDIS_Basemap_BDR_Mosaic_Global_166m.tif', bytes: 4247470901, sha256: 'd4c0880c39d062994a6f02c0462ec6c87f60fdcc504546915e076e2cd472b1da' },
]);

const sha256 = (path) =>
  new Promise((done, fail) => {
    const hash = createHash('sha256');
    createReadStream(path).on('data', (d) => hash.update(d)).on('end', () => done(hash.digest('hex'))).on('error', fail);
  });

async function whole(dir, s) {
  const path = join(dir, s.file);
  if (!existsSync(path)) return 'missing';
  if ((await stat(path)).size !== s.bytes) return 'a different size';
  return (await sha256(path)) === s.sha256 ? 'ok' : 'a different SHA-256';
}

async function fetchAll(dir) {
  await mkdir(dir, { recursive: true });
  for (const s of SOURCES) {
    if ((await whole(dir, s)) === 'ok') {
      console.log(`have  ${s.file}`);
      continue;
    }
    console.log(`fetch ${s.url}`);
    const res = await fetch(s.url);
    if (!res.ok) throw new Error(`${s.url}: ${res.status}`);
    const part = join(dir, `${s.file}.part`);
    await pipeline(Readable.fromWeb(res.body), createWriteStream(part));
    await rename(part, join(dir, s.file));
    const state = await whole(dir, s);
    if (state !== 'ok') throw new Error(`${s.file}: ${state}`);
  }
}

async function verify(dir) {
  let bad = 0;
  for (const s of SOURCES) {
    const state = await whole(dir, s);
    console.log(`${state === 'ok' ? 'ok   ' : 'FAIL '} ${s.file}${state === 'ok' ? '' : `: ${state}`}`);
    if (state !== 'ok') bad++;
  }
  if (bad) process.exit(1);
}

const open = (dir, file) => sharp(join(dir, file), { limitInputPixels: false });
const report = async (file) => {
  const { width, height } = await sharp(join(OUT, file), { limitInputPixels: false }).metadata().catch(() => ({}));
  console.log(`  ${file}  ${width ?? '?'} × ${height ?? '?'}  ${((await stat(join(OUT, file))).size / 1048576).toFixed(2)} MB`);
};
const save = async (img, file, opts) => {
  await img.webp({ effort: 6, ...opts }).toFile(join(OUT, file));
  await report(file);
};

// The sizes a colour map is served at, by the names planetMaps.js asks for.
const COLOUR = [
  [8192, '-8k', 90],
  [4096, '-hq', 84],
  [2048, '', 82],
  [1024, '-sm', 82],
];

// The Earth's radius in metres, and how much steeper than life the slopes are
// baked: at 5 km a texel the Himalaya's real slope is a few degrees, which no
// light rakes.
const EARTH_RADIUS = 6371008;
const EARTH_STEEP = 14;

// A float elevation, read whole. elevation(dir, file, w) → Float32Array, w × w/2
async function elevation(dir, file, w) {
  const { data } = await open(dir, file).extractChannel(0).resize(w, w / 2, { kernel: 'lanczos3' }).raw({ depth: 'float' }).toBuffer({ resolveWithObject: true });
  return new Float32Array(data.buffer, data.byteOffset, data.length / 4);
}

// A tangent-space normal map of a sphere from its heights in metres: red
// east, green north (three's convention), the slope taken across the true
// ground distance of a texel at its latitude. normals(h, w, { radius, steep, floor })
// (`floor`: heights under it are level with it: the sea's surface)
export function normals(h, w, { radius, steep, floor = -Infinity }) {
  const ht = w / 2;
  const out = Buffer.alloc(w * ht * 3);
  const at = (x, y) => Math.max(floor, h[Math.min(ht - 1, Math.max(0, y)) * w + ((x + w) % w)]);
  const north = (Math.PI * radius) / ht;
  for (let y = 0; y < ht; y++) {
    const lat = Math.PI * (0.5 - (y + 0.5) / ht);
    const east = ((2 * Math.PI * radius) / w) * Math.max(0.05, Math.cos(lat));
    for (let x = 0; x < w; x++) {
      const dx = ((at(x + 1, y) - at(x - 1, y)) / (2 * east)) * steep;
      const dy = ((at(x, y - 1) - at(x, y + 1)) / (2 * north)) * steep;
      const k = 1 / Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 3;
      out[i] = Math.round((-dx * k * 0.5 + 0.5) * 255);
      out[i + 1] = Math.round((-dy * k * 0.5 + 0.5) * 255);
      out[i + 2] = Math.round((k * 0.5 + 0.5) * 255);
    }
  }
  return out;
}

async function bakeEarth(dir, { big }) {
  console.log('Earth by day (Blue Marble Next Generation, July 2004)');
  const day = 'world.topo.bathy.200407.3x21600x10800.jpg';
  for (const [w, suffix, quality] of COLOUR) {
    await save(open(dir, day).resize(w, w / 2, { kernel: 'lanczos3' }), `earth${suffix}.webp`, { quality });
  }

  // The lights alone: the Black Marble's own dark ground (a deep blue, about
  // 5, 5, 15 of 255 over the open sea and 20, 21, 42 over dark land) would light the whole night side, so
  // it is taken off and what is left is the cities'.
  console.log('Earth by night (Black Marble 2016)');
  for (const [w, suffix, quality] of COLOUR) {
    const lights = open(dir, 'BlackMarble_2016_3km.jpg').resize(w, w / 2, { kernel: 'lanczos3' }).linear([1.35, 1.35, 1.35], [-27, -30, -60]);
    await save(lights, `earth-night${suffix}.webp`, { quality });
  }

  console.log('Earth’s relief and seas (ETOPO 2022, 60 arc-seconds)');
  const etopo = 'ETOPO_2022_v1_60s_N90W180_surface.tif';
  for (const [w, suffix] of [
    [8192, '-8k'],
    [4096, '-4k'],
    [2048, ''],
    [1024, '-sm'],
  ]) {
    const h = await elevation(dir, etopo, w);
    const rgb = normals(h, w, { radius: EARTH_RADIUS, steep: EARTH_STEEP, floor: 0 });
    await save(sharp(rgb, { raw: { width: w, height: w / 2, channels: 3 }, limitInputPixels: false }), `earth-normal${suffix}.webp`, { quality: 92 });
  }
  // Where the sea is (the surface under 0 m), so it catches the sun: smooth
  // sea, rough land, as the map's own roughness was (0.37 and 0.92). Made at
  // the source's size and brought down, so a coast is a soft edge, not a stair.
  const full = await elevation(dir, etopo, 21600);
  const sea = Buffer.alloc(full.length);
  for (let i = 0; i < full.length; i++) sea[i] = full[i] < 0 ? 94 : 235;
  for (const [w, suffix] of [
    [4096, '-4k'],
    [1024, ''],
  ]) {
    await save(sharp(sea, { raw: { width: 21600, height: 10800, channels: 1 }, limitInputPixels: false }).resize(w, w / 2, { kernel: 'lanczos3' }), `earth-rough${suffix}.webp`, { quality: 88 });
  }

  if (big) {
    // 16,384 across is past what a WebP holds (16,383), and as plain RGBA it
    // would take 683 MiB on the card: so KTX2, a quarter of that.
    console.log('Earth by day at 16,384 (KTX2)');
    const tmp = join(dir, 'earth-16k.png');
    await open(dir, day).resize(16384, 8192, { kernel: 'lanczos3' }).png({ compressionLevel: 1 }).toFile(tmp);
    execFileSync(process.execPath, [join(ROOT, 'scripts', 'ktx2.mjs'), 'convert', tmp, '--out', OUT, '--flip', ...BIG_ARGS], { stdio: 'inherit' });
    await rm(tmp);
    await writeFile(join(OUT, 'real16.json'), `${JSON.stringify(['earth'])}\n`);
    console.log(`  earth-16k.ktx2  ${((await stat(join(OUT, 'earth-16k.ktx2'))).size / 1048576).toFixed(2)} MB`);
  }
}
const BIG_ARGS = process.argv.includes('--etc1s') ? ['--etc1s'] : [];

// The scans the deep worlds' paint is modulated by (deepScans.js): read as
// brightness only, so one channel.
async function bakeScans(dir) {
  console.log('The Moon (LROC WAC colour mosaic, SVS CGI Moon Kit)');
  await save(open(dir, 'lroc_color_poles_16k.tif').resize(4096, 2048, { kernel: 'lanczos3' }).greyscale(), 'scan-moon.webp', { quality: 86 });
  console.log('Mars (Viking MDIM 2.1, USGS)');
  await save(open(dir, 'mars_viking_mdim21_clrmosaic_1km.jpg').resize(8192, 4096, { kernel: 'lanczos3' }).greyscale(), 'scan-mars.webp', { quality: 86 });
  console.log('Mercury (MESSENGER MDIS MD3 colour, USGS)');
  await save(open(dir, 'Mercury_MESSENGER_MDIS_Basemap_MD3Color_Mosaic_Global_665m.tif').resize(4096, 2048, { kernel: 'lanczos3' }).greyscale(), 'scan-mercury.webp', { quality: 86 });
}

// The Solar System's other bodies, as bodies: colour and, where a survey
// measured the ground, normals, under public/textures/solar/, every level
// cut from the source and none brought up (docs/assets/solar-bodies.md).
// `steep`: how much steeper than life the slopes are baked, as Earth's are.
const SOLAR = join(ROOT, 'public', 'textures', 'solar');
const BODIES = {
  moon: { colour: 'lroc_color_poles_16k.tif', widths: [8192, 4096, 2048, 1024], float: 'ldem_16.tif', metres: 1000, radius: 1737400, steep: 5, relief: [4096, 2048, 1024] },
  mars: { colour: 'Mars_Viking_ClrMosaic_global_925m.tif', detail: 'mars_viking_mdim21_clrmosaic_1km.jpg', widths: [8192, 4096, 2048, 1024], int16: 'Mars_MGS_MOLA_DEM_mosaic_global_463m.tif', metres: 1, radius: 3396190, steep: 8, relief: [8192, 4096, 2048, 1024] },
  mercury: { colour: 'Mercury_MESSENGER_MDIS_Basemap_BDR_Mosaic_Global_166m.tif', widths: [8192, 4096, 2048, 1024], int16: 'Mercury_Messenger_USGS_DEM_Global_665m_v2.tif', metres: 0.5, radius: 2439400, steep: 5, relief: [8192, 4096, 2048, 1024] },
  venus: { colour: 'Venus_Magellan_C3-MDIR_Colorized_Global_Mosaic_4641m.tif', widths: [8192, 4096, 2048, 1024], int16: 'Venus_Magellan_Topography_Global_4641m_v02.tif', metres: 1, radius: 6051000, steep: 10, relief: [8192, 4096, 2048, 1024] },
  jupiter: { colour: 'PIA07782.tif', widths: [3601, 2048, 1024] },
};
const LABEL = { 8192: '8k', 4096: '4k', 3601: '3k', 2048: '2k', 1024: '1k' };
// A colour mosaic given the fine detail of a sharper mosaic of the same
// ground: each texel's colour times the sharper one's brightness over that
// brightness smoothed (about 0.9 degrees across), so the broad colour stays
// the colour mosaic's own and only what is finer than that comes from the
// other. Mars: Viking's colour mosaic is soft, its MDIM 2.1 mosaic is sharp
// and its colour is not Mars's.
async function sharpened(colour, detail, w) {
  const h = Math.round(w / 2);
  const rgb = await colour.removeAlpha().toColourspace('srgb').raw().toBuffer();
  const fine = await detail.clone().greyscale().raw().toBuffer();
  const broad = await detail.clone().greyscale().blur(Math.max(1, w / 400)).raw().toBuffer();
  const out = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const k = Math.min(1.6, Math.max(0.55, (fine[i] + 4) / (broad[i] + 4)));
    for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.min(255, Math.round(rgb[i * 3 + c] * k));
  }
  return sharp(out, { raw: { width: w, height: h, channels: 3 }, limitInputPixels: false });
}

async function bakeSolar(dir, only) {
  await mkdir(SOLAR, { recursive: true });
  const put = async (img, file, opts) => {
    await img.webp({ effort: 6, ...opts }).toFile(join(SOLAR, file));
    const { width, height } = await sharp(join(SOLAR, file)).metadata();
    console.log(`  solar/${file}  ${width} × ${height}  ${((await stat(join(SOLAR, file))).size / 1048576).toFixed(2)} MB`);
  };
  for (const [name, b] of Object.entries(BODIES)) {
    if (only.length && !only.includes(name)) continue;
    console.log(name);
    for (const w of b.widths) {
      const sized = (file) => open(dir, file).resize(w, Math.round(w / 2), { kernel: 'lanczos3' });
      await put(b.detail ? await sharpened(sized(b.colour), sized(b.detail), w) : sized(b.colour), `${name}-${LABEL[w]}.webp`, { quality: w >= 8192 ? 88 : 86 });
    }
    for (const w of b.relief ?? []) {
      const h = b.int16 ? heights(join(dir, b.int16), w) : await elevation(dir, b.float, w);
      if (b.metres !== 1) for (let i = 0; i < h.length; i++) h[i] *= b.metres;
      const rgb = normals(h, w, { radius: b.radius, steep: b.steep });
      await put(sharp(rgb, { raw: { width: w, height: w / 2, channels: 3 }, limitInputPixels: false }), `${name}-normal-${LABEL[w]}.webp`, { quality: 92 });
    }
  }
}

// The smaller levels of every scan, for Mid (2,048) and Low (1,024): the
// measured three cut from their sources, the other five from Astra's files
// (INOVE's, CC BY 4.0: docs/assets/astra-resolution.md).
const SCAN_SOURCES = {
  moon: 'lroc_color_poles_16k.tif',
  mars: 'mars_viking_mdim21_clrmosaic_1km.jpg',
  mercury: 'Mercury_MESSENGER_MDIS_Basemap_MD3Color_Mosaic_Global_665m.tif',
};
const ASTRA_SCANS = ['jupiter', 'saturn', 'neptune', 'uranus', 'venus_atmosphere'];
async function bakeScanLevels(dir) {
  console.log('The scans’ smaller levels');
  await mkdir(join(OUT, 'scans'), { recursive: true });
  const from = (name) => (SCAN_SOURCES[name] ? open(dir, SCAN_SOURCES[name]) : sharp(join(ROOT, 'public', 'astra', 'explorer', 'assets', `${name}.webp`)));
  for (const name of [...Object.keys(SCAN_SOURCES), ...ASTRA_SCANS]) {
    for (const [w, suffix] of [
      [2048, '-md'],
      [1024, '-sm'],
    ]) {
      await save(from(name).resize(w, w / 2, { kernel: 'lanczos3' }).greyscale(), `scans/${name}${suffix}.webp`, { quality: 84 });
    }
  }
}

const [cmd, dir, ...rest] = process.argv.slice(2);
if (import.meta.url === `file://${process.argv[1]}`) {
  if (!dir || !['fetch', 'verify', 'bake'].includes(cmd)) {
    console.error((await readFile(fileURLToPath(import.meta.url), 'utf8')).split('\n').slice(6, 16).join('\n'));
    process.exit(1);
  }
  if (cmd === 'fetch') await fetchAll(dir);
  else if (cmd === 'verify') await verify(dir);
  else {
    const only = rest.filter((a) => !a.startsWith('--'));
    await mkdir(OUT, { recursive: true });
    if (!only.length || only.includes('earth')) await bakeEarth(dir, { big: rest.includes('--16k') });
    if (only.includes('solar')) await bakeSolar(dir, only.filter((a) => a !== 'solar'));
    else if (!only.length || only.includes('scans')) {
      await bakeScans(dir);
      await bakeScanLevels(dir);
    }
  }
}
