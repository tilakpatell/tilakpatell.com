// node scripts/astra-catalogs.mjs <Astra assets folder>
// The packed float records are consumed directly as interleaved GL attributes.
import { readFile, mkdir, writeFile, copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import sharp from 'sharp';

const source = process.argv[2];
if (!source) throw new Error('Supply the Astra assets directory containing hyg.gz and galaxies.gz');
const output = new URL('../public/astra/sky/', import.meta.url);
await mkdir(output, { recursive: true });
const catalog = async (name) => JSON.parse(gunzipSync(await readFile(join(source, name + '.gz'))));
const rad = Math.PI / 180;

// Equatorial J2000 to the existing sky survey's frame: X points to the
// Galactic centre, +Y to the south Galactic pole, +Z to longitude 90°.
function galactic(x, y, z) {
  return [-.05487556*x - .87343709*y - .48383502*z,
    .86766615*x + .19807637*y - .45598378*z,
    .49410943*x - .44482963*y + .74698224*z];
}
// Astra's temperature estimate from the colour index and its Kelvin tint.
function starColour(index) {
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const t = Math.min(400, Math.max(17, index == null ? 57.72 : 46 * (1/(.92*index+1.7) + 1/(.92*index+.62))));
  return [t <= 66 ? 1 : clamp(1.29294*(t-60)**-.1332),
    clamp(t <= 66 ? .39008*Math.log(t)-.63184 : 1.1299*(t-60)**-.07551),
    t >= 66 ? 1 : t <= 19 ? 0 : clamp(.5432*Math.log(t-10)-1.1963)];
}
function star(row) {
  const [, , , x, z, negY, , abs, index] = row;
  return [...galactic(x, -negY, z), abs, ...starColour(index)];
}
function galaxy([id, ra, dec, major, minor, pa, hub]) {
  const lon = ra * rad, lat = dec * rad, angle = pa * rad;
  const c = Math.cos(lon), s = Math.sin(lon), h = Math.cos(lat), v = Math.sin(lat);
  const dir = galactic(h*c, h*s, v);
  const n = Math.cos(angle), e = Math.sin(angle);
  const axis = galactic(-n*v*c - e*s, -n*v*s + e*c, n*h);
  const extent = Math.tan(major / 120 * rad);
  const type = /^E|^S[AB]*0/.test(hub) ? 0 : /^SB|^SAB/.test(hub) ? 2 : /^S/.test(hub) ? 1 : 3;
  return [...dir, ...axis.map((a) => a * extent), (minor || major)/major, type, Number.parseInt(id.split(' ')[1], 10)];
}
async function pack(name, rows, project) {
  const values = new Float32Array(rows.flatMap(project));
  if (!values.every(Number.isFinite)) throw new Error('Bad catalogue row in ' + name);
  await writeFile(new URL(name + '.bin', output), Buffer.from(values.buffer));
  console.log(name, rows.length, 'rows,', values.byteLength, 'bytes');
}
const stars = await catalog('hyg');
const galaxies = (await catalog('galaxies')).sort((a, b) => b[3] - a[3]);
for (const level of ['high', 'ultra']) {
  await pack('hyg-' + level, level === 'ultra' ? stars : stars.filter((row) => row[6] <= 7), star);
  await pack('ngc-' + level, level === 'ultra' ? galaxies : galaxies.filter((row) => row[3] >= 2), galaxy);
}
const map = join(source, 'stars_milky_way.webp');
await copyFile(map, new URL('milky-way-8k.webp', output));
await sharp(map).resize(4096, 2048).webp({ quality: 94 }).toFile(fileURLToPath(new URL('milky-way-4k.webp', output)));
