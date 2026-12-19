import { describe, expect, it } from 'vitest';
import { SIZES, decode, mapPath, match, readSheet, sheetPath, sizeFor, uvPath } from './roomLight';

// a small made sheet, as the bake writes it beside its maps (#3001: 7800610912, 7800807008, way 1 of 7801529752)
const SHEET = {
  room: 'hangar',
  range: 4,
  sizes: [4096, 2048, 1024],
  metresPerTexel: 0.02,
  corners: 24 + 2 * 8,
  meshes: [
    { name: 'deck', vertices: 24, indices: 36, copies: 1, signature: '000000aa', hints: [], takes: 'lightmap', first: 0 },
    { name: 'rib', vertices: 8, indices: 36, copies: 2, signature: '000000bb', hints: [3], takes: 'lightmap', first: 24 },
    { name: 'pipe', vertices: 96, indices: 180, copies: 1, signature: '000000cc', hints: [], takes: 'probes' },
  ],
};
const built = [
  { name: 'deck', vertices: 24, indices: 36, copies: 1 },
  { name: 'crewman', vertices: 900, indices: 900, copies: 1 }, // not the bake's: a person, skipped
  { name: 'rib', vertices: 8, indices: 36, copies: 2 },
  { name: 'pipe', vertices: 96, indices: 180, copies: 1 },
];
// signs as the bake did, with its hints, but for the meshes named as changed since
const BAKED = { deck: '000000aa', rib: '000000bb', pipe: '000000cc' };
const signer =
  (list, changed = []) =>
  (at, hints) =>
    changed.includes(list[at].name) ? 'ffffffff' : list[at].name === 'rib' && hints[0] !== 3 ? 'no hints' : BAKED[list[at].name];

describe('a room’s baked light', () => {
  it('finds a room’s sheet, second UV set and maps in the rooms’ folder', () => {
    expect(sheetPath('ship-light/rooms', 'hangar')).toBe('/ship-light/rooms/hangar-light.json');
    expect(uvPath('ship-light/rooms', 'hangar')).toBe('/ship-light/rooms/hangar-uv1.bin');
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
    expect(readSheet(SHEET, 'hangar')).toMatchObject({ room: 'hangar', range: 4, sizes: [4096, 2048, 1024], corners: 40, uv: 1 });
    expect(readSheet(SHEET, 'bridge')).toBeNull();
    expect(readSheet({ ...SHEET, range: 0 }, 'hangar')).toBeNull();
    expect(readSheet({ ...SHEET, sizes: [3000] }, 'hangar')).toBeNull();
    expect(readSheet({ ...SHEET, meshes: [] }, 'hangar')).toBeNull();
    expect(readSheet({ ...SHEET, corners: undefined }, 'hangar')).toBeNull();
    const row = SHEET.meshes[1];
    for (const bad of [{ takes: 'paint' }, { signature: 'bb' }, { hints: null }, { first: undefined }, { first: 30 }, { copies: 0 }])
      expect(readSheet({ ...SHEET, meshes: [{ ...row, ...bad }] }, 'hangar')).toBeNull();
    expect(readSheet(null, 'hangar')).toBeNull();
  });

  it('matches the bake’s meshes to the room as built, in order, skipping what the bake left out, signed with the bake’s hints', () => {
    const { found, refused } = match(readSheet(SHEET, 'hangar'), built, signer(built));
    expect(found.map((m) => [m.at, m.row.name])).toEqual([
      [0, 'deck'],
      [2, 'rib'],
      [3, 'pipe'],
    ]);
    expect(refused).toEqual([]);
    // an unbaked unnamed leaf before a baked unnamed wall of the same vertex, index and copy counts
    const unnamedSheet = readSheet(
      {
        ...SHEET,
        corners: 48,
        meshes: [
          { name: '', vertices: 24, indices: 36, copies: 1, signature: '000000dd', hints: [], takes: 'lightmap', first: 0 },
          { name: '', vertices: 24, indices: 36, copies: 1, signature: '000000ee', hints: [], takes: 'lightmap', first: 24 },
        ],
      },
      'hangar',
    );
    const unnamedBuilt = [
      { name: '', vertices: 24, indices: 36, copies: 1, sig: 'deadbeef' }, // door leaf left out of the bake
      { name: '', vertices: 24, indices: 36, copies: 1, sig: '000000dd' },
      { name: '', vertices: 24, indices: 36, copies: 1, sig: '000000ee' },
    ];
    const unnamed = match(unnamedSheet, unnamedBuilt, (at) => unnamedBuilt[at].sig);
    expect(unnamed.found.map((m) => m.at)).toEqual([1, 2]);
    expect(unnamed.refused).toEqual([]);
  });

  it('refuses a mesh changed since the bake and keeps the rest', () => {
    const sheet = readSheet(SHEET, 'hangar');
    const moved = match(sheet, built, signer(built, ['rib']));
    expect(moved.found.map((m) => m.row.name)).toEqual(['deck', 'pipe']);
    expect(moved.refused.map((r) => r.name)).toEqual(['rib']);
    // a mesh gone, a copy more than the bake had
    const gone = built.filter((m) => m.name !== 'deck');
    expect(match(sheet, gone, signer(gone)).refused.map((r) => r.name)).toEqual(['deck']);
    const more = built.map((m) => (m.name === 'rib' ? { ...m, copies: 3 } : m));
    expect(match(sheet, more, signer(more)).refused.map((r) => r.name)).toEqual(['rib']);
  });

  it('skips shape-colliding unbaked unnamed meshes without cascading refusals onto later rows', () => {
    const sheet = readSheet({
      room: 'corridor',
      range: 2,
      sizes: [1024],
      metresPerTexel: 0.02,
      corners: 80,
      meshes: [
        { name: '', vertices: 4, indices: 6, copies: 1, signature: '00000011', hints: [], takes: 'lightmap', first: 0 },
        { name: '', vertices: 4, indices: 6, copies: 1, signature: '00000022', hints: [], takes: 'lightmap', first: 4 },
        { name: '', vertices: 24, indices: 36, copies: 3, signature: '00000033', hints: [], takes: 'lightmap', first: 8 },
      ],
    }, 'corridor');
    const roomMeshes = [
      { name: '', vertices: 4, indices: 6, copies: 1, sig: 'ffffffff' }, // reflector or sky plane of identical shape
      { name: '', vertices: 4, indices: 6, copies: 1, sig: '00000011' },
      { name: '', vertices: 4, indices: 6, copies: 1, sig: '00000022' },
      { name: '', vertices: 24, indices: 36, copies: 3, sig: 'eeeeeeee' }, // excluded sliding door leaf of identical shape
      { name: '', vertices: 24, indices: 36, copies: 3, sig: '00000033' },
    ];
    const { found, refused } = match(sheet, roomMeshes, (at) => roomMeshes[at].sig);
    expect(refused).toEqual([]);
    expect(found.map((m) => m.at)).toEqual([1, 2, 4]);
  });

  it('decodes the light stored as its square root over the room’s range', () => {
    expect(decode(0, 4)).toBe(0);
    expect(decode(1, 4)).toBe(4);
    expect(decode(0.5, 4)).toBeCloseTo(1, 12);
  });
});
