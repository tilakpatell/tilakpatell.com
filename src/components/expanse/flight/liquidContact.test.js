import { expect, it } from 'vitest';
import * as T from 'three';
import { liquidContact } from './liquidContact';

it('cuts actual sloping triangles at liquid level and keeps the result through a rebase', () => {
  const scene = new T.Scene(), root = new T.Group();
  root.name = 'flight-ground';
  scene.add(root);
  const mesh = new T.Mesh(new T.PlaneGeometry(32, 32));
  mesh.material.name = 'flight-ground';
  mesh.geometry.rotateX(-Math.PI / 4);
  mesh.geometry.computeBoundingBox();
  mesh.position.set(50000, 0, 0);
  root.add(mesh);
  const field = liquidContact(scene, 0);
  const { data, width } = field.texture.image;
  const centre = () => data[(width + 1) * width / 2];
  field.update(50000, 0);
  expect(centre()).toBeGreaterThan(200);
  expect(data[(width + 1) * width / 2 + 12 * width]).toBe(0);
  const v = field.texture.version;
  root.position.x = -50000;
  field.update(50000, 0);
  expect(field.texture.version).toBe(v);
  field.update(50016, 0);
  expect(data[(width + 1) * width / 2 - 32]).toBeGreaterThan(200);
  mesh.visible = false;
  field.update(50000, 0);
  expect(centre()).toBe(0);
  field.texture.dispose();
});

it('follows a rock through the waterline and clears freed or submerged slots', () => {
  const scene = new T.Scene(), root = new T.Group();
  root.name = 'flight-ground';
  const rocks = new T.InstancedMesh(new T.BoxGeometry(6, 3, 6), new T.MeshBasicMaterial(), 1);
  rocks.name = 'flight-rock';
  root.add(rocks);
  scene.add(root);
  const field = liquidContact(scene, 0);
  for (const y of [8, 0, -8]) {
    rocks.setMatrixAt(0, new T.Matrix4().makeTranslation(0, y, 0));
    rocks.instanceMatrix.needsUpdate = true;
    field.update(0, 0);
    expect(field.texture.image.data.some(Boolean)).toBe(y === 0);
  }
  field.texture.dispose();
});
