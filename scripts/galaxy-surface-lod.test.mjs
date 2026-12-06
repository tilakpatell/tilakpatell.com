// The far copy's colours (galaxy-surface-lod.mjs): a triangle of a sloppy cut
// wears the colour of the model's own triangle nearest it, on its corners,
// and none of the model's maps.
import { describe, it, expect } from 'vitest';
import { Document } from '@gltf-transform/core';
import sharp from 'sharp';
import { bakeColours, coloursOf, triangles } from './galaxy-surface-lod.mjs';

// two triangles side by side, each on its own island of a map red on the left and blue on the right
async function twoIslands() {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const half = (r, g, b) => ({ create: { width: 8, height: 16, channels: 3, background: { r, g, b } } });
  const image = await sharp({ create: { width: 16, height: 16, channels: 3, background: '#000' } })
    .composite([{ input: await sharp(half(255, 0, 0)).png().toBuffer(), left: 0, top: 0 }, { input: await sharp(half(0, 0, 255)).png().toBuffer(), left: 8, top: 0 }])
    .png()
    .toBuffer();
  const map = doc.createTexture('map').setImage(image).setMimeType('image/png');
  const material = doc.createMaterial('wall').setBaseColorTexture(map).setNormalTexture(map);
  const acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const prim = doc
    .createPrimitive()
    .setMaterial(material)
    .setAttribute('POSITION', acc('VEC3', new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 10, 0, 0, 11, 0, 0, 10, 1, 0])))
    .setAttribute('NORMAL', acc('VEC3', new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1])))
    .setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array([0.1, 0.1, 0.4, 0.1, 0.1, 0.9, 0.6, 0.1, 0.9, 0.1, 0.6, 0.9])))
    .setIndices(acc('SCALAR', new Uint16Array([0, 1, 2, 3, 4, 5])));
  doc.createScene().addChild(doc.createNode().setMesh(doc.createMesh().addPrimitive(prim)));
  return { doc, prim, material };
}

describe('a far copy’s colours', () => {
  it('reads each triangle’s colour off the map, and finds the nearest’s from anywhere', async () => {
    const { doc, prim } = await twoIslands();
    const near = (await coloursOf(doc)).get(prim);
    expect(near([0.3, 0.3, 0])).toEqual([1, 0, 0]);
    expect(near([10.3, 0.3, 0])).toEqual([0, 0, 1]);
    // (a point of the copy off the model's own surface still takes the nearer triangle's)
    expect(near([3, 4, 2])).toEqual([1, 0, 0]);
  });

  it('puts them on the copy’s corners and takes its maps off', async () => {
    const { doc, prim, material } = await twoIslands();
    const colours = await coloursOf(doc);
    // the cut, as the sloppy simplifier leaves it: one triangle across both islands, its corners' UVs each its own
    prim.getIndices().setArray(new Uint16Array([0, 1, 5]));
    bakeColours(doc, colours);
    expect(triangles(doc)).toBe(1);
    expect(material.getBaseColorTexture()).toBe(null);
    expect(material.getNormalTexture()).toBe(null);
    expect(prim.getAttribute('TEXCOORD_0')).toBe(null);
    const colour = Array.from(prim.getAttribute('COLOR_0').getArray());
    // (its two corners on the red triangle red, the one on the blue triangle blue: no smear of the map between them)
    expect(colour).toEqual([1, 0, 0, 1, 0, 0, 0, 0, 1]);
    expect(prim.getAttribute('POSITION').getCount()).toBe(3);
  });
});
