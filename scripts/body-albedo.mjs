// A big body's surface colour from its mission's global mosaic: the brightness of each place on it, read by the
// shader from the place's direction in the body's own frame (rock.js's rockHook `albedo`). Dawn's Framing Camera
// mosaics of Ceres and Vesta, from USGS Astrogeology's archive (DLR's and the Dawn team's, NASA science data), are
// equirectangular, planetocentric, longitude east from 0 at the left edge, north up.
//
//   node scripts/body-albedo.mjs <id> [--dir scripts/.cache/body-albedo]
//
// It fetches the mosaic (curl, into <dir>/src/<id>/, data written and read, never run), checks it against its MD5,
// and writes public/models/universe/rocks/<id>-albedo-<width>.jpg at 4096 and 2048 wide (grey, the mosaic's own
// tones) and <id>-albedo.json: the files, the mean brightness the shader divides by (so the body keeps its measured
// albedo, `color`, and the map gives only how each place differs from it), the projection and the credit.
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = path.join(ROOT, 'public/models/universe/rocks');
const BUCKET = 'https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/';

export const MOSAICS = {
  ceres: {
    file: 'Ceres_Dawn_FC_DLR_global_20ppd_Oct2015.tif',
    md5: '6c11580eaa3aac698db295474414c279',
    // (the label: CenterLongitude 180, UpperLeftCornerX −1,476,600 m at 400 m a pixel: the left edge is longitude 0)
    projection: { kind: 'equirectangular', longitude: 'east, 0 at the left edge', latitude: 'planetocentric, 90 at the top' },
    credit: 'Ceres global mosaic, Dawn Framing Camera: NASA/JPL-Caltech/UCLA/MPS/DLR/IDA; mosaic by T. Roatsch, DLR (October 2015), via USGS Astrogeology',
    licence: 'NASA science data (public domain)',
    west: 0,
  },
  vesta: {
    file: 'Vesta_Dawn_FC_HAMO_Mosaic_Global_74ppd.tif',
    md5: '8980eeeb3d287644f5089fb7538001aa',
    // (the label: CenterLongitude 0, longitude -180 to 180 east. Its longitudes are the frame of Dawn's shape model
    // (dawn_vesta_grv_icq0512_v1, 2025) to within a degree, measured: the edge strength of the mosaic against that of
    // the shape's radius, correlated at every half-degree shift, peaks at -1 degree (0.079, against a median of
    // -0.014), and mirrored has no peak; so no Claudia offset is applied)
    projection: { kind: 'equirectangular', longitude: 'east, -180 at the left edge', latitude: 'planetocentric, 90 at the top' },
    credit: 'Vesta global mosaic, Dawn Framing Camera HAMO: NASA/JPL-Caltech/UCLA/MPS/DLR/IDA; mosaic by DLR (December 2013), via USGS Astrogeology',
    licence: 'NASA science data (public domain)',
    west: -180,
  },
};

const md5 = (file) => crypto.createHash('md5').update(fs.readFileSync(file)).digest('hex');

async function main(argv) {
  const id = argv[0];
  const at = argv.indexOf('--dir');
  const dir = path.resolve(at > 0 ? argv[at + 1] : path.join(ROOT, 'scripts/.cache/body-albedo'));
  const mosaic = MOSAICS[id];
  if (!mosaic) throw new Error(`name a body: ${Object.keys(MOSAICS).join(', ')}`);
  const file = path.join(dir, 'src', id, mosaic.file);
  if (!fs.existsSync(file)) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const got = spawnSync('curl', ['--fail', '--silent', '--show-error', '--location', '--retry', '5', '--output', `${file}.part`, BUCKET + mosaic.file], { stdio: 'inherit' });
    if (got.status !== 0) throw new Error(`could not fetch ${BUCKET + mosaic.file}`);
    fs.renameSync(`${file}.part`, file);
  }
  if (md5(file) !== mosaic.md5) throw new Error(`${file} is not the mosaic named (md5 differs): delete it and run again`);
  sharp.cache(false);
  const levels = [];
  for (const width of [4096, 2048]) {
    const name = `${id}-albedo-${width}.jpg`;
    // (grey, linear in the mosaic's own tones; the full sphere, 2:1)
    const bytes = await sharp(file, { limitInputPixels: false }).greyscale().resize(width, width / 2, { fit: 'fill', kernel: 'lanczos3' }).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
    fs.writeFileSync(path.join(OUT, name), bytes);
    levels.push({ file: name, width, height: width / 2, bytes: bytes.length });
  }
  // the mean brightness, over the sphere's area (each row by the cosine of its latitude), from the smaller map
  const { data, info } = await sharp(path.join(OUT, levels[1].file)).greyscale().raw().toBuffer({ resolveWithObject: true });
  let sum = 0;
  let weight = 0;
  for (let y = 0; y < info.height; y++) {
    const w = Math.cos(((y + 0.5) / info.height - 0.5) * Math.PI);
    for (let x = 0; x < info.width; x++) {
      sum += data[y * info.width + x] * w;
      weight += w;
    }
  }
  const record = { id, source: { file: mosaic.file, url: BUCKET + mosaic.file, md5: mosaic.md5, licence: mosaic.licence, credit: mosaic.credit }, projection: mosaic.projection, west: mosaic.west, mean: Number((sum / weight / 255).toFixed(4)), levels };
  fs.writeFileSync(path.join(OUT, `${id}-albedo.json`), `${JSON.stringify(record, null, 2)}\n`);
  console.log(JSON.stringify(record));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
