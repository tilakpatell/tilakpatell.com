import { describe, expect, it } from 'vitest';
import { auditLayers, layerFaults } from './model-faults-layers.mjs';

describe('the exported material against the layers drawn on a primitive', () => {
  it('requires the actual UV set of each map, with a texture transform taking precedence', () => {
    const served = {
      material: {
        pbrMetallicRoughness: { baseColorTexture: { index: 0 } },
        normalTexture: { index: 1, texCoord: 1, extensions: { KHR_texture_transform: { texCoord: 2 } } },
      },
      attributes: { TEXCOORD_0: 0, TEXCOORD_1: 1 },
    };
    expect(layerFaults({}, served)).toEqual([{ slot: 'TEXCOORD_2', role: 'normal' }]);
    served.attributes.TEXCOORD_2 = 2;
    expect(layerFaults({}, served)).toEqual([]);
    delete served.attributes.TEXCOORD_0;
    expect(layerFaults({}, served)).toEqual([{ slot: 'TEXCOORD_0', role: 'colour' }]);
  });

  it('checks disclosed source layers, including decals, detail and weathering, but ignores damage and unnamed effects', () => {
    const game = { shader: 'SS_ShipShader_DecalVertColor_01', textures: {
      CS: 'paint', NW: 'normal', MSW: 'surface', DecalTexture: 'stripe', TilingNormal: 'grain',
      DirtMask: 'dust', Emissive: 'light', ScorchMask: 'burn', DestructionRGBA: 'break', Parallax: 'height', Shadow: 'ao', Other: 'unknown', BaseColor: null,
    } };
    const served = { material: { pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }, attributes: { TEXCOORD_0: 0 } };
    expect(layerFaults(game, served)).toEqual([
      { slot: 'NW', role: 'normal' }, { slot: 'MSW', role: 'surface' }, { slot: 'DecalTexture', role: 'markings' },
      { slot: 'TilingNormal', role: 'detail' }, { slot: 'DirtMask', role: 'weathering' }, { slot: 'Emissive', role: 'emissive' },
      { slot: 'COLOR_0', role: 'vertex colour' },
    ]);
  });

  it('distinguishes explicit layer bindings and previously recorded gaps from newly lost layers', () => {
    const game = { shader: 'VertColor', textures: { TilingNormal: 'grain', _Normal: 'rock', DecalTexture: 'paint', Mask: 'metal' } };
    const served = {
      material: { normalTexture: { index: 0 }, pbrMetallicRoughness: { metallicRoughnessTexture: { index: 1 } } },
      attributes: { TEXCOORD_0: 1, COLOR_0: 0 }, bindings: ['DecalTexture'],
    };
    expect(layerFaults(game, served)).toEqual([{ slot: 'TilingNormal', role: 'detail' }]);
    expect(layerFaults(game, served, { open: ['TilingNormal'] })).toEqual([{ slot: 'TilingNormal', role: 'detail', open: true }]);
  });
});


describe('matching source materials to what a model draws', () => {
  const mesh = (material, attributes) => ({ primitives: [{ material, attributes }] });
  const source = {
    materials: [
      { name: 'body', extras: { textures: { CS: 'paint', N: 'first' } } },
      { name: 'second', extras: { textures: { CS: 'other', EM: 'lamp' } } },
    ],
  };

  it('matches by name first, then a unique shared texture, and examines every wearer', () => {
    const material = { pbrMetallicRoughness: { baseColorTexture: { index: 0 } } };
    const served = {
      images: [{ name: 'other.webp' }], textures: [{ extensions: { EXT_texture_webp: { source: 0 } } }],
      materials: [{ name: 'body', ...material }, { name: 'renamed', ...material }],
      meshes: [mesh(0, { TEXCOORD_0: 0 }), mesh(0, {}), mesh(1, { TEXCOORD_0: 1 })],
    };
    const rows = auditLayers(served, source);
    expect(rows.map((r) => r.match)).toEqual(['name', 'name', 'texture']);
    expect(rows.map((r) => r.faults.map((f) => f.slot))).toEqual([['N'], ['TEXCOORD_0', 'N'], ['EM']]);
  });

  it('reports missing or ambiguous evidence instead of guessing by index', () => {
    const served = { materials: [{ name: 'body' }], meshes: [mesh(0, {})] };
    expect(auditLayers(served)[0].match).toBe('unknown');
    expect(auditLayers(served, { materials: [...source.materials, source.materials[0]] })[0].match).toBe('unknown');
    expect(auditLayers({ ...served, materials: [source.materials[0]] })[0].match).toBe('embedded');
  });
});
