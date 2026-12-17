import { describe, expect, it } from 'vitest';
import { imageSize, glbStats, levelBytes } from './glbStats.mjs';

const png = (w, h) => {
  const b = new Uint8Array(32);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, w);
  new DataView(b.buffer).setUint32(20, h);
  return b;
};
const jpeg = (w, h) => {
  // SOI, an APP0 of 4 bytes, then SOF0 with its height and width
  const b = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 3, 0, 0, 0]);
  return b;
};
const webpLossy = (w, h) => {
  const b = new Uint8Array(30);
  b.set([...'RIFF'].map((c) => c.charCodeAt(0)), 0);
  b.set([...'WEBPVP8 '].map((c) => c.charCodeAt(0)), 8);
  const v = new DataView(b.buffer);
  v.setUint16(26, w, true);
  v.setUint16(28, h, true);
  return b;
};
const ktx2 = (w, h) => {
  const b = new Uint8Array(32);
  b.set([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]);
  const v = new DataView(b.buffer);
  v.setUint32(20, w, true);
  v.setUint32(24, h, true);
  return b;
};

describe('imageSize', () => {
  it('reads a picture’s width and height from its header, whatever its format', () => {
    expect(imageSize(png(1024, 512), 'image/png')).toEqual([1024, 512]);
    expect(imageSize(jpeg(2048, 1024), 'image/jpeg')).toEqual([2048, 1024]);
    expect(imageSize(webpLossy(512, 256), 'image/webp')).toEqual([512, 256]);
    expect(imageSize(ktx2(4096, 4096), 'image/ktx2')).toEqual([4096, 4096]);
  });
  it('says nothing rather than guess for a header it cannot read', () => {
    expect(imageSize(new Uint8Array(8), 'image/png')).toBeNull();
  });
});

// a GLB of one JSON chunk and one BIN chunk
function glb(json, bin = new Uint8Array(0)) {
  const enc = new TextEncoder().encode(JSON.stringify(json));
  const jl = Math.ceil(enc.length / 4) * 4;
  const bl = Math.ceil(bin.length / 4) * 4;
  const out = new Uint8Array(12 + 8 + jl + (bl ? 8 + bl : 0));
  const v = new DataView(out.buffer);
  v.setUint32(0, 0x46546c67, true);
  v.setUint32(4, 2, true);
  v.setUint32(8, out.length, true);
  v.setUint32(12, jl, true);
  v.setUint32(16, 0x4e4f534a, true);
  out.fill(0x20, 20, 20 + jl);
  out.set(enc, 20);
  if (bl) {
    v.setUint32(20 + jl, bl, true);
    v.setUint32(24 + jl, 0x004e4942, true);
    out.set(bin, 28 + jl);
  }
  return out;
}

describe('glbStats', () => {
  const image = png(1024, 1024);
  const file = glb(
    {
      asset: { version: '2.0' },
      buffers: [{ byteLength: image.length }],
      bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: image.length }],
      images: [{ bufferView: 0, mimeType: 'image/png' }],
      textures: [{ source: 0 }],
      materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicRoughnessTexture: { index: 0 }, roughnessFactor: 1 }, normalTexture: { index: 0 } }, { pbrMetallicRoughness: { baseColorFactor: [1, 0, 0, 1], roughnessFactor: 0.5, metallicFactor: 0 } }],
      accessors: [{ count: 300 }, { count: 600 }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
      nodes: [{ mesh: 0 }, { mesh: 0 }],
      scenes: [{ nodes: [0, 1] }],
    },
    image,
  );
  const s = glbStats(file);
  it('counts triangles through every node that draws a mesh', () => {
    expect(s.triangles).toBe(400);
  });
  it('lists every map with its size, format and bytes', () => {
    expect(s.maps).toEqual([{ size: [1024, 1024], mime: 'image/png', bytes: image.length }]);
  });
  it('says which PBR channels each material has, and which are one flat number', () => {
    expect(s.materials[0]).toMatchObject({ colour: true, normal: true, roughness: true, metalness: true, occlusion: false });
    expect(s.materials[1]).toMatchObject({ colour: false, roughness: false, flat: true });
  });
});

describe('levelBytes', () => {
  it('sums what a level fetches: the hq cut on ultra and high, the plain on mid, the lo cut on low', () => {
    const files = { 'a.glb': 10, 'ahq.glb': 30, 'alo.glb': 3, 'b.glb': 5 };
    expect(levelBytes(['a', 'b'], files)).toEqual({ ultra: 35, high: 35, mid: 15, low: 8 });
  });
});
