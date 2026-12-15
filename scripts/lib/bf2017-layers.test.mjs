import { Document } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';
import { keepingBare, keepingPrune, layersOf, lostLayers } from './bf2017-layers.mjs';

// a triangle with vertex colours and two UV sets, on a material with no map
function hull() {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', acc('VEC3', new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])))
    .setAttribute('NORMAL', acc('VEC3', new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1])))
    .setAttribute('COLOR_0', acc('VEC4', new Float32Array([1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1])))
    .setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array([0, 0, 1, 0, 0, 1])))
    .setAttribute('TEXCOORD_1', acc('VEC2', new Float32Array([0, 0, 2, 0, 0, 2])))
    .setMaterial(doc.createMaterial('hull'));
  const mesh = doc.createMesh('hull').addPrimitive(prim);
  doc.createScene().addChild(doc.createNode().setMesh(mesh));
  return doc;
}

describe('a ship keeps its layers through the exporter', () => {
  it('counts the primitives with each layer', () => {
    expect(layersOf(hull())).toEqual({ prims: 1, color: 1, uv0: 1, uv1: 1 });
  });

  it('keeps every UV set and the vertex colours where it keeps its layers', async () => {
    const doc = hull();
    await doc.transform(keepingPrune(true), keepingBare(true));
    expect(layersOf(doc)).toEqual({ prims: 1, color: 1, uv0: 1, uv1: 1 });
  });

  it('drops the UVs no map reads on a cut that is simplified, and keeps the colours', async () => {
    const doc = hull();
    await doc.transform(keepingPrune(false), keepingBare(false));
    expect(layersOf(doc)).toEqual({ prims: 1, color: 1, uv0: 0, uv1: 0 });
  });

  it('says which layers went, by share, so a merge of primitives is no loss', () => {
    expect(lostLayers({ prims: 14, color: 0, uv0: 14, uv1: 2 }, { prims: 7, color: 0, uv0: 7, uv1: 1 })).toEqual([]);
    expect(lostLayers({ prims: 14, color: 1, uv0: 14, uv1: 0 }, { prims: 14, color: 0, uv0: 12, uv1: 0 })).toEqual([
      'vertex colours (COLOR_0): 1 of 14 primitives as read, 0 of 14 as written',
      'UVs (TEXCOORD_0): 14 of 14 primitives as read, 12 of 14 as written',
    ]);
  });
});
