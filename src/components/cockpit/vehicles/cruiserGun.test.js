import { beforeAll, describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { GUN_GRIP, PORTAL_GUN_URL, loadPortalGun, portalGunModel } from './cruiserGun';
import { gripHand } from './cruiserHands';

// The file itself, its nodes and shapes as three would build them (its
// pictures aside: a stand-in material on each, the glass clear as the file has it)
let file = null;
beforeAll(async () => {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(fileURLToPath(new URL(`../../../../public${PORTAL_GUN_URL}`, import.meta.url)));
  const map = new THREE.Texture();
  const build = (node) => {
    const mesh = node.getMesh();
    let o;
    if (mesh) {
      const prim = mesh.listPrimitives()[0];
      const pos = prim.getAttribute('POSITION');
      const xyz = new Float32Array(pos.getCount() * 3);
      for (let i = 0; i < pos.getCount(); i++) xyz.set(pos.getElement(i, []), i * 3);
      const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(xyz, 3));
      const glass = prim.getMaterial().getAlphaMode() === 'BLEND';
      o = new THREE.Mesh(
        geo,
        glass
          ? new THREE.MeshPhysicalMaterial({ color: 0x000000, transparent: true, opacity: 0, roughness: 0.24 })
          : new THREE.MeshPhysicalMaterial({ map, roughness: 1, metalness: 0, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 6.9, side: THREE.DoubleSide }),
      );
    } else o = new THREE.Group();
    o.name = node.getName();
    new THREE.Matrix4().fromArray(node.getMatrix()).decompose(o.position, o.quaternion, o.scale);
    for (const child of node.listChildren()) o.add(build(child));
    return o;
  };
  const scene = new THREE.Group();
  for (const node of doc.getRoot().listScenes()[0].listChildren()) scene.add(build(node));
  file = { scene };
}, 30000);

const meshes = (gun) => {
  const out = {};
  gun.traverse((o) => {
    if (o.isMesh) out[/Glass/.test(o.name) ? 'glass' : 'body'] = o;
  });
  return out;
};
const boxIn = (mesh, frame) => {
  frame.updateMatrixWorld(true);
  const inv = frame.matrixWorld.clone().invert();
  const box = new THREE.Box3();
  const p = new THREE.Vector3();
  const pos = mesh.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) box.expandByPoint(p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(inv));
  return box;
};

describe('the portal gun from its model', () => {
  it('is the wardrobe’s credited file', async () => {
    expect(PORTAL_GUN_URL).toBe('/models/wardrobe/portalgun.glb');
    const credits = (await import('../../../data/modelCredits.json')).default;
    expect(Object.values(credits).some((m) => m.file === PORTAL_GUN_URL && m.also?.includes('universe'))).toBe(true);
  });

  it('falls back to the drawn gun when the file doesn’t load, or isn’t the gun', async () => {
    const drawn = new THREE.Group();
    const fallback = () => drawn;
    const Standard = THREE.MeshStandardMaterial;
    expect(await loadPortalGun({ Standard, fallback, load: () => Promise.reject(new Error('offline')) })).toBe(drawn);
    expect(await loadPortalGun({ Standard, fallback, load: async () => null })).toBe(drawn);
    expect(await loadPortalGun({ Standard, fallback, load: async () => ({ scene: new THREE.Group() }) })).toBe(drawn);
    const gun = await loadPortalGun({ Standard, fallback, load: async () => file });
    expect(gun).not.toBe(drawn);
    expect(gun.userData.tip).toBeInstanceOf(THREE.Object3D);
  });

  it.each([THREE.MeshStandardMaterial, MeshStandardNodeMaterial])('keeps the file’s maps and glow, its glass a faint shell without a line (%s)', (Standard) => {
    const gun = portalGunModel(file, Standard);
    const { body, glass } = meshes(gun);
    const original = meshes(file.scene).body;
    expect(body.material).toBeInstanceOf(Standard);
    expect(body.material).not.toBe(original.material);
    expect(body.material.map).toBe(original.material.map);
    expect(body.material.emissiveMap).toBe(original.material.emissiveMap);
    expect(body.material.emissiveIntensity).toBeCloseTo(6.9);
    expect(body.geometry).toBe(original.geometry);
    expect(body.userData.noInk).toBeUndefined();
    expect(glass.material).toBeInstanceOf(Standard);
    expect(glass.material.transparent).toBe(true);
    expect(glass.material.opacity).toBeGreaterThan(0.1);
    expect(glass.material.opacity).toBeLessThan(0.4);
    expect(glass.material.depthWrite).toBe(false);
    expect(glass.userData.noInk).toBe(true);
  });

  it('points its emitter along +z, its bulb up, its grip back and down, the tip at the emitter’s mouth', () => {
    const gun = portalGunModel(file, THREE.MeshStandardMaterial);
    const { body, glass } = meshes(gun);
    const b = boxIn(body, gun);
    const g = boxIn(glass, gun);
    const mid = b.getCenter(new THREE.Vector3());
    const size = b.getSize(new THREE.Vector3());
    // level, a barrel longer than it is tall or wide, about a quarter metre in the hand (scale 1.25)
    expect(size.z).toBeGreaterThan(size.y * 1.4);
    expect(size.z).toBeGreaterThan(size.x * 2);
    expect(size.z * 1.25).toBeGreaterThan(0.2);
    expect(size.z * 1.25).toBeLessThan(0.3);
    expect(Math.abs(mid.x)).toBeLessThan(0.002);
    // the bulb on top, towards the front
    const bulb = g.getCenter(new THREE.Vector3());
    expect(bulb.y).toBeGreaterThan(mid.y + 0.02);
    expect(bulb.z).toBeGreaterThan(mid.z);
    // the grip’s foot: the lowest of the gun, at the back
    const foot = new THREE.Vector3();
    let n = 0;
    const pos = body.geometry.attributes.position;
    const p = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(body.matrixWorld);
      if (p.y < b.min.y + 0.004) (foot.add(p), n++);
    }
    foot.divideScalar(n);
    expect(foot.z).toBeLessThan(mid.z - size.z * 0.25);
    // the tip on the front face, its middle, below the bulb
    const tip = gun.userData.tip.position;
    expect(tip.z).toBeCloseTo(b.max.z, 2);
    expect(Math.abs(tip.x)).toBeLessThan(0.002);
    expect(tip.y).toBeGreaterThan(b.min.y);
    expect(tip.y).toBeLessThan(bulb.y);
  });

  it('sits in the right fist: the grip through it, nothing out past the fingers or into the palm, the barrel over the first finger', () => {
    const r = 0.022;
    const hand = gripHand(null, { r, side: 'r' });
    const G = hand.userData.grip;
    // as the cockpit’s holster has it in the hand
    const gun = portalGunModel(file, THREE.MeshStandardMaterial);
    gun.position.copy(G).add(GUN_GRIP);
    gun.rotation.set(0, 0, -Math.PI / 2);
    gun.scale.setScalar(1.25);
    gun.updateMatrixWorld(true);
    const { body } = meshes(gun);
    const pos = body.geometry.attributes.position;
    const p = new THREE.Vector3();
    const across = new THREE.Vector2();
    let n = 0;
    let out = 0;
    let palm = -1;
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(body.matrixWorld);
      // across the fingers’ width on the bar (the little finger’s side to the first’s)
      if (Math.abs(p.x) > 0.036) continue;
      const rho = Math.hypot(p.y - G.y, p.z - G.z);
      across.add(new THREE.Vector2(p.y - G.y, p.z - G.z));
      n++;
      out = Math.max(out, rho);
      palm = Math.max(palm, p.y - G.y);
    }
    // (the grip’s middle on the bar: its shape round it, centred)
    expect(n).toBeGreaterThan(40);
    expect(across.divideScalar(n).length()).toBeLessThan(0.008);
    // (the fingers’ outsides are a finger’s thickness past r and the gap; the palm’s face just over the bar)
    expect(out).toBeLessThan(0.034);
    expect(palm).toBeLessThan(r);
  });
});
