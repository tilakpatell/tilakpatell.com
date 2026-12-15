import { describe, expect, it } from 'vitest';
import { audit, imageSide } from './model-audit.mjs';

// a GLB from its JSON and binary chunk
function glb(json, bin = Buffer.alloc(0)) {
  let j = Buffer.from(JSON.stringify(json));
  j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 0x20)]);
  const b = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
  const head = Buffer.alloc(12);
  head.write('glTF', 0, 'latin1');
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + j.length + 8 + b.length, 8);
  const ch = (n, t) => { const c = Buffer.alloc(8); c.writeUInt32LE(n, 0); c.write(t, 4, 'latin1'); return c; };
  return Buffer.concat([head, ch(j.length, 'JSON'), j, ch(b.length, 'BIN\0'), b]);
}
const png = (w, h) => { const b = Buffer.alloc(32); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };
const tri = { accessors: [{ count: 3 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }] };

describe('model-audit', () => {
  it('reads an image’s longest side from its header', () => {
    expect(imageSide(png(512, 1024))).toBe(1024);
    expect(imageSide(Buffer.from('nothing at all, not a picture'))).toBe(0);
  });

  it('calls a model with no maps and no vertex colour flat', () => {
    expect(audit(glb({ ...tri, materials: [{}] })).issues).toEqual(['flat: no maps, no vertex colour']);
  });

  it('calls a 32 px map a palette, and a map no material uses unbound', () => {
    const json = { ...tri, materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }], textures: [{ source: 0 }, { source: 0 }], images: [{ bufferView: 0 }], bufferViews: [{ byteLength: 32 }] };
    json.meshes[0].primitives[0].attributes.TEXCOORD_0 = 0;
    const out = audit(glb(json, png(32, 32))).issues;
    expect(out).toContain('a palette: maps ≤ 32 px');
    expect(out).toContain('1 map(s) bound to nothing');
  });

  it('finds a skin no primitive is bound to', () => {
    expect(audit(glb({ ...tri, materials: [{}], skins: [{ joints: [0], inverseBindMatrices: 0 }] })).issues).toContain('a skin with no JOINTS_0');
  });
});
