// Bakes the lot tables of the districts round a place into files, as a build machine would for a
// world's capital and landing zones, and says what they weigh and how long the rules took: the
// numbers behind "what is baked ahead and what is made on the device". Writes under lab/ (not kept).
//   node scripts/city-bake.mjs --districts 25 --rise 3 --levels 150 --shafts --out lab/city-bake
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { gridOf } from '../src/astra/city/city.js';
import { districtAt } from '../src/astra/city/districts.js';
import { nearDistricts, packDistrict } from '../src/astra/city/pack.js';
import { decodeTable, encodeTable, tableName } from '../src/astra/city/store.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const has = (k) => process.argv.includes('--' + k);
const count = Number(arg('districts', 25)), out = arg('out', 'lab/city-bake');
const capital = (() => { const v = [0.43, 0.5, -0.75], l = Math.hypot(...v); return v.map((x) => x / l); })();
const g = gridOf({ extent: 'planet', seed: Number(arg('seed', 7)), age: 0.3, rise: Number(arg('rise', 3)), levels: Number(arg('levels', 150)), shafts: has('shafts'), skylanes: true, capital: { direction: capital } }, 6120);
let bytes = 0, zipped = 0, lots = 0, ms = 0;
const kinds = {};
for (const { district } of nearDistricts(g, capital, count, districtAt)) {
  const t0 = performance.now(), packed = packDistrict(district, g), file = encodeTable(packed, district, 'test');
  ms += performance.now() - t0;
  const back = decodeTable(file);
  if (!back || back.count !== packed.count || back.dir.length !== packed.dir.length) throw new Error('a table did not read back as written');
  const path = join(out, tableName('test', district));
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, Buffer.from(file));
  bytes += file.byteLength; zipped += gzipSync(Buffer.from(file)).length; lots += packed.count; kinds[district.kind] = (kinds[district.kind] || 0) + 1;
}
const mb = (n) => (n / 1048576).toFixed(1);
console.log(`${count} districts round a capital (${Object.entries(kinds).map(([k, n]) => `${n} ${k}`).join(', ')}): ${lots} lots and bridges, ${mb(bytes)} MB as written, ${mb(zipped)} MB gzipped, ${(ms / count).toFixed(0)} ms a district for the rules (one thread, Node)`);
console.log(`a district: ${mb(bytes / count)} MB, ${mb(zipped / count)} MB gzipped. A whole planet of ${6 * g.nd * g.nd} districts would be ${(zipped / count * 6 * g.nd * g.nd / 2 ** 40).toFixed(1)} TB gzipped: a planet is made on the device, a capital can be baked.`);
