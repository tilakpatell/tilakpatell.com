import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { pieces } from './heroshapes';

describe('festival animal parts', () => {
  it('merges indexed and unindexed pieces without expanding curved surfaces', () => {
    const material = new THREE.MeshStandardMaterial();
    const P = pieces({ coarse: true });
    const sphere = P.unit('sphere');
    const sphereVertices = sphere.attributes.position.count;
    const sphereIndices = sphere.index.count;
    const sphereNormal = sphere.attributes.normal.getX(20);
    const triangle = new THREE.BufferGeometry();
    triangle.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
    P.add(material, 'sphere');
    P.add(material, triangle, { p: [0, 0, 2] });

    const [[mergedMaterial, geometry]] = P.done();
    expect(mergedMaterial).toBe(material);
    expect(geometry.index.count).toBe(sphereIndices + 3);
    expect(geometry.attributes.position.count).toBe(sphereVertices + 3);
    expect(geometry.attributes.uv.count).toBe(sphereVertices + 3);
    expect(geometry.attributes.position.getZ(sphereVertices)).toBe(2);
    expect(geometry.attributes.normal.getX(20)).toBe(sphereNormal);
    expect(geometry.attributes.normal.getZ(sphereVertices)).toBe(1);
  });
});
