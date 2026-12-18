import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [master, map, source, output] = process.argv.slice(2, 6).map((p) => resolve(p));
const options = process.argv.slice(6);
const candidate = options.includes('--candidate');
const strict = options.includes('--strict');
const candidatePath = join(source, 'src/tatooine/land/planetFootprint.js');
const cubeFootprint = candidate ? (await import(pathToFileURL(candidatePath))).cubeFootprint : null;
const json = (path) => JSON.parse(readFileSync(path, 'utf8'));
const meta = json(join(map, 'meta.json'));
const places = json(join(master, 'planet/places.json')).places;
const version = meta.version;
const radius = meta.radiusM;
const { tile, heightMinM, heightStepM } = meta.tiles;
const totalLevels = 1 + Math.log2(meta.near.faceSamples / tile);
const globalLevels = 1 + Math.log2(meta.planet.faceSamples / tile);
const cellZero = radius * Math.PI / 2 / tile;
const shell = [1, 0.1, 0.01]; // metre probe offsets on either side of the boundary
const limitM = heightStepM + 0.001; // one encoded step plus numerical margin
const engine = join(source, 'src/astra/planet');
const samplerPath = join(engine, 'mapworld.js');
const facePath = join(engine, 'cubeface.js');
const { mapWorld } = await import(pathToFileURL(samplerPath));
const { FACES, faceOf } = await import(pathToFileURL(facePath));
const hash = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const cache = new Map();
let loadedLevel;
function getTile(level, face, j, i) {
  const key = [level, face, j, i].join('/');
  let entry = cache.get(key);
  if (entry === undefined) {
    const path = join(map, 'tiles', String(level), String(face), j + '_' + i + '.h.bin');
    try {
      const bytes = readFileSync(path);
      if (bytes.length !== 2 * tile * tile) throw new Error('Bad tile length: ' + path);
      const values = new Uint16Array(tile * tile);
      for (let k = 0; k < values.length; ++k) values[k] = bytes.readUInt16LE(k * 2);
      entry = values;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      entry = null;
    }
    if (cache.size === 192) cache.delete(cache.keys().next().value);
    cache.set(key, entry);
  }
  if (entry !== null) loadedLevel = level;
  return entry;
}
const world = mapWorld({ R: radius, tile, levels: totalLevels, heightMinM, heightStepM, getTile });
const candidateFootprint = candidate ? cubeFootprint(tile, getTile) : null;
function height(dir, level) {
  loadedLevel = null;
  let metres;
  if (candidateFootprint) {
    const read = candidateFootprint(dir, level);
    if (read) {
      const { tiles, offsets, weights } = read;
      const encoded = weights.reduce((sum, weight, tap) => sum + weight * tiles[tap][offsets[tap]], 0);
      metres = heightMinM + encoded * heightStepM;
    }
  } else {
    metres = world.heightFn(dir, cellZero / 2 ** (level + 0.5));
  }
  if (!Number.isFinite(metres) || !Number.isInteger(loadedLevel) ||
      (level < globalLevels && level !== loadedLevel)) {
    throw new Error(`Missing native height at requested L${level}, reached L${loadedLevel}, direction ${dir}`);
  }
  return { level: loadedLevel, metres };
}
const degrees = 180 / Math.PI;
const normalized = (v) => v.map((x) => x / Math.hypot(...v));
const latlon = ([x, y, z]) => [Math.atan2(y, Math.hypot(x, z)) * degrees, Math.atan2(-z, x) * degrees];
const direction = (lat, lon) => [Math.cos(lat / degrees) * Math.cos(lon / degrees), Math.sin(lat / degrees),
  -Math.cos(lat / degrees) * Math.sin(lon / degrees)];
function cubeDir(face, s, t) {
  const { n, u, v } = FACES[face];
  return normalized(n.map((x, axis) => x + Math.tan(s * Math.PI / 4) * u[axis] + Math.tan(t * Math.PI / 4) * v[axis]));
}
function offsetNormal(dir, axis, sign, metres) {
  return normalized(dir.map((x, a) => x + (a === axis ? sign * metres / radius : 0)));
}
function compare(a, b, level, metres) {
  const first = height(a, level);
  const second = height(b, level);
  return { probeM: metres, faces: [faceOf(a).face, faceOf(b).face], heights: [first, second],
    deltaM: Math.abs(first.metres - second.metres) };
}
function summary(rows) {
  const sorted = rows.slice().sort((a, b) => a.deltaM - b.deltaM);
  return { samples: rows.length, exceeded: rows.filter((r) => r.deltaM > limitM).length,
    medianM: sorted[Math.floor((rows.length - 1) * .5)].deltaM,
    p95M: sorted[Math.floor((rows.length - 1) * .95)].deltaM, worst: sorted.at(-1) };
}
function edgeTests() {
  const all = [];
  for (const level of Array.from({ length: globalLevels }, (_, n) => n)) {
    const samples = Math.min(1024, tile * 2 ** level);
    for (let a = 0; a < 3; ++a) for (let b = a + 1; b < 3; ++b) {
      const c = 3 - a - b;
      for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
        const rows = [];
        const pair = (dir, metres) => [offsetNormal(dir, a, sa, metres), offsetNormal(dir, b, sb, metres)];
        for (let n = 0; n < samples; ++n) {
          const raw = [0, 0, 0];
          raw[a] = sa;
          raw[b] = sb;
          raw[c] = Math.tan((-1 + (2 * n + 1) / samples) * Math.PI / 4);
          const dir = normalized(raw);
          const result = compare(...pair(dir, shell.at(-1)), level, shell.at(-1));
          if (result.faces[0] === result.faces[1]) throw new Error('Edge probes on the same face');
          rows.push({ ...result, latLonDeg: latlon(dir), dir });
        }
        const stats = summary(rows);
        const dir = stats.worst.dir;
        const step = (radius * Math.PI / 2) / (tile * 2 ** level);
        const controlCenter = offsetNormal(dir, a, sa, 2 * step);
        const nearby = shell.map((metres) => compare(offsetNormal(controlCenter, a, sa, metres),
          offsetNormal(controlCenter, a, -sa, metres), level, metres));
        all.push({ level, edge: [a, sa, b, sb], ...stats,
          convergence: shell.map((metres) => compare(...pair(dir, metres), level, metres)), nearby,
          nativeStep: compare(offsetNormal(dir, a, sa, 1.5 * step), offsetNormal(dir, a, sa, 2.5 * step), level, step) });
      }
    }
  }
  return all;
}
function cornerTests() {
  const all = [];
  for (let level = 0; level < globalLevels; ++level) {
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      const dir = normalized([x, y, z]);
      const convergence = shell.map((metres) => {
        const samples = [x, y, z].map((sign, axis) => {
          const offset = offsetNormal(dir, axis, sign, metres);
          return { face: faceOf(offset).face, ...height(offset, level) };
        });
        if (new Set(samples.map((p) => p.face)).size !== 3) throw new Error('Corner probes incomplete');
        const values = samples.map((p) => p.metres);
        return { probeM: metres, samples, deltaM: Math.max(...values) - Math.min(...values) };
      });
      all.push({ level, latLonDeg: latlon(dir), convergence });
    }
  }
  return all;
}
function nearBoundaries() {
  const { face, faceSamples, i0, j0, size } = meta.near;
  const all = [];
  for (let level = globalLevels; level < totalLevels; ++level) {
    const n = tile * 2 ** level;
    const samples = 513;
    const tileCount = 2 ** level;
    const begin = [i0, j0].map((i) => Math.floor(i / faceSamples * tileCount) / tileCount);
    const end = [i0, j0].map((i) => Math.ceil((i + size) / faceSamples * tileCount) / tileCount);
    for (const axis of [0, 1]) for (const side of [-1, 1]) {
      // A complete bilinear read stops at the first or last centre of the loaded tier.
      const at = 2 * (side < 0 ? begin : end)[axis] - 1 - side / n;
      function pair(along, metres) {
        const delta = metres * 4 / (Math.PI * radius);
        const dir = (across) => axis === 0 ? cubeDir(face, across, along) : cubeDir(face, along, across);
        return [dir(at - side * delta), dir(at + side * delta)];
      }
      const rows = Array.from({ length: samples }, (_, k) => {
        const fraction = (k + 1) / (samples + 1);
        const along = 2 * (begin[1 - axis] + fraction * (end[1 - axis] - begin[1 - axis])) - 1;
        const { heights, ...result } = compare(...pair(along, shell.at(-1)), level, shell.at(-1));
        return { ...result, heights, along,
          switched: heights[0].level === level && heights[1].level < level,
          latLonDeg: latlon(axis === 0 ? cubeDir(face, at, along) : cubeDir(face, along, at)) };
      });
      const compared = rows.filter((r) => r.switched);
      all.push({ level, axis, side, probes: rows.length, switched: compared.length,
        ...(compared.length ? summary(compared) : {}),
        convergence: compared.length ? shell.map((metres) => compare(...pair(summary(compared).worst.along, metres), level, metres)) : [] });
    }
  }
  return all;
}
function nearRasterBoundaries() {
  const { face, faceSamples, i0, j0, size } = meta.near;
  const level = totalLevels - 1;
  const begin = [i0, j0];
  const all = [];
  for (const axis of [0, 1]) for (const side of [-1, 1]) {
    const boundary = 2 * (begin[axis] + (side > 0 ? size : 0)) / faceSamples - 1;
    const halfCell = 1 / faceSamples;
    const at = (across, along) => axis === 0 ? cubeDir(face, across, along) : cubeDir(face, along, across);
    const rows = Array.from({ length: size }, (_, k) => {
      const along = 2 * (begin[1 - axis] + k + .5) / faceSamples - 1;
      const [outside, inside, fartherOutside, fartherInside] = [1, -1, 3, -3].map(
        (d) => height(at(boundary + d * side * halfCell, along), level));
      return { latLonDeg: latlon(at(boundary, along)), outside, inside,
        deltaM: Math.abs((3 * (inside.metres - outside.metres) - (fartherInside.metres - fartherOutside.metres)) / 2),
        sampleStepM: Math.abs(inside.metres - outside.metres),
        nearbyStepsM: [Math.abs(fartherOutside.metres - outside.metres), Math.abs(fartherInside.metres - inside.metres)] };
    });
    const sameTier = rows.filter(({ outside, inside }) => outside.level === level && inside.level === level);
    all.push({ axis, side, compared: rows.length, mixedLevel: rows.length - sameTier.length,
      ...(sameTier.length ? summary(sameTier) : {}), combinedTransition: summary(rows) });
  }
  return all;
}
const remote = [
  { id: 'remote-northeast-high', lat: 61, lon: 112 }, { id: 'remote-equator-east', lat: 0, lon: 92 },
  { id: 'remote-southwest', lat: -25, lon: -95 }, { id: 'anchor-antipode', lat: -33.6, lon: -172 },
  { id: 'remote-southern-high', lat: -65, lon: 145 }, { id: 'remote-northwest', lat: 26, lon: -112 },
  { id: 'wrap-north', lat: 45, lon: 180 }, { id: 'wrap-equator', lat: 0, lon: 180 },
  { id: 'wrap-south', lat: -45, lon: 180 }, { id: 'north-pole', lat: 90, lon: 0 }, { id: 'south-pole', lat: -90, lon: 0 }
];
const pointLevels = [...places, ...remote].map(({ id, lat, lon }) => {
  const dir = direction(lat, lon);
  const heights = Array.from({ length: totalLevels }, (_, level) => height(dir, level));
  const transitions = heights.slice(1).map((h, k) => Math.abs(h.metres - heights[k].metres));
  return { id, lat, lon, face: faceOf(dir).face, heights, transitions };
});
const wrapPole = remote.slice(-5).flatMap(({ id, lat, lon }) =>
  Array.from({ length: globalLevels }, (_, level) => ({
    id, level, lat, lon,
    convergence: shell.map((metres) => {
      const deg = metres * degrees / radius;
      const isPole = Math.abs(lat) === 90;
      const isWrapCubeEdge = Math.abs(lat) === 45;
      const a = isPole ? direction(lat - Math.sign(lat) * deg, 0) : direction(lat, lon - deg);
      const b = isPole ? direction(lat - Math.sign(lat) * deg, 180) : direction(lat, lon + deg);
      const result = compare(a, b, level, metres);
      return { ...result, isWrapCubeEdge };
    })
  })));
const pilot = [
  { label: 'P0a face0/face5 same boundary', face: 0, row: 3637, s: 1 },
  { label: 'P0a mgr-ground gravel control', face: 0, row: 3712, s: 1 },
  { label: 'P0a face5 local tile column 1/2', face: 5, row: 1824, s: -0.75 }
].map(({ label, face, row, s }) => {
  const level = globalLevels - 1;
  const [lat, lon] = latlon(cubeDir(face, s, -1 + (2 * row + 1) / meta.planet.faceSamples));
  return { label, level, lat, lon, convergence: shell.map((metres) => {
    const deg = metres * degrees / radius;
    return compare(direction(lat, lon - deg), direction(lat, lon + deg), level, metres);
  }) };
});
const flags = { control: 'legacy face-clamp', level: 0, lat: 0, lon: 45, deliberatelyInjectedM: 10 };
const controlNormal = direction(flags.lat, flags.lon);
const controlDirections = [offsetNormal(controlNormal, 0, 1, 0.01), offsetNormal(controlNormal, 2, -1, 0.01)];
const controlFaces = controlDirections.map((dir) => faceOf(dir).face);
const baselineControl = controlDirections.map((dir) => world.heightFn(dir, cellZero));
const faultWorld = mapWorld({ R: radius, tile, levels: 1, heightMinM, heightStepM,
  getTile(level, face, j, i) {
    const data = getTile(level, face, j, i);
    return data && face === controlFaces[1] ? data.map((v) => v + Math.round(flags.deliberatelyInjectedM / heightStepM)) : data;
  } });
const altered = controlDirections.map((dir) => faultWorld.heightFn(dir, cellZero));
const detectedM = altered[1] - altered[0] - (baselineControl[1] - baselineControl[0]);
if (Math.abs(detectedM - flags.deliberatelyInjectedM) > 1e-8) throw new Error('Injected edge fault was missed');

const result = {
  map: version, sampler: candidate ? 'draft cubeFootprint via planetTiles heightFn' : 'producer mapWorld heightFn', radius, limitM, shell, node: process.version,
  inputs: { map: hash(join(map, 'meta.json')), places: hash(join(master, 'planet/places.json')),
    sampler: hash(samplerPath), cubeface: hash(facePath),
    ...(candidate ? { cubeFootprint: hash(candidatePath), planetTiles: hash(join(source, 'src/tatooine/land/planetTiles.js')) } : {}) },
  heightOnly: true,
  injectedControl: { ...flags, detectedM },
  edges: edgeTests(), corners: cornerTests(), wrapPole, pointLevels, pilot,
  nearFallback: nearBoundaries(), nearRasterBoundary: nearRasterBoundaries()
};
result.gates = {
  edgeProbesAbove: result.edges.reduce((sum, group) => sum + group.exceeded, 0),
  cornerGroupsAbove: result.corners.filter((group) => group.convergence.at(-1).deltaM > limitM).length,
  wrapPoleGroupsAbove: wrapPole.filter((group) => group.convergence.at(-1).deltaM > limitM).length,
  nearFallbackProbesAbove: result.nearFallback.reduce((sum, group) => sum + (group.exceeded ?? 0), 0),
};
mkdirSync(output, { recursive: true });
writeFileSync(join(output, candidate ? 'sampler-draft.json' : 'sampler.json'), JSON.stringify(result, null, 2) + '\n');
if (strict && Object.values(result.gates).some((count) => count > 0)) process.exitCode = 1;
