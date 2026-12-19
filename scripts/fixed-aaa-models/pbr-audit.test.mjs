// @vitest-environment node
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { analyzeGlb, auditGlbDirectory, auditGlbFile, parseGlbJson } from './pbr-audit.mjs';

function glb(json) {
  let text = JSON.stringify(json);
  text += ' '.repeat((4 - (Buffer.byteLength(text) % 4)) % 4);
  const chunk = Buffer.from(text);
  const header = Buffer.alloc(20);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + chunk.length, 8);
  header.writeUInt32LE(chunk.length, 12);
  header.writeUInt32LE(0x4e4f534a, 16);
  return Buffer.concat([header, chunk]);
}

const scene = {
  asset: { version: '2.0' },
  extensionsUsed: ['KHR_materials_clearcoat', 'EXT_meshopt_compression'],
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [
    { scale: [2, 2, 2], children: [1, 2] },
    { mesh: 0 },
    { mesh: 0, translation: [5, 0, 0] },
  ],
  meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
  accessors: [
    { componentType: 5122, normalized: true, count: 4, type: 'VEC3', min: [0, 0, 0], max: [32767, 32767, 0] },
    { componentType: 5123, count: 6, type: 'SCALAR' },
  ],
  materials: [
    { name: 'lambert1', pbrMetallicRoughness: { roughnessFactor: 0 } },
    { name: 'chrome', pbrMetallicRoughness: { roughnessFactor: 0 } },
    {
      name: 'full',
      pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicRoughnessTexture: { index: 1 }, roughnessFactor: 0 },
      normalTexture: { index: 2 },
      occlusionTexture: { index: 1 },
    },
    { name: 'flat', extensions: { KHR_materials_unlit: {} } },
  ],
};

describe('parseGlbJson', () => {
  it('reads the JSON chunk and the declared length', () => {
    const data = glb(scene);
    const parsed = parseGlbJson(data);
    expect(parsed.byteLength).toBe(data.length);
    expect(parsed.materials).toHaveLength(4);
    expect(parsed.images).toEqual([]);
  });

  it('refuses what is not a GLB', () => {
    expect(() => parseGlbJson(Buffer.alloc(40))).toThrow('not a GLB');
    expect(() => parseGlbJson(glb(scene).subarray(0, 40))).toThrow('truncated');
  });
});

describe('analyzeGlb', () => {
  const report = analyzeGlb(parseGlbJson(glb(scene)));

  it('counts triangles and bounds as drawn, undoing quantization', () => {
    expect(report.triangles).toBe(4);
    expect(report.bbox.min).toEqual([0, 0, 0]);
    expect(report.bbox.max).toEqual([12, 2, 0]);
  });

  it('flags chrome bugs, missing maps and unlit', () => {
    expect(report.materials.map((m) => m.chromeBug)).toEqual([true, false, false, false]);
    expect(report).toMatchObject({ chromeBugs: 1, missingNormal: 3, missingOrm: 3, flatOrUnlit: 1 });
    expect(report.materials[2].missingMaps).toEqual([]);
  });

  it('reads the extensions', () => {
    expect(report.extensions).toEqual({ clearcoat: true, sheen: false, ior: false, meshopt: true, basisu: false });
  });

  it('knows a mirror by the file name', () => {
    expect(analyzeGlb(parseGlbJson(glb(scene)), 'x/c3po.glb').chromeBugs).toBe(0);
  });
});

describe('files', () => {
  let dir;
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'pbr-audit-'));
    await writeFile(join(dir, 'good.glb'), Buffer.concat([glb(scene), Buffer.alloc(64)]));
    await writeFile(join(dir, 'bad.glb'), 'version https://git-lfs.github.com/spec/v1');
  });
  afterAll(() => rm(dir, { recursive: true, force: true }));

  it('audits a file without reading past its JSON', async () => {
    const report = await auditGlbFile(join(dir, 'good.glb'));
    expect(report.materialCount).toBe(4);
    expect(report.bytes).toBe(report.byteLength + 64);
  });

  it('audits a folder and reports the unreadable', async () => {
    const results = await auditGlbDirectory(dir);
    expect(results).toHaveLength(2);
    expect(results[0].error).toBe('not a GLB');
    expect(results[1].chromeBugs).toBe(1);
  });
});
