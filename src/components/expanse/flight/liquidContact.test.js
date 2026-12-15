import { expect, it } from 'vitest';
import * as T from 'three';
import { FAR, liquidContact } from './liquidContact';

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

it('interpolates submerged riverbed triangles independently from waterline foam', () => {
  const scene = new T.Scene(), root = new T.Group();
  root.name = 'flight-ground';
  scene.add(root);
  const g = new T.PlaneGeometry(32, 32).rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, -4 - .2 * pos.getX(i));
  g.computeBoundingBox();
  const bed = new T.Mesh(g);
  bed.material.name = 'flight-ground';
  bed.position.set(-50000, 2, 16);
  root.add(bed);
  const field = liquidContact(scene, 2, { depth: true });
  const { data, width } = field.texture.image;
  const sample = (i, j = 128) => data[2 * (j * width + i) + 1];
  field.update(-50000, 16);
  expect(field.texture.format).toBe(T.RGFormat);
  expect(sample(0)).toBe(0);
  for (let i = 97; i < 160; i++) {
    // Sample on the shared diagonal as well. Neither triangle can leave a gap.
    const depth = 4 + .1 * (i - 127.5);
    expect(Math.abs((255 - sample(i)) * 12 / 254 - depth)).toBeLessThan(.025);
    expect(sample(i, 255 - i)).toBe(sample(i));
    expect(data[2 * (128 * width + i)]).toBe(0);
  }
  const before = field.texture.version;
  root.position.set(50000, -40, -16);
  field.update(-49999, 16);
  expect(field.texture.version).toBe(before);
  const v = sample(128);
  field.update(-49984, 16);
  expect(sample(96)).toBe(v);
  bed.visible = false;
  field.update(-49984, 16);
  expect(sample(96)).toBe(0);
  field.texture.dispose();
});

it('keeps rock contacts and the foam boundary unchanged while ignoring vertical terrain skirts', () => {
  const scene = new T.Scene(), root = new T.Group();
  root.name = 'flight-ground';
  scene.add(root);
  const bank = new T.Mesh(new T.PlaneGeometry(32, 32).rotateX(-Math.PI / 4));
  const skirt = new T.Mesh(new T.PlaneGeometry(40, 40));
  const rocks = new T.InstancedMesh(new T.BoxGeometry(4, 4, 4), new T.MeshBasicMaterial(), 1);
  rocks.name = 'flight-rock';
  rocks.setMatrixAt(0, new T.Matrix4().makeTranslation(24, 0, 0));
  for (const mesh of [bank, skirt]) {
    mesh.material.name = 'flight-ground';
    mesh.geometry.computeBoundingBox();
  }
  root.add(bank, skirt, rocks);
  const lava = liquidContact(scene, 0);
  const sea = liquidContact(scene, 0, { depth: true });
  lava.update(0, 0);
  sea.update(0, 0);
  const data = sea.texture.image.data;
  expect(data.filter((_, i) => i % 2 === 0)).toEqual(lava.texture.image.data);
  expect(data[2 * (128 * 256 + 176)]).toBeGreaterThan(0);
  expect(data[2 * (128 * 256 + 176) + 1]).toBe(0);
  lava.texture.dispose();
  sea.texture.dispose();
});

it('keeps a wider, coarser chart of the bed alone for a sea, out where the near one has none', () => {
  const scene = new T.Scene(), root = new T.Group();
  root.name = 'flight-ground';
  scene.add(root);
  // (a beach 180 m off: out of the near chart's 64 m, inside the far one's 256)
  const g = new T.PlaneGeometry(40, 40).rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, -2 - .1 * pos.getX(i));
  g.computeBoundingBox();
  const beach = new T.Mesh(g);
  beach.material.name = 'flight-ground';
  beach.position.set(180, 0, 0);
  const rocks = new T.InstancedMesh(new T.BoxGeometry(6, 6, 6), new T.MeshBasicMaterial(), 1);
  rocks.name = 'flight-rock';
  rocks.setMatrixAt(0, new T.Matrix4().makeTranslation(180, 0, 0));
  root.add(beach, rocks);
  const near = liquidContact(scene, 0, { depth: true });
  const far = liquidContact(scene, 0, { depth: true, bank: false, ...FAR });
  near.update(0, 0);
  far.update(0, 0);
  expect(far.width).toBe(512);
  expect(near.texture.image.data.some(Boolean)).toBe(false);
  const { data, width } = far.texture.image;
  // (the texel at 180 m, the middle row: 2 m a texel)
  const at = (x) => 2 * (128 * width + Math.round(x / 2 + 127.5)) + 1;
  expect(Math.abs((255 - data[at(180)]) * 12 / 254 - 2)).toBeLessThan(.1);
  expect(Math.abs((255 - data[at(170)]) * 12 / 254 - 1)).toBeLessThan(.15);
  // (no bank, no rock: the bed's depth alone)
  expect(data.filter((_, i) => i % 2 === 0).some(Boolean)).toBe(false);
  // (redrawn at an eighth of its width: 64 m)
  const v = far.texture.version;
  far.update(30, 0);
  expect(far.texture.version).toBe(v);
  far.update(40, 0);
  expect(far.texture.version).toBeGreaterThan(v);
  near.texture.dispose();
  far.texture.dispose();
});
