import { describe, expect, it } from 'vitest';
import { SIZES, decode, hashFloats, mapPath, match, readSheet, sheetPath, sizeFor } from './roomLight';

// a small made sheet, as the bake writes it beside its maps (#3001, 7800610912 with 7800807008's changes)
const SHEET = {
  room: 'hangar', range: 4, sizes: [4096, 2048, 1024], metresPerTexel: 0.02,
  meshes: [
    { name: 'deck', vertices: 24, signature: 'aa', takes: 'lightmap' },
    { name: 'rib', vertices: 8, signature: 'bb', takes: 'lightmap', st: [[0.5, 0.5, 0, 0], [0.5, 0.5, 0.5, 0]] },
    { name: 'pipe', vertices: 96, signature: 'cc', takes: 'probes' },
  ],
};
const built = [
  { name: 'deck', vertices: 24, signature: 'aa', count: 1 },
  { name: 'crewman', vertices: 900, signature: 'zz', count: 1 }, // not the bake's: a person, skipped
  { name: 'rib', vertices: 8, signature: 'bb', count: 2 },
  { name: 'pipe', vertices: 96, signature: 'cc', count: 1 },
];

describe('a room’s baked light', () => {
  it('finds a room’s sheet and maps in the rooms’ folder', () => {
    expect(sheetPath('ship-light/rooms', 'hangar')).toBe('/ship-light/rooms/hangar-light.json');
    expect(mapPath('/ship-light/rooms/', 'hangar', 2048)).toBe('/ship-light/rooms/hangar-light-2048.webp');
    expect(mapPath('station-light/rooms', 'dock', 1024)).toBe('/station-light/rooms/dock-light-1024.webp');
  });

  it('gives each level its size of the same bake', () => {
    expect(SIZES).toEqual({ ultra: 4096, high: 2048, mid: 2048, low: 1024 });
    expect(sizeFor('ultra', SHEET.sizes)).toBe(4096);
    expect(sizeFor('mid', SHEET.sizes)).toBe(2048);
    expect(sizeFor('low', SHEET.sizes)).toBe(1024);
    // a small room baked no larger than 2,048: Ultra takes that
    expect(sizeFor('ultra', [2048, 1024])).toBe(2048);
    expect(sizeFor('low', [4096])).toBe(4096);
    expect(sizeFor('high', [])).toBeNull();
  });

  it('reads a sheet, and refuses one for another room or of another shape', () => {
    expect(readSheet(SHEET, 'hangar')).toMatchObject({ room: 'hangar', range: 4, sizes: [4096, 2048, 1024], uv: 1 });
    expect(readSheet(SHEET, 'bridge')).toBeNull();
    expect(readSheet({ ...SHEET, range: 0 }, 'hangar')).toBeNull();
    expect(readSheet({ ...SHEET, sizes: [3000] }, 'hangar')).toBeNull();
    expect(readSheet({ ...SHEET, meshes: [] }, 'hangar')).toBeNull();
    expect(readSheet({ ...SHEET, meshes: [{ name: 'x', vertices: 3, signature: 's', takes: 'paint' }] }, 'hangar')).toBeNull();
    expect(readSheet(null, 'hangar')).toBeNull();
  });

  it('matches the bake’s meshes to the room as built, in order, skipping what the bake left out', () => {
    const got = match(readSheet(SHEET, 'hangar'), built);
    expect(got.map((m) => [m.at, m.row.name])).toEqual([[0, 'deck'], [2, 'rib'], [3, 'pipe']]);
  });

  it('refuses the bake when the room is not the room baked', () => {
    const sheet = readSheet(SHEET, 'hangar');
    // a mesh changed, one gone, the order changed, an instance more than its rows
    expect(match(sheet, built.map((m) => (m.name === 'rib' ? { ...m, signature: 'b2' } : m)))).toBeNull();
    expect(match(sheet, built.filter((m) => m.name !== 'pipe'))).toBeNull();
    expect(match(sheet, [built[2], built[0], built[3]])).toBeNull();
    expect(match(sheet, built.map((m) => (m.name === 'rib' ? { ...m, count: 3 } : m)))).toBeNull();
  });

  it('decodes the light stored as its square root over the room’s range', () => {
    expect(decode(0, 4)).toBe(0);
    expect(decode(1, 4)).toBe(4);
    expect(decode(0.5, 4)).toBeCloseTo(1, 12);
  });

  it('signs a mesh’s numbers the same way every time, and differently when one moves', () => {
    const a = new Float32Array([0, 1, 2, 3.5]);
    expect(hashFloats([a])).toMatch(/^[0-9a-f]{8}$/);
    expect(hashFloats([a])).toBe(hashFloats([new Float32Array([0, 1, 2, 3.5])]));
    expect(hashFloats([a])).not.toBe(hashFloats([new Float32Array([0, 1, 2, 3.501])]));
    expect(hashFloats([a, new Float32Array([1])])).not.toBe(hashFloats([a]));
  });
});
