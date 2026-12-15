import { Document } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';
import { libraryKey, masterMaps } from './bf2017-masters.mjs';
import { transferOf } from './ktx2-colour.mjs';

// a minimal KTX2 (identifier, header and a DFD whose transfer byte the stamp
// writes), enough for withTransfer to find and set the transfer function
function fakeKtx2() {
  const b = Buffer.alloc(160);
  Buffer.from([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b);
  b.writeUInt32LE(96, 48); // the DFD's offset
  b.writeUInt32LE(44, 52); // and length
  b[96 + 4 + 8 + 2] = 1; // linear, as a careless encode tags it
  return b;
}

describe('bf2017-masters', () => {
  it('names the library key of each kind of map', () => {
    expect(libraryKey('web/textures/gameplay/v/cr90/t_hull_cs.ktx2')).toBe('library/masters/gameplay/v/cr90/t_hull_cs.png');
    expect(libraryKey('web/textures/gameplay/v/cr90/t_hull_n__normal.ktx2')).toBe('library/derived/textures/gameplay/v/cr90/t_hull_n__normal.png');
    expect(libraryKey('web/textures/gameplay/v/cr90/t_hull_n__orm_3a53a0f8.ktx2')).toBe('library/derived/textures/gameplay/v/cr90/t_hull_n__orm_3a53a0f8.png');
  });

  it('encodes the game’s maps by their slot, and leaves the rest', async () => {
    const doc = new Document();
    const colour = doc.createTexture('ktx2:web/textures/a/t_x_cs.ktx2').setImage(new Uint8Array([1])).setMimeType('image/png');
    const normal = doc.createTexture('ktx2:web/textures/a/t_x_n__normal.ktx2').setImage(new Uint8Array([2])).setMimeType('image/png');
    const made = doc.createTexture('made').setImage(new Uint8Array([3])).setMimeType('image/png');
    doc.createMaterial('m').setBaseColorTexture(colour).setNormalTexture(normal).setEmissiveTexture(made);
    const asked = [];
    const encode = async (buf, { role }) => {
      asked.push([buf[0], role]);
      return { ktx2: fakeKtx2() };
    };
    expect(await masterMaps(doc, { root: '/nowhere', encode })).toBe(2);
    expect(asked).toEqual([
      [1, 'color'],
      [2, 'normal'],
    ]);
    expect(colour.getMimeType()).toBe('image/ktx2');
    expect(colour.getName()).toBe('t_x_cs.ktx2');
    expect(made.getMimeType()).toBe('image/png');
    expect(doc.getRoot().listExtensionsUsed().map((e) => e.extensionName)).toContain('KHR_texture_basisu');
    expect(transferOf(Buffer.from(colour.getImage()))).toBe('srgb');
    expect(transferOf(Buffer.from(normal.getImage()))).toBe('linear');
  });
});
