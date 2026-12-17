import { describe, expect, it } from 'vitest';
import { SIZES, accepts, describe as describeMesh, mapPath, readSheet, sheetPath, signatureOf, sizeFor } from './roomLight';

// a small made sheet, as the bake writes it beside its maps
const SHEET = { version: 1, room: 'hangar', signature: 'a1b2c3d4', sizes: [8192, 4096, 2048, 1024], uv: 1, range: 4 };

describe('a room’s baked light', () => {
  it('finds a room’s sheet and its maps in its own folder', () => {
    expect(sheetPath('ship-light/rooms', 'hangar')).toBe('/ship-light/rooms/hangar/hangar-lightmap.json');
    expect(mapPath('ship-light/rooms/', 'hangar', 2048)).toBe('/ship-light/rooms/hangar/hangar-lightmap-2048.webp');
    expect(mapPath('/station-light/rooms', 'dock', 1024)).toBe('/station-light/rooms/dock/dock-lightmap-1024.webp');
  });

  it('gives each level its own size of the same bake', () => {
    expect(SIZES).toEqual({ ultra: 8192, high: 4096, mid: 2048, low: 1024 });
    expect(sizeFor('ultra', SHEET.sizes)).toBe(8192);
    expect(sizeFor('low', SHEET.sizes)).toBe(1024);
    // a sheet without the level's size: the largest under it, else its smallest
    expect(sizeFor('ultra', [4096, 2048])).toBe(4096);
    expect(sizeFor('low', [4096, 2048])).toBe(2048);
    expect(sizeFor('nonsense', SHEET.sizes)).toBe(4096);
    expect(sizeFor('high', [])).toBeNull();
  });

  it('reads a sheet, and refuses one for another room or of another shape', () => {
    expect(readSheet(SHEET, 'hangar')).toEqual(SHEET);
    expect(readSheet({ ...SHEET, uv: undefined, range: undefined }, 'hangar')).toMatchObject({ uv: 1, range: 1 });
    expect(readSheet(SHEET, 'bridge')).toBeNull();
    expect(readSheet({ ...SHEET, version: 2 }, 'hangar')).toBeNull();
    expect(readSheet({ ...SHEET, signature: '' }, 'hangar')).toBeNull();
    expect(readSheet({ ...SHEET, sizes: [1000] }, 'hangar')).toBeNull();
    expect(readSheet({ ...SHEET, range: -1 }, 'hangar')).toBeNull();
    expect(readSheet(null, 'hangar')).toBeNull();
  });

  it('signs a room by its still meshes, whatever order they are met in', () => {
    const a = { name: 'deck', vertices: 24, indices: 36, min: [-18.4, 0, -29.5], max: [18.4, 0.2, 30.8] };
    const b = { name: 'wall', vertices: 8, indices: 12, min: [-1, 0, -1], max: [1, 2, 1] };
    expect(signatureOf([a, b])).toBe(signatureOf([b, a]));
    expect(signatureOf([a, b])).toMatch(/^[0-9a-f]{8}$/);
    // under a millimetre is the same room; a moved wall, a mesh more or a mesh changed is not
    expect(signatureOf([a, { ...b, max: [1.0004, 2, 1] }])).toBe(signatureOf([a, b]));
    expect(signatureOf([a, { ...b, max: [1.01, 2, 1] }])).not.toBe(signatureOf([a, b]));
    expect(signatureOf([a])).not.toBe(signatureOf([a, b]));
    expect(signatureOf([a, { ...b, vertices: 9 }])).not.toBe(signatureOf([a, b]));
    expect(describeMesh(b)).toBe('wall|8|12|-1000,0,-1000|1000,2000,1000');
  });

  it('takes a bake only for the room as built', () => {
    expect(accepts(SHEET, 'a1b2c3d4')).toBe(true);
    expect(accepts(SHEET, 'ffffffff')).toBe(false);
    expect(accepts(null, 'a1b2c3d4')).toBe(false);
  });
});
