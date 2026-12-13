import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { mergeStill } from './mergeStill';

// a thing built from shapes as a gun in the hand is: boxes and tubes in a
// few materials, each a mesh of its own, and a named point
function built() {
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: '#111' });
  const steel = new THREE.MeshStandardMaterial({ color: '#999' });
  const add = (geo, m, x) => {
    const o = new THREE.Mesh(geo, m);
    o.position.x = x;
    o.castShadow = true;
    g.add(o);
    return o;
  };
  add(new THREE.BoxGeometry(1, 1, 1), dark, 0).name = 'grip';
  add(new THREE.BoxGeometry(1, 1, 1), dark, 2);
  add(new THREE.CylinderGeometry(0.5, 0.5, 1, 8).rotateX(Math.PI / 2), steel, 4);
  add(new THREE.BoxGeometry(1, 1, 1), steel, 6).rotation.y = Math.PI / 4;
  const muzzle = new THREE.Object3D();
  muzzle.name = 'muzzle';
  muzzle.position.z = 3;
  g.add(muzzle);
  return { g, dark, steel };
}
const trisOf = (o) => (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
const meshesOf = (g) => {
  const out = [];
  g.traverse((o) => o.isMesh && out.push(o));
  return out;
};

describe('mergeStill', () => {
  it('draws a thing built from many shapes as one mesh a material', () => {
    const { g, dark, steel } = built();
    const before = meshesOf(g).reduce((n, o) => n + trisOf(o), 0);
    mergeStill(g);
    const after = meshesOf(g);
    expect(after).toHaveLength(2);
    expect(new Set(after.map((o) => o.material))).toEqual(new Set([dark, steel]));
    expect(after.reduce((n, o) => n + trisOf(o), 0)).toBe(before);
  });

  it('leaves every shape where it stood', () => {
    const { g } = built();
    g.position.set(5, 1, -2);
    g.rotation.y = 0.7;
    g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g, true); // (by its vertices)
    mergeStill(g);
    g.updateMatrixWorld(true);
    const merged = new THREE.Box3().setFromObject(g, true); // (by its vertices)
    expect(merged.min.distanceTo(box.min)).toBeLessThan(1e-5);
    expect(merged.max.distanceTo(box.max)).toBeLessThan(1e-5);
  });

  it('keeps the named points, and casts a shadow where a shape did', () => {
    const { g } = built();
    mergeStill(g);
    expect(g.getObjectByName('muzzle')?.position.z).toBe(3);
    expect(meshesOf(g).every((o) => o.castShadow)).toBe(true);
    const { g: g2 } = built();
    g2.traverse((o) => (o.castShadow = false));
    mergeStill(g2);
    expect(meshesOf(g2).some((o) => o.castShadow)).toBe(false);
  });

  it('leaves alone what moves by itself or is drawn its own way', () => {
    const { g, dark } = built();
    const skinned = new THREE.SkinnedMesh(new THREE.BoxGeometry(1, 1, 1), dark);
    const many = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), dark, 3);
    const hidden = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), dark);
    hidden.visible = false;
    const parent = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), dark);
    parent.add(new THREE.Object3D());
    const kept = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), dark);
    kept.name = 'blade';
    g.add(skinned, many, hidden, parent, kept);
    mergeStill(g, { keep: (o) => o.name === 'blade' });
    for (const o of [skinned, many, hidden, parent, kept]) expect(o.parent).toBe(g);
    expect(meshesOf(g)).toHaveLength(2 + 5);
  });

  it('frees what it made, and a thing of one shape a material is left as it is', () => {
    const { g } = built();
    const made = mergeStill(g);
    let freed = 0;
    for (const o of meshesOf(g)) o.geometry.addEventListener('dispose', () => freed++);
    made.dispose();
    expect(freed).toBe(2);
    const one = new THREE.Group();
    const only = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
    one.add(only);
    expect(mergeStill(one).meshes).toHaveLength(0);
    expect(only.parent).toBe(one);
  });
});
