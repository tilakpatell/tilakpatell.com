import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { headOnly } from './pilot';

// a part of three vertices on a skeleton of a neck and a head, each vertex
// weighted to the bones given
function part(skeleton, weights) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Array(weights.length * 3).fill(0), 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(weights.flatMap((w) => w.map(([b]) => b)), 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights.flatMap((w) => w.map(([, x]) => x)), 4));
  const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial());
  mesh.bind(skeleton);
  return mesh;
}

describe('headOnly', () => {
  const neck = new THREE.Bone();
  const head = new THREE.Bone();
  const jaw = new THREE.Bone();
  neck.add(head);
  head.add(jaw);
  const skeleton = new THREE.Skeleton([neck, head, jaw]);
  const under = new Set([head, jaw]);
  const on = (b) => [
    [b, 1],
    [0, 0],
    [0, 0],
    [0, 0],
  ];

  it('is true of a part all on the head and what hangs from it', () => {
    expect(headOnly(part(skeleton, [on(1), on(2), on(1)]), under)).toBe(true);
  });

  it('is false of a part with a vertex on the neck', () => {
    expect(headOnly(part(skeleton, [on(1), on(0), on(1)]), under)).toBe(false);
  });

  it('counts a vertex shared with the neck only where the neck’s share is more than a trace', () => {
    const shared = (x) => [
      [1, 1 - x],
      [0, x],
      [0, 0],
      [0, 0],
    ];
    expect(headOnly(part(skeleton, [shared(0.005), on(1), on(2)]), under)).toBe(true);
    expect(headOnly(part(skeleton, [shared(0.3), on(1), on(2)]), under)).toBe(false);
  });

  it('is false of a part with no skin', () => {
    expect(headOnly(new THREE.Mesh(new THREE.BufferGeometry()), under)).toBe(false);
  });
});
