import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { GENERATED, GENERATOR_VERSION, LADDER, ROCKS, baseColour, buildGlb, cutLevel, inspectGlb, ladderFor, manifest, packGlb, parseArgs, powerLawSizes, rockPlan, stream, withoutFlaps } from './asteroid-bake.mjs';

// a globe unwrapped as a map: one seam down the back (the first and last
// column are the same places with u 0 and u 1), a fan of slivers at each pole
function globe(columns = 48, rows = 24) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const polar = (row / rows) * Math.PI;
      const around = (column % columns) / columns * 2 * Math.PI;
      positions.push(Math.sin(polar) * Math.cos(around), Math.cos(polar), Math.sin(polar) * Math.sin(around));
      uvs.push(column / columns, row / rows);
    }
  }
  const at = (row, column) => row * (columns + 1) + column;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      if (row > 0) indices.push(at(row, column), at(row, column + 1), at(row + 1, column));
      if (row < rows - 1) indices.push(at(row, column + 1), at(row + 1, column + 1), at(row + 1, column));
    }
  }
  return { positions: Float32Array.from(positions), uvs: Float32Array.from(uvs), indices: Uint32Array.from(indices) };
}

// the frame a unit globe has: the normal is the place, the tangent runs east
function framed(mesh) {
  const count = mesh.positions.length / 3;
  const normals = new Float32Array(mesh.positions);
  const tangents = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const around = Math.atan2(mesh.positions[i * 3 + 2], mesh.positions[i * 3]);
    tangents.set([-Math.sin(around), 0, Math.cos(around), 1], i * 4);
  }
  return { ...mesh, normals, tangents };
}

const flat = (size, grey) => sharp({ create: { width: size, height: size, channels: 3, background: { r: grey, g: grey, b: grey } } }).webp({ quality: 90 }).toBuffer();

describe('the ladder', () => {
  it('is the design’s five levels, the cheaper three on the 30,000-triangle layout', () => {
    expect(LADDER.map((level) => level.triangles)).toEqual([150000, 30000, 6000, 1200, 250]);
    expect(LADDER.map((level) => level.size)).toEqual([4096, 2048, 1024, 512, 512]);
    expect(ladderFor(3145728)).toEqual(LADDER);
  });

  it('leaves out what a coarse source cannot fill, and gives the first level left the layout', () => {
    expect(ladderFor(12288)).toEqual([
      { triangles: 6000, size: 1024, fine: 4, own: true },
      { triangles: 1200, size: 512, fine: 4, from: 6000 },
      { triangles: 250, size: 512, fine: 4, from: 6000 },
    ]);
  });
});

describe('parseArgs', () => {
  it('reads a rock and its switches, and installs or fetches nothing unasked', () => {
    expect(parseArgs(['bennu'])).toMatchObject({ id: 'bennu', setup: false, fetch: false, small: false, aoSamples: 128 });
    expect(parseArgs(['bennu', '--small', '--dir', '/tmp/x', '--ao-samples', '256'])).toMatchObject({ small: true, dir: '/tmp/x', aoSamples: 256 });
  });

  it('refuses a rock it has no source for, and a switch it does not know', () => {
    expect(() => parseArgs(['no-such-rock'])).toThrow(/name a rock/);
    expect(() => parseArgs(['bennu', '--gpu'])).toThrow(/unknown option/);
  });
});

describe('cutLevel', () => {
  it('reaches its count with vertices of the mesh it was cut from, each with its own UV', async () => {
    const mesh = globe();
    const cut = await cutLevel(mesh, 300);
    const triangles = cut.indices.length / 3;
    expect(triangles).toBeLessThanOrEqual(300);
    expect(triangles).toBeGreaterThan(150);
    const before = new Set();
    for (let i = 0; i < mesh.positions.length / 3; i++) before.add([...mesh.positions.subarray(i * 3, i * 3 + 3), ...mesh.uvs.subarray(i * 2, i * 2 + 2)].join(' '));
    for (let i = 0; i < cut.positions.length / 3; i++) expect(before.has([...cut.positions.subarray(i * 3, i * 3 + 3), ...cut.uvs.subarray(i * 2, i * 2 + 2)].join(' '))).toBe(true);
    // every vertex left is drawn
    expect(new Set(cut.indices).size).toBe(cut.positions.length / 3);
  });
});

describe('withoutFlaps', () => {
  it('drops two triangles back to back, across a seam too, and one with two corners in one place', () => {
    // vertex 4 is where vertex 2 is (a seam); 0 1 2 and 1 0 4 are one fin
    const place = Uint32Array.from([0, 1, 2, 3, 2]);
    const indices = Uint32Array.from([0, 1, 2, 1, 0, 4, 0, 1, 3, 2, 4, 3]);
    expect([...withoutFlaps(indices, place)]).toEqual([0, 1, 3]);
  });
});

describe('buildGlb', () => {
  const level = async () => ({
    id: 'pebble',
    ...framed(globe(16, 8)),
    images: { baseColour: await baseColour(), normal: await flat(64, 128), orm: await flat(32, 255), height: await flat(16, 0) },
    height: { scale: 0.25, offset: -0.125 },
    credit: 'Shape model: nobody',
  });

  it('writes a level a loader reads back: the mesh, four pictures and where the height is', async () => {
    const bytes = await buildGlb(await level());
    const read = await inspectGlb(bytes);
    expect(read.triangles).toBe(16 * 2 * 7);
    expect(read.attributes.sort()).toEqual(['NORMAL', 'POSITION', 'TANGENT', 'TEXCOORD_0']);
    expect(read.extensionsRequired.sort()).toEqual(['EXT_meshopt_compression', 'EXT_texture_webp', 'KHR_mesh_quantization']);
    expect(Object.fromEntries(Object.entries(read.textures).map(([name, texture]) => [name, texture.size[0]]))).toEqual({ baseColour: 4, normal: 64, orm: 32, height: 16 });
    expect(read.slots).toEqual({ baseColour: 'baseColour', normal: 'normal', occlusion: 'orm', metallicRoughness: 'orm' });
    expect(read.height).toEqual({ index: 3, texCoord: 0, scale: 0.25, offset: -0.125, image: 'height' });
    for (const length of [...read.normalLength, ...read.tangentLength]) expect(length).toBeCloseTo(1, 2);
  });

  it('writes the same bytes from the same level', async () => {
    const [once, again] = [await buildGlb(await level()), await buildGlb(await level())];
    expect(Buffer.compare(Buffer.from(once), Buffer.from(again))).toBe(0);
  });
});

describe('baseColour', () => {
  it('is one flat mid grey: nothing baked into colour', async () => {
    const { data, info } = await sharp(await baseColour()).raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([4, 4]);
    for (const value of data) expect(Math.abs(value - 128)).toBeLessThanOrEqual(1);
  });
});

describe('packGlb', () => {
  it('pads both chunks to four bytes and states the whole length', () => {
    const bytes = packGlb({ asset: { version: '2.0' } }, new Uint8Array(5));
    const view = new DataView(bytes.buffer);
    expect(view.getUint32(0, true)).toBe(0x46546c67);
    expect(view.getUint32(8, true)).toBe(bytes.length);
    expect(bytes.length % 4).toBe(0);
    const text = view.getUint32(12, true);
    expect(JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + text)))).toEqual({ asset: { version: '2.0' } });
    expect(view.getUint32(20 + text, true)).toBe(8);
  });
});

describe('manifest', () => {
  it('carries the source’s licence and credit and each level’s file and size', () => {
    const source = { file: 'bennu.bds', bytes: 10, sha256: 'ab', plates: 12, vertices: 8, units: 'km', meanRadiusM: 244.6212549, boundingRadius: 1.18613142, extent: [2.3, 2.0, 2.2], principalAxes: [2.3, 2.2, 2.0], principalAxesM: [563, 538, 495] };
    const levels = [{ file: 'bennu-250.glb', target: 250, triangles: 248, vertices: 216, bytes: 57372, uv: 'shared with 30000', charts: 36, textures: { baseColour: 4, normal: 512, orm: 512, height: 512 }, height: { scale: 0.1328435604, offset: -0.0375900308 }, occlusionMean: 0.99 }];
    const record = manifest({ id: 'bennu', rock: ROCKS.bennu, source, levels });
    expect(record.source).toMatchObject({ plates: 12, licenceUrl: 'https://science.data.nasa.gov/about/license', credit: 'Shape model: NASA/Goddard/University of Arizona (OSIRIS-REx), via NAIF' });
    expect(record.source.url.endsWith('/bennu.bds')).toBe(true);
    expect(record.meanRadiusM).toBe(244.621);
    expect(record.levels[0]).toMatchObject({ file: 'bennu-250.glb', triangles: 248, bytes: 57372, height: { scale: 0.132844, offset: -0.03759 } });
  });
});

describe('stream', () => {
  it('gives the same numbers from the same seed and label, between 0 and 1, and others from another label', () => {
    const [a, b, c] = [stream(7, 'craters'), stream(7, 'craters'), stream(7, 'boulders')];
    const first = Array.from({ length: 200 }, () => a());
    expect(Array.from({ length: 200 }, () => b())).toEqual(first);
    expect(Array.from({ length: 200 }, () => c())).not.toEqual(first);
    for (const value of first) expect(value >= 0 && value < 1).toBe(true);
    const mean = first.reduce((sum, value) => sum + value, 0) / first.length;
    expect(mean).toBeGreaterThan(0.4);
    expect(mean).toBeLessThan(0.6);
  });
});

describe('powerLawSizes', () => {
  const sizes = powerLawSizes(2000, 0.02, 0.45, 2.5, stream(1, 'sizes'));

  it('keeps every size inside its limits, largest first', () => {
    expect(sizes).toHaveLength(2000);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(0.02);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(0.45);
    for (let i = 1; i < sizes.length; i++) expect(sizes[i]).toBeLessThanOrEqual(sizes[i - 1]);
  });

  it('follows the cumulative law: N(>D) falls as D to the -2.5', () => {
    const above = (size) => sizes.filter((value) => value > size).length;
    // twice the size, 2^-2.5 as many (the cut-off at the top takes a hair more)
    const slope = Math.log(above(0.08) / above(0.04)) / Math.log(2);
    expect(slope).toBeGreaterThan(-2.75);
    expect(slope).toBeLessThan(-2.3);
  });

  it('always has its few large ones: one size from each equal share of the law', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const drawn = powerLawSizes(220, 0.02, 0.45, 2.5, stream(seed, 'sizes'));
      expect(drawn[0]).toBeGreaterThan(0.16);
      expect(drawn[2]).toBeGreaterThan(0.1);
      expect(drawn.filter((value) => value < 0.03).length).toBeGreaterThan(120);
    }
  });
});

describe('rockPlan', () => {
  it('draws a fragment’s proportions inside the measured range, whatever the seed', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const [long, middle, short] = rockPlan(seed, { ...GENERATED, craters: 0, boulders: 0 }).axes;
      expect(long).toBe(1);
      expect(middle).toBeGreaterThanOrEqual(0.6);
      expect(middle).toBeLessThanOrEqual(0.85);
      expect(short / middle).toBeGreaterThanOrEqual(0.6 - 1e-6);
      expect(short / middle).toBeLessThanOrEqual(0.9 + 1e-6);
    }
  });

  it('is the same plan from the same seed, and another from another', () => {
    const small = { ...GENERATED, craters: 40, boulders: 200 };
    expect(JSON.stringify(rockPlan(11, small))).toBe(JSON.stringify(rockPlan(11, small)));
    expect(JSON.stringify(rockPlan(12, small))).not.toBe(JSON.stringify(rockPlan(11, small)));
  });

  it('plans what the parameters ask for: facets that face apart, craters and boulders inside their sizes, the one great block', () => {
    const plan = rockPlan(ROCKS['frag-a'].seed, ROCKS['frag-a'].parameters, 180);
    expect(plan).toMatchObject({ version: GENERATOR_VERSION, seed: ROCKS['frag-a'].seed, meanRadiusM: 180, frequency: GENERATED.frequency });
    expect(plan.facets.length).toBeGreaterThanOrEqual(3);
    expect(plan.facets.length).toBeLessThanOrEqual(6);
    for (const [i, a] of plan.facets.entries()) {
      expect(Math.hypot(...a.normal)).toBeCloseTo(1, 4);
      for (const b of plan.facets.slice(i + 1)) expect(a.normal[0] * b.normal[0] + a.normal[1] * b.normal[1] + a.normal[2] * b.normal[2]).toBeLessThan(0.4 + 1e-4);
    }
    expect(plan.craters).toHaveLength(GENERATED.craters);
    for (const crater of plan.craters) {
      expect(crater.diameter).toBeGreaterThanOrEqual(0.02);
      expect(crater.diameter).toBeLessThanOrEqual(0.45);
      expect(crater.depth).toBeGreaterThanOrEqual(0.12);
      expect(crater.depth).toBeLessThanOrEqual(0.15);
    }
    expect(plan.boulders).toHaveLength(GENERATED.boulders + 1);
    expect(plan.boulders[0].diameter).toBe(GENERATED.largestBoulder);
    for (const boulder of plan.boulders.slice(1)) expect(boulder.diameter).toBeLessThanOrEqual(GENERATED.boulderDiameter[1]);
  });
});

describe('manifest, of a generated rock', () => {
  it('says how it was made instead of where it was fetched', () => {
    const source = { kind: 'generated', generator: GENERATOR_VERSION, sha256: 'cd', plates: 1280, vertices: 642, meanRadiusM: 180, boundingRadius: 1.6, extent: [2.9, 1.7, 2.3], principalAxes: [3.1, 2.3, 1.7], principalAxesM: [558, 414, 306] };
    const record = manifest({ id: 'frag-a', rock: ROCKS['frag-a'], source, levels: [] });
    expect(record.source).toEqual({ kind: 'generated', seed: ROCKS['frag-a'].seed, parameters: GENERATED, generator: GENERATOR_VERSION, sha256: 'cd', plates: 1280, vertices: 642, licence: 'made for this site' });
    expect(record.meanRadiusM).toBe(180);
  });
});

// The generator itself is Python and needs the worker's venv, which a fresh
// checkout does not have: there this is skipped, and `--small` is its trial.
const python = path.resolve(process.env.ASTEROID_BAKE_DIR || 'scripts/.cache/asteroid-bake', 'venv/bin/python');

describe.skipIf(!fs.existsSync(python))('bake.py generate', () => {
  it('makes the same closed mesh twice from one plan', () => {
    const plan = rockPlan(5, { ...GENERATED, frequency: 8, craters: 12, boulders: 40 }, 180);
    const made = [0, 1].map(() => {
      const work = fs.mkdtempSync(path.join(os.tmpdir(), 'asteroid-bake-'));
      fs.writeFileSync(path.join(work, 'plan.json'), JSON.stringify(plan));
      const run = spawnSync(python, ['-I', 'scripts/asteroid-bake/bake.py', 'generate', '--plan', path.join(work, 'plan.json'), '--work', work], { encoding: 'utf8' });
      expect(run.status, run.stderr).toBe(0);
      const source = JSON.parse(fs.readFileSync(path.join(work, 'source.json'), 'utf8'));
      fs.rmSync(work, { recursive: true });
      return source;
    });
    expect(made[0].sha256).toBe(made[1].sha256);
    expect(made[0]).toMatchObject({ kind: 'generated', seed: 5, plates: 20 * 8 * 8, vertices: 10 * 8 * 8 + 2, windingFlipped: false, meanRadiusM: 180 });
  });
});
