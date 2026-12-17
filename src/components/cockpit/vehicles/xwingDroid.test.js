import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { describe, expect, it } from 'vitest';
import { SEAM, droid, fitArtoo, fitGameArtoo } from './xwingDroid';

// a droid shaped as r2d2.glb is: a body 0.8 tall, a gap, a dome of 0.25 on it from 0.84
const fakeArtoo = () => {
  const body = new THREE.CylinderGeometry(0.25, 0.25, 0.8, 24, 4).translate(0, 0.4, 0);
  const dome = new THREE.SphereGeometry(0.25, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.84, 0);
  for (const g of [body, dome]) g.deleteAttribute('normal');
  const scene = new THREE.Group();
  scene.add(new THREE.Mesh(mergeGeometries([body, dome]), new THREE.MeshBasicMaterial()));
  return { scene };
};
// the game's astromech as its file has him: a skinned body on a skeleton
// whose head joint stands at 0.7 of his 0.977 m, its own x the world's up,
// his dome 0.42 across over it
const fakeGameArtoo = () => {
  const scene = new THREE.Group();
  const root = new THREE.Bone();
  root.name = 'Hips';
  const head = new THREE.Bone();
  head.name = 'Head';
  head.position.y = 0.7;
  head.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2); // (its x up)
  root.add(head);
  const g = mergeGeometries([new THREE.CylinderGeometry(0.21, 0.21, 0.7, 16).translate(0, 0.35, 0), new THREE.SphereGeometry(0.21, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.7, 0)]);
  const n = g.attributes.position.count;
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from({ length: n }, (_, i) => [g.attributes.position.getY(i) >= 0.7 ? 1 : 0, 0, 0, 0]).flat(), 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [1, 0, 0, 0]).flat(), 4));
  const mesh = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial());
  mesh.add(root);
  mesh.bind(new THREE.Skeleton([root, head]));
  scene.add(mesh);
  return { scene };
};
const mats = new Proxy({}, { get: () => new THREE.MeshStandardMaterial() });

describe('Artoo in the X-wing’s socket', () => {
  it('splits his dome from his body at the seam, and sizes the dome to the socket', () => {
    expect(SEAM * 1.09).toBeGreaterThan(0.79);
    expect(SEAM * 1.09).toBeLessThan(0.815);
    const a = fitArtoo(fakeArtoo(), { R: 0.2, base: 0.08, floor: -0.05 });
    expect(a.group.scale.x).toBeCloseTo(0.2 / 0.25, 2);
    expect(a.group.position.y).toBe(0.08);
    const ysOf = (mesh) => {
      const p = mesh.geometry.attributes.position;
      return Array.from(mesh.geometry.index.array, (i) => p.getY(i));
    };
    // the dome all over the seam, the body under it, nothing of him far under the deck
    expect(Math.min(...ysOf(a.dome))).toBeGreaterThanOrEqual(-1e-4);
    const body = a.group.children.find((c) => c !== a.dome);
    const bodyYs = ysOf(body);
    expect(bodyYs.length).toBeGreaterThan(0);
    expect(Math.max(...bodyYs)).toBeLessThan(0);
    const low = (-0.05 - 0.08) / a.group.scale.x;
    for (let i = 0; i < bodyYs.length; i += 3) expect(Math.max(bodyYs[i], bodyYs[i + 1], bodyYs[i + 2])).toBeGreaterThanOrEqual(low);
    // lit by the cabin: normals made, a lit material
    expect(a.dome.geometry.attributes.normal).toBeTruthy();
    expect(a.dome.material.isMeshStandardMaterial).toBe(true);
    a.dispose();
  });
  it('stands the built droid in until he lands, then turns his dome as it turned', async () => {
    let land;
    const d = droid(mats, { model: new Promise((r) => (land = r)) });
    expect(d.artoo()).toBe(false);
    land(fakeArtoo());
    await Promise.resolve();
    await Promise.resolve();
    expect(d.artoo()).toBe(true);
    for (let i = 0; i < 400; i++) d.update(1 / 30, i / 30, false);
    const a = d.group.children.at(-1);
    const dome = a.children.find((c) => c.geometry.index.count && Math.min(...Array.from(c.geometry.index.array, (k) => c.geometry.attributes.position.getY(k))) >= -1e-4);
    expect(dome.rotation.y).not.toBe(0);
    d.dispose();
  });
  it('stands the game’s astromech in the socket on his own skeleton, his dome turned by his head joint', async () => {
    const a = fitGameArtoo(fakeGameArtoo(), { R: 0.2, base: 0.08 });
    expect(a.group.scale.x).toBeGreaterThan(0.94); // (0.2 / 0.21, his dome a 16-sided ring)
    expect(a.group.scale.x).toBeLessThan(0.98);
    // his dome's foot (the head joint) at `base` over the deck, facing the seat
    expect(a.group.position.y + 0.7 * a.group.scale.x).toBeCloseTo(0.08, 4);
    expect(a.group.rotation.y).toBeCloseTo(Math.PI, 6);
    let land;
    const d = droid(mats, { model: new Promise((r) => (land = r)) });
    land(fakeGameArtoo());
    await Promise.resolve();
    await Promise.resolve();
    expect(d.artoo()).toBe(true);
    const head = d.group.getObjectByName('Head');
    const rest = head.quaternion.clone();
    for (let i = 0; i < 400; i++) d.update(1 / 30, i / 30, false);
    expect(head.quaternion.angleTo(rest)).toBeGreaterThan(0.05);
    // (turned about the world's up: the joint's x stays up)
    const up = new THREE.Vector3(1, 0, 0).applyQuaternion(head.quaternion);
    expect(up.y).toBeCloseTo(1, 4);
    d.dispose();
  });
  it('keeps the built droid where he won’t load', async () => {
    const d = droid(mats, { model: Promise.resolve(null) });
    await Promise.resolve();
    expect(d.artoo()).toBe(false);
    d.dispose();
  });
});
