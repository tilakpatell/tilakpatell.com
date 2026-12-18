import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [web, source, samplerProof, output] = process.argv.slice(2).map((path) => resolve(path));
const loadJson = async (path) => JSON.parse(await readFile(path, 'utf8'));
const meta = await loadJson(join(web, 'meta.json'));
const metaHash = createHash('sha256').update(await readFile(join(web, 'meta.json'))).digest('hex');
const coverage = await loadJson(join(web, 'coverage.json'));
const baseline = await loadJson(samplerProof);
const lib = join(source, 'src/tatooine/land');
const files = ['planetTiles.js', 'planetSurface.js', 'planetFootprint.js', 'png.js'];
const hashes = Object.fromEntries(await Promise.all(files.map(async (file) => [
  file, createHash('sha256').update(await readFile(join(lib, file))).digest('hex')
])));
const { planetSource } = await import(pathToFileURL(join(lib, 'planetTiles.js')));
const cellZero = meta.radiusM * Math.PI / 2 / meta.tiles.tile;
const globalLevel = Math.log2(meta.planet.faceSamples / meta.tiles.tile);
const witnesses = baseline.edges.filter((item) => item.level === globalLevel);
const expected = new Set();
for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) {
  for (const sa of [-1, 1]) for (const sb of [-1, 1]) expected.add([a, sa, b, sb].join(','));
}
if (baseline.map !== meta.version || baseline.inputs?.map !== metaHash ||
    !Number.isFinite(baseline.limitM) || baseline.limitM <= 0 ||
    baseline.shell?.join(',') !== '1,0.1,0.01' ||
    witnesses.length !== 12 || witnesses.some((entry) =>
      !expected.delete(entry.edge?.join(',')) || entry.worst?.dir?.length !== 3 ||
      !entry.worst.dir.every(Number.isFinite))) {
  throw new Error('Expected 12 uniquely identified native-height edge witnesses from matching map metadata');
}
let selected;
const planet = planetSource({
  meta, coverage,
  // One direction per complete runtime tile lets the raster and material readers
  // sample exactly the same location at the specified native global level.
  ch: { toDir(_x, _z, out) { selected.forEach((value, axis) => { out[axis] = value; }); } },
  async fetchBytes(path) {
    const buffer = await readFile(join(web, path));
    return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  }
});
async function sample(dir, level) {
  selected = dir;
  const tile = await planet.tile({ x0: 0, z0: 0, step: cellZero / 2 ** (level + 0.5) });
  const channels = [tile.masks[0], tile.masks[3], tile.masks[3 * tile.weather.length],
    tile.masks[2], ...tile.weather.slice(0, 4)];
  if (!Number.isFinite(tile.h[0]) || channels.length !== 8 || !channels.every(Number.isFinite)) {
    throw new Error('Incomplete height or mask read from draft runtime');
  }
  return { heightM: tile.h[0], channels,
    windMS: channels.slice(5, 7).map((code) => (code - 128) * meta.masks.windStepMS) };
}
function displaced(dir, axis, sign, probeM) {
  const result = dir.map((value, index) => value + (axis === index ? sign * probeM / meta.radiusM : 0));
  return result.map((value) => value / Math.hypot(...result));
}
const rows = [];
for (const entry of witnesses) {
  const [a, aSign, b, bSign] = entry.edge;
  const readings = [];
  for (const probeM of baseline.shell) {
    const left = await sample(displaced(entry.worst.dir, a, aSign, probeM), globalLevel);
    const right = await sample(displaced(entry.worst.dir, b, bSign, probeM), globalLevel);
    readings.push({ probeM, left, right, heightDeltaM: Math.abs(left.heightM - right.heightM),
      absChannelDeltas: left.channels.map((code, index) => Math.abs(code - right.channels[index])) });
  }
  const exact = await sample(entry.worst.dir, globalLevel);
  rows.push({ latLonDeg: entry.worst.latLonDeg, faces: entry.worst.faces, exact, readings });
}
const continuousGate = 1;
const exceeded = rows.filter(({ readings }) => readings.at(-1).heightDeltaM > baseline.limitM ||
  readings.at(-1).absChannelDeltas.slice(0, 7).some((delta) => delta > continuousGate)).length;
const proof = { version: meta.version, globalLevel, dimensions: [meta.tiles.tile, meta.tiles.tile],
  method: 'draft planetSource.tile using published web exporter bytes and exact controlled directions',
  hashes, maskChannels: meta.masks.channels, heightGateM: baseline.limitM,
  continuousGate, exceeded, provinceCategorical: true, rows };
await writeFile(output, JSON.stringify(proof, null, 2) + '\n');
if (exceeded) process.exitCode = 1;
