import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hairOf } from './herolabel';

// a head of hair 22 cm across whose top is 6 cm over the head's last bone, on a figure turned and moved
function figure({ hand = false } = {}) {
  const group = new THREE.Group();
  group.position.set(3, 0.85, -2);
  group.rotation.y = 1.1;
  const root = new THREE.Bone();
  const head = new THREE.Bone();
  head.name = 'head_end';
  head.position.y = 1.7;
  root.add(head);
  const parts = [new THREE.SphereGeometry(0.11, 24, 16).translate(0.01, 1.65, -0.02)];
  if (hand) parts.push(new THREE.SphereGeometry(0.05, 8, 6).translate(0.5, 2.1, 0)); // a hand raised well to the side
  const geo = mergeAll(parts);
  const n = geo.attributes.position.count;
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
  const w = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) w[i * 4] = 1;
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4));
  const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial());
  mesh.add(root);
  group.add(mesh);
  group.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton([root, head]));
  return { group, head };
}
function mergeAll(geos) {
  const pos = geos.flatMap((g) => Array.from(g.toNonIndexed().attributes.position.array));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

describe('hairOf', () => {
  it('sits a crown on the hair, round it, not on the bone inside it', () => {
    const { group, head } = figure();
    const hair = hairOf(group, head);
    expect(hair).not.toBeNull();
    // the band's middle a few cm under the hair's top (1.76), well over the bone (1.70)
    expect(hair.at.y).toBeGreaterThan(1.7);
    expect(hair.at.y).toBeLessThan(1.76);
    // centred on the hair, in the figure's own frame
    expect(hair.at.x).toBeCloseTo(0.01, 2);
    expect(hair.at.z).toBeCloseTo(-0.02, 2);
    // wider than the hair where it sits, so it shows round it
    const there = Math.sqrt(0.11 ** 2 - (hair.at.y - 1.65) ** 2);
    expect(hair.r).toBeGreaterThan(there);
    expect(hair.r).toBeLessThan(0.16);
  });

  it('pays no mind to a hand raised beside the head', () => {
    const plain = hairOf(...Object.values(figure()));
    const raised = hairOf(...Object.values(figure({ hand: true })));
    expect(raised.at.y).toBeCloseTo(plain.at.y, 3);
    expect(raised.r).toBeCloseTo(plain.r, 3);
  });

  it('is null with no skin to measure', () => {
    const group = new THREE.Group();
    const bone = new THREE.Bone();
    group.add(bone);
    expect(hairOf(group, bone)).toBeNull();
  });
});
