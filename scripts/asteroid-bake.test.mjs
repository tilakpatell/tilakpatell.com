import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { LADDER, ROCKS, baseColour, buildGlb, cutLevel, inspectGlb, ladderFor, manifest, packGlb, parseArgs, withoutFlaps } from './asteroid-bake.mjs';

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
    expect(() => parseArgs(['vesta'])).toThrow(/name a rock/);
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
