import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { normalsInPlace } from './normals';

// a disc rippled as the oil is, its normals made both ways
const rippled = (geo) => {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(p.getX(i) * 40) * Math.sin(p.getZ(i) * 37) * 0.004);
  return geo;
};

describe('normalsInPlace', () => {
  it('makes the normals three makes, indexed', () => {
    const a = rippled(new THREE.CircleGeometry(0.2, 32).rotateX(-Math.PI / 2));
    const b = a.clone();
    a.computeVertexNormals();
    normalsInPlace(b);
    const [na, nb] = [a.attributes.normal.array, b.attributes.normal.array];
    for (let i = 0; i < na.length; i++) expect(nb[i]).toBeCloseTo(na[i], 5);
  });

  it('makes the normals three makes, not indexed', () => {
    const a = rippled(new THREE.PlaneGeometry(1, 1, 6, 6).rotateX(-Math.PI / 2).toNonIndexed());
    const b = a.clone();
    a.computeVertexNormals();
    normalsInPlace(b);
    const [na, nb] = [a.attributes.normal.array, b.attributes.normal.array];
    for (let i = 0; i < na.length; i++) expect(nb[i]).toBeCloseTo(na[i], 5);
  });

  it('marks them for upload', () => {
    const g = new THREE.CircleGeometry(0.1, 8);
    const v = g.attributes.normal.version;
    normalsInPlace(g);
    expect(g.attributes.normal.version).toBeGreaterThan(v);
  });
});
