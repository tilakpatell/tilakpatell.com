import { describe, expect, it } from 'vitest';
import { TOWN, layoutOf, mastersOf, scanFor, withImages } from './moseisley.mjs';

describe('Mos Eisley from the bucket', () => {
  it('takes the town’s buildings and leaves its props', () => {
    for (const n of ['moseisley_house_02a', 'moseisley_dome_01a', 'wall_01_512_arch', 'cantina_01_exterior_01', 'dockingbay_01']) expect(TOWN.test(n), n).toBe(true);
    for (const n of ['wok_01', 'cratemetal_01', 'dockingbay_gate_01', 'moseisley_wallposter_01']) expect(TOWN.test(n), n).toBe(false);
  });
  it('bakes plaster into the buildings’ presets and paint into their metal', () => {
    expect(scanFor('Levels/MP/Tatooine_01/Objects/_ShaderPresets/SS_MosEisley_BuildingPreset_03').scan).toBe('adobe');
    expect(scanFor('Objects/Props/ObjectSets/Tatooine/LarsHomesteadDoors_01/SS_LarsHomesteadCircle_01_Door_01').scan).toBe('paintedmetal');
    expect(scanFor('Shaders/SS_Glass')).toBe(null);
    // a prop preset with its own maps keeps them, whatever it is called
    expect(scanFor('Shaders/Presets/SS_PropsMetallicPreset_1UV_TextureArray_01', 'M_Door_Wood', true)).toBe(null);
  });
  it('finds a material’s colour and normal masters by the game’s slot names', () => {
    expect(mastersOf({ ColorSmoothness: 'a_c.png', Normal: 'a_n.png' })).toEqual({ colour: 'a_c.png', normal: 'a_n.png' });
    expect(mastersOf({ _CS: 'b_cs.png', _NAM_texcoord0: 'b_nam.png' })).toEqual({ colour: 'b_cs.png', normal: 'b_nam.png' });
  });
  it('lays the town out from its two sub-levels, relative to the spot', () => {
    const at = (x, y, z) => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z];
    const placements = [
      { mesh: 'objects/a/moseisley_house_02a_mesh', sub: 'Levels/MP/Tatooine_01/Content', t64: at(10, 65, 20) },
      { mesh: 'objects/a/moseisley_dome_01a_mesh', sub: 'Levels/MP/Tatooine_01/Content_024', t64: at(0, 65, 0) },
      { mesh: 'objects/a/moseisley_house_02a_mesh', sub: 'Levels/MP/Tatooine_01/Lighting_Night', t64: at(0, 0, 0) },
      { mesh: 'objects/a/wok_01_mesh', sub: 'Levels/MP/Tatooine_01/Content', t64: at(0, 0, 0) },
    ];
    const out = layoutOf(placements, [10, 65, 20]);
    expect(out.map((p) => p.mesh)).toEqual(['moseisley_house_02a', 'moseisley_dome_01a']);
    expect(out[0].m.slice(9)).toEqual([0, 0, 0]);
    expect(out[1].m.slice(9)).toEqual([-10, 0, -20]);
  });
  it('names a building’s shared sheets by URI in its GLB', () => {
    const json = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, materials: [{ name: 'Wall' }, { name: 'Other' }] }) + '  ');
    const head = Buffer.alloc(20);
    head.writeUInt32LE(0x46546c67, 0);
    head.writeUInt32LE(2, 4);
    head.writeUInt32LE(20 + json.length, 8);
    head.writeUInt32LE(json.length, 12);
    head.writeUInt32LE(0x4e4f534a, 16);
    const out = withImages(Buffer.concat([head, json]), new Map([['Wall', { color: 'c.webp', normal: 'n.webp', orm: 'o.webp' }]]));
    const got = JSON.parse(out.subarray(20, 20 + out.readUInt32LE(12)).toString());
    expect(got.images.map((i) => i.uri)).toEqual(['c.webp', 'n.webp', 'o.webp']);
    expect(got.materials[0].occlusionTexture.index).toBe(got.materials[0].pbrMetallicRoughness.metallicRoughnessTexture.index);
    expect(got.materials[1].pbrMetallicRoughness).toBeUndefined();
    expect(out.readUInt32LE(8)).toBe(out.length);
  });
});
