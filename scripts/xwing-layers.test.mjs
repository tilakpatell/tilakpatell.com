// The X-wing's baked layers (scripts/xwing-layers.mjs): the committed files
// are the cut with its normal, occlusion and metal-rough maps added and
// nothing moved, and the bake's own pieces do what they say.

import { describe, expect, it } from 'vitest';
import { Document } from '@gltf-transform/core';
import { LOW, NOSE_SIZES, SIZES, TARGETS, ULTRA, byReach, halve, noseUvs, reader, sameTriangles, triangles, unbake } from './xwing-layers.mjs';

describe('the X-wing’s baked files', () => {
  it('are the same triangles, High’s and Ultra’s, and keep the colour maps byte for byte', async () => {
    const r = await reader();
    const [high, ultra] = [await r.read(LOW), await r.read(ULTRA)];
    expect(sameTriangles(triangles(high, () => true), triangles(ultra, () => true))).toBe(true);
    const colours = (doc) => doc.getRoot().listMaterials().map((m) => m.getBaseColorTexture()?.getImage()).filter(Boolean).map((b) => Buffer.from(b).toString('base64'));
    expect(colours(high)).toEqual(colours(ultra));
    expect(colours(high)).toHaveLength(2);
  }, 60_000);

  it('give the hull, the wings and the nose a normal map and an occlusion-rough-metal map, at each level’s size', async () => {
    const r = await reader();
    for (const [file, level] of [[LOW, 'high'], [ULTRA, 'ultra']]) {
      const doc = await r.read(file);
      for (const name of TARGETS) {
        const m = doc.getRoot().listMaterials().find((x) => x.getName() === name);
        const size = name === 'xwing_nose' ? NOSE_SIZES[level] : SIZES[level];
        expect(m.getNormalTexture()?.getSize(), `${level} ${name} normal`).toEqual([size, size]);
        expect(m.getOcclusionTexture(), `${level} ${name} occlusion`).toBe(m.getMetallicRoughnessTexture());
        expect(m.getMetallicRoughnessTexture()?.getSize(), `${level} ${name} orm`).toEqual([size, size]);
        expect([m.getMetallicFactor(), m.getRoughnessFactor()]).toEqual([1, 1]);
      }
      // the nose, which had no map: its UVs, and the hull paint's colour, not the flat grey
      const nose = doc.getRoot().listMeshes().flatMap((x) => x.listPrimitives()).find((p) => p.getMaterial()?.getName() === 'xwing_nose');
      expect(nose.getAttribute('TEXCOORD_0')).toBeTruthy();
      expect(nose.getMaterial().getBaseColorFactor().slice(0, 3)).not.toEqual([0.61, 0.61, 0.61]);
    }
  }, 60_000);

  it('can be made again from the committed cut: what a run added comes off', async () => {
    const doc = await (await reader()).read(LOW);
    unbake(doc);
    for (const name of TARGETS) {
      const m = doc.getRoot().listMaterials().find((x) => x.getName() === name);
      expect([m.getNormalTexture(), m.getOcclusionTexture(), m.getMetallicRoughnessTexture()]).toEqual([null, null, null]);
    }
    expect(doc.getRoot().listTextures().filter((t) => /_baked$/.test(t.getName()))).toEqual([]);
  }, 60_000);
});

describe('the bake’s pieces', () => {
  it('projects the nose along the way most of it faces, into the unit square', () => {
    const doc = new Document();
    const buffer = doc.createBuffer();
    // a plate facing +z, 2 wide and 1 high, and one small face along x
    const pos = new Float32Array([0, 0, 0, 2, 0, 0, 2, 1, 0, 0, 0, 0, 2, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0.1, 0, 0, 0, 0.1]);
    const prim = doc.createPrimitive().setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(pos).setBuffer(buffer)).setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array([0, 1, 2, 3, 4, 5, 6, 7, 8])).setBuffer(buffer));
    const uv = noseUvs(prim, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    for (const v of uv) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
    // x across, y up the part and down the map, square: the plate's corner (2, 1) at u 1, v 0
    expect([uv[4], uv[5]]).toEqual([1, 0]);
    expect([uv[0], uv[1]]).toEqual([0, 0.5]);
  });

  it('bakes the triangles that reach furthest across the map first', () => {
    const uv = new Float32Array([0, 0, 0.01, 0, 0, 0.01, 0, 0, 0.9, 0, 0, 0.9, 0, 0, 0.1, 0, 0, 0.1]);
    const out = byReach({ pos: new Float32Array(27).map((_, i) => Math.floor(i / 9)), nrm: new Float32Array(27), uv });
    expect([out.pos[0], out.pos[9], out.pos[18]]).toEqual([1, 2, 0]);
    expect(out.uv[2]).toBeCloseTo(0.9, 6);
  });

  it('halves a normal map into unit normals, and any other by the mean', () => {
    const n = new Uint8ClampedArray(4 * 4).fill(0);
    // four texels leaning +x and −x by the same amount: flat between them
    for (const [i, x] of [[0, 218], [1, 38], [2, 218], [3, 38]]) n.set([x, 128, 210, 255], 4 * i);
    const h = halve(n, 2, true);
    expect(Array.from(h)).toEqual([128, 128, 255, 255]);
    expect(Array.from(halve(new Uint8ClampedArray([0, 0, 0, 0, 100, 100, 100, 100, 200, 200, 200, 200, 100, 100, 100, 100]), 2, false))).toEqual([100, 100, 100, 100]);
  });
});
