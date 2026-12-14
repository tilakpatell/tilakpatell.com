import { describe, expect, it } from 'vitest';
import { BAR, best, grade, sizeOf, statOf, stemOf, summary } from './model-quality-audit.mjs';

const json = {
  accessors: [{ count: 300 }, { count: 90 }, { count: 12 }],
  meshes: [{ primitives: [{ indices: 0, attributes: { POSITION: 1 } }, { attributes: { POSITION: 1 } }, { mode: 1, indices: 2, attributes: { POSITION: 1 } }] }],
  images: [{}, {}, {}],
  textures: [{ source: 0 }, { extensions: { KHR_texture_basisu: { source: 1 } } }, { extensions: { EXT_texture_webp: { source: 2 } } }],
  materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicRoughnessTexture: { index: 2 } }, normalTexture: { index: 1 } }],
};

describe('a model’s numbers', () => {
  it('counts triangles in indexed and plain primitives, and leaves lines out', () => {
    expect(statOf(json).tris).toBe(100 + 30);
  });
  it('takes the largest map its materials use, through a compressed texture’s own source', () => {
    expect(statOf(json, [[1024, 1024], [4096, 2048], [512, 512]])).toMatchObject({ map: 4096, normal: true, mr: true, materials: 1 });
  });
  it('has no map where there is no material', () => {
    expect(statOf({ meshes: [] })).toEqual({ tris: 0, map: 0, normal: false, mr: false, materials: 0 });
  });
});

describe('the bar', () => {
  it('is met by a map at the bar with a normal and a metal-roughness map', () => {
    expect(grade({ map: BAR, normal: true, mr: true })).toBe('meets');
  });
  it('names what falls short', () => {
    expect(grade({ map: 2048, normal: true, mr: true })).toBe('pbr-under');
    expect(grade({ map: BAR, normal: true, mr: false })).toBe('partial');
    expect(grade({ map: 1024, normal: false, mr: false })).toBe('colour-only');
    expect(grade({ map: 0, normal: false, mr: false })).toBe('no-map');
  });
});

describe('a model and its cuts', () => {
  it('are one model', () => {
    expect(['a/x.lo.glb', 'a/x.ultra.glb', 'a/x.lod1.glb', 'a/x.far.glb', 'a/x.hq.glb', 'a/x.glb'].map(stemOf)).toEqual(Array(6).fill('a/x.glb'));
    expect(stemOf('a/xlo.glb')).toBe('a/xlo.glb');
  });
  it('are judged by the largest map, then the most triangles', () => {
    expect(best([{ map: 1024, tris: 9 }, { map: 2048, tris: 5 }, { map: 2048, tris: 7 }])).toEqual({ map: 2048, tris: 7 });
  });
});

describe('an image’s size from its header', () => {
  it('reads a PNG’s and a KTX2’s', () => {
    const png = Buffer.alloc(32);
    png.writeUInt32BE(0x89504e47, 0);
    png.writeUInt32BE(2048, 16);
    png.writeUInt32BE(1024, 20);
    expect(sizeOf(png)).toEqual([2048, 1024]);
    const ktx = Buffer.alloc(32);
    ktx.write('\xabKTX 20', 0, 'latin1');
    ktx.writeUInt32LE(8192, 20);
    ktx.writeUInt32LE(4096, 24);
    expect(sizeOf(ktx)).toEqual([8192, 4096]);
  });
  it('is null for what it does not know', () => {
    expect(sizeOf(Buffer.alloc(40))).toBe(null);
  });
});

describe('the summary', () => {
  it('counts each area’s grades and map sizes, and the whole', () => {
    const md = summary([
      { area: 'models/a', grade: 'meets', map: 8192 },
      { area: 'models/a', grade: 'colour-only', map: 600 },
      { area: 'models/b', grade: 'no-map', map: 0 },
    ]);
    expect(md).toContain('| models/a | 2 | 1 | 0 | 0 | 1 | 0 | 1 | 0 | 0 | 0 | 1 | 0 | 0 |');
    expect(md).toContain('| **all** | 3 | 1 | 0 | 0 | 1 | 1 | 1 | 0 | 0 | 0 | 1 | 0 | 1 |');
  });
});
