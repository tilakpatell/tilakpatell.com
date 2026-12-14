import { describe, expect, it } from 'vitest';
import { Document } from '@gltf-transform/core';
import { SIZE, shape } from './imperial-hull.mjs';

const box = (sx, sy, sz) => {
  const doc = new Document();
  const buf = doc.createBuffer();
  const pos = doc.createAccessor().setType('VEC3').setBuffer(buf).setArray(new Float32Array([0, 0, 0, sx, sy, sz, sx, 0, 0]));
  const mesh = doc.createMesh().addPrimitive(doc.createPrimitive().setAttribute('POSITION', pos).setMaterial(doc.createMaterial('m')));
  doc.createScene().addChild(doc.createNode('raw').setMesh(mesh));
  return doc;
};

describe('a generated hull in the fleet’s frame', () => {
  it('is scaled to the old hull’s nose-to-tail length, centred, and named for the fleet', () => {
    const doc = box(2, 3, 1);
    const { size } = shape(doc, 'Imperial fighter', 'tie-fighter');
    expect(size[2]).toBeCloseTo(SIZE['tie-fighter'][2], 4);
    expect(size[0] / size[2]).toBeCloseTo(2, 4);
    const top = doc.getRoot().listScenes()[0].listChildren()[0];
    expect(top.getName()).toBe('Imperial fighter');
    expect(doc.getRoot().listMaterials()[0].getName()).toBe('hull');
  });
  it('turns a result that came out facing elsewhere before it measures', () => {
    const doc = box(1, 1, 4);
    const { size } = shape(doc, 'Imperial striker', 'tie-striker', { yaw: Math.PI / 2 });
    expect(size[2]).toBeCloseTo(SIZE['tie-striker'][2], 3);
    expect(size[0]).toBeCloseTo(size[2] * 4, 2);
  });
});
