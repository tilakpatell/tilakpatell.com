import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

// the table is one a page: each test starts on a new page
let outlivers;
beforeEach(async () => {
  vi.resetModules();
  ({ outlivers } = await import('./outlivers'));
});

const table = () => {
  const t = new THREE.DataTexture(new Uint16Array(512), 16, 16);
  let freed = 0;
  t.addEventListener('dispose', () => (freed += 1));
  return { t, freed: () => freed };
};
const sceneWith = (mat) => {
  const scene = new THREE.Scene();
  const group = new THREE.Group();
  group.add(new THREE.Mesh(new THREE.BoxGeometry(), mat));
  scene.add(group);
  return scene;
};
const drawing = (mat, lut) => ({ properties: { get: (m) => (m === mat ? { uniforms: { dfgLUT: { value: lut } } } : {}) } });

describe('outlivers', () => {
  it('finds three’s lookup table in a drawn material and lets go of it when the renderer is gone', () => {
    const lut = table();
    const mat = new THREE.MeshStandardMaterial();
    const keep = outlivers(drawing(mat, lut.t));
    keep.note(sceneWith(mat));
    keep.release();
    expect(lut.freed()).toBe(1);
  });

  it('lets go of nothing while no frame has drawn a physical material', () => {
    const keep = outlivers({ properties: { get: () => ({}) } });
    keep.note(sceneWith(new THREE.MeshBasicMaterial()));
    expect(() => keep.release()).not.toThrow();
  });

  it('looks every fifteenth frame until it is found, and not after', () => {
    let asked = 0;
    const mat = new THREE.MeshStandardMaterial();
    const scene = sceneWith(mat);
    const keep = outlivers({ properties: { get: () => (asked++, {}) } });
    for (let i = 0; i < 30; i++) keep.note(scene);
    expect(asked).toBe(2);
    const lut = table();
    let found = 0;
    const later = outlivers({ properties: { get: () => (found++, { uniforms: { dfgLUT: { value: lut.t } } }) } });
    for (let i = 0; i < 40; i++) later.note(scene);
    expect(found).toBe(1);
  });

  it('knows the table for every renderer on the page once one has found it', () => {
    const lut = table();
    const mat = new THREE.MeshStandardMaterial();
    outlivers(drawing(mat, lut.t)).note(sceneWith(mat));
    const late = outlivers({ properties: { get: () => ({}) } });
    late.release();
    expect(lut.freed()).toBe(1);
  });
});
