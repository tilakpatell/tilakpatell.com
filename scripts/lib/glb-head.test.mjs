import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { glbFile } from './glb-file.mjs';
import { describe, expect, it } from 'vitest';
import { glbJson, imageRanges, imageSize, jsonLength, trianglesOf } from './glb-head.mjs';

function glb(json, bin = Buffer.alloc(0)) {
  let j = Buffer.from(JSON.stringify(json));
  j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(20 + j.length + 8 + bin.length, 8);
  head.writeUInt32LE(j.length, 12);
  head.writeUInt32LE(0x4e4f534a, 16);
  const binHead = Buffer.alloc(8);
  binHead.writeUInt32LE(bin.length, 0);
  binHead.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, j, binHead, bin]);
}

describe('glb-head', () => {
  it('reads the JSON chunk, and asks for more when the bytes stop short', () => {
    const file = glb({ asset: { version: '2.0' } });
    expect(jsonLength(file)).toBeGreaterThan(0);
    expect(glbJson(file).json.asset.version).toBe('2.0');
    expect(glbJson(file.subarray(0, 24))).toBeNull();
    expect(jsonLength(Buffer.from('not a glb at all, no'))).toBeNull();
  });

  it('counts triangles by mode, indexed or not', () => {
    const json = {
      accessors: [{ count: 300 }, { count: 12 }, { count: 10 }],
      meshes: [{ primitives: [{ indices: 0, attributes: { POSITION: 1 } }, { attributes: { POSITION: 1 } }, { mode: 5, attributes: { POSITION: 2 } }, { mode: 1, attributes: { POSITION: 2 } }] }],
    };
    expect(trianglesOf(json)).toBe(100 + 4 + 8);
  });

  it('finds where each embedded picture sits', () => {
    const json = { bufferViews: [{ buffer: 0, byteOffset: 16, byteLength: 40 }, { buffer: 0, byteLength: 8 }], images: [{ bufferView: 0, mimeType: 'image/ktx2' }, { uri: 'x.png' }, { bufferView: 1, mimeType: 'image/png' }] };
    expect(imageRanges(json, 100)).toEqual([
      { image: 0, start: 116, length: 40, mime: 'image/ktx2' },
      { image: 2, start: 100, length: 8, mime: 'image/png' },
    ]);
  });

  it('reads a picture’s size from its first bytes', () => {
    const ktx = Buffer.alloc(32);
    Buffer.from([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb]).copy(ktx);
    ktx.writeUInt32LE(4096, 20);
    ktx.writeUInt32LE(2048, 24);
    expect(imageSize(ktx)).toEqual({ w: 4096, h: 2048 });

    const png = Buffer.alloc(24);
    png.writeUInt32BE(0x89504e47, 0);
    png.writeUInt32BE(1024, 16);
    png.writeUInt32BE(512, 20);
    expect(imageSize(png)).toEqual({ w: 1024, h: 512 });

    const vp8x = Buffer.alloc(30);
    vp8x.write('RIFF', 0, 'ascii');
    vp8x.write('WEBPVP8X', 8, 'ascii');
    vp8x.writeUIntLE(2047, 24, 3);
    vp8x.writeUIntLE(1023, 27, 3);
    expect(imageSize(vp8x)).toEqual({ w: 2048, h: 1024 });

    const vp8l = Buffer.alloc(30);
    vp8l.write('RIFF', 0, 'ascii');
    vp8l.write('WEBPVP8L', 8, 'ascii');
    vp8l.writeUInt32LE((511 & 0x3fff) | ((255 & 0x3fff) << 14), 21);
    expect(imageSize(vp8l)).toEqual({ w: 512, h: 256 });

    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0, 0, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x02, 0x00, 0x04, 0x00, 0x03, 0, 0, 0, 0]);
    expect(imageSize(jpg)).toEqual({ w: 1024, h: 512 });
    expect(imageSize(Buffer.from('nothing'))).toBeNull();
  });
});

describe('a local GLB', () => {
  it('reads the JSON and only the requested image headers, respecting each view’s start and length', () => {
    const dir = mkdtempSync(join(tmpdir(), 'glb-head-'));
    try {
      const file = join(dir, 'model.glb');
      const json = {
        images: [{ uri: 'external.png' }, { bufferView: 0 }, { bufferView: 1 }, { bufferView: 2 }],
        bufferViews: [{ byteLength: 4 }, { byteOffset: 8, byteLength: 128 }, { byteOffset: 136, byteLength: 70000 }],
      };
      const bin = Buffer.alloc(70136);
      bin[8] = 0x89;
      bin.set([0xff, 0xd8], 136);
      const bytes = glb(json, bin);
      writeFileSync(file, bytes);
      expect(glbFile(file)).toEqual({ json });
      expect(glbFile(file, (b) => [b[0], b.length]).sizes).toEqual([null, [0, 4], [0x89, 30], [0xff, 65536]]);
      writeFileSync(file, bytes.subarray(0, 24));
      expect(() => glbFile(file)).toThrow('Short GLB');
      writeFileSync(file, Buffer.alloc(20));
      expect(glbFile(file)).toBeNull();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
