import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearGLTFCache } from '../../lib/three/gltfCache';
import { ROCK_FILL } from '../../lib/three/rock';
import { CHUNK_PROPS } from './crashFlavour';
import { PROPS, WARM, clearProps, fitted, fromScene, propReady, propUrl, upgrade, upgradePart, warmProps } from './meshyProps';

// a model as the loader gives one: its mesh under a node that scales it, its positions quantized
// (16-bit, normalised, as a meshopt file's are), 4 long along x
function model() {
  const pos = new THREE.BufferAttribute(new Int16Array([-32767, -8000, -8000, 32767, 8000, 8000, 0, 8000, -8000]), 3, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', pos);
  g.setIndex([0, 1, 2]);
  const map = new THREE.Texture();
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: 0.8 }));
  const node = new THREE.Group();
  node.scale.setScalar(2);
  node.position.set(5, 0, 0);
  node.add(mesh);
  const scene = new THREE.Group();
  scene.add(node);
  return { scene, map };
}
const loaderOf = (m) => ({ loadAsync: vi.fn(async () => m) });

afterEach(() => {
  clearGLTFCache();
  clearProps();
});

describe('the universe’s props', () => {
  it('takes a model’s mesh into the scene’s frame, centred, a unit across, its positions unclamped', () => {
    const p = fromScene(model().scene);
    p.geometry.computeBoundingBox();
    const size = p.geometry.boundingBox.getSize(new THREE.Vector3());
    const mid = p.geometry.boundingBox.getCenter(new THREE.Vector3());
    expect(size.x).toBeCloseTo(1, 5); // (4 long along x: past the integers' ±1 before it was scaled)
    expect(size.y).toBeCloseTo(16000 / 32767 / 2, 4);
    expect(mid.length()).toBeLessThan(1e-6);
    expect(p.geometry.attributes.position.array).toBeInstanceOf(Float32Array);
  });

  it('fits a prop to the shape it stands in for: its longest side, where it was, turned first', () => {
    const p = fromScene(model().scene);
    const built = new THREE.BoxGeometry(0.5, 3, 0.5).translate(0, 1, 0);
    const g = fitted(p.geometry, built, { turn: [0, 0, Math.PI / 2] });
    const size = g.boundingBox.getSize(new THREE.Vector3());
    expect(size.y).toBeCloseTo(3, 4); // (along x, turned up y, 3 long as the box is)
    expect(g.boundingBox.getCenter(new THREE.Vector3()).y).toBeCloseTo(1, 4);
    expect(p.geometry.boundingBox.getSize(new THREE.Vector3()).x).toBeCloseTo(1, 5); // (the made one untouched)
  });

  // (the owner's rule, 2026-12-14: every level draws Ultra's picture, made cheaper, never with something left out;
  // the low tier drew the built stand-ins and never the models, 2026-12-15)
  it('puts the model in on the low tier too, fetched when a mesh asks for it, with nothing warmed ahead', async () => {
    const loader = loaderOf(model());
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const was = mesh.geometry;
    expect(await upgrade(mesh, 'ore', { tier: 'low', loader })).toBe(true);
    expect(mesh.geometry).not.toBe(was);
    expect(mesh.userData.prop).toBe('ore');
    expect(loader.loadAsync.mock.calls.map(([url]) => url)).toEqual([propUrl('ore')]);
  });

  it('puts the model in from mid up, fetched once for every mesh that wants it, with its look', async () => {
    const { scene, map } = model();
    const loader = loaderOf({ scene });
    const a = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshStandardMaterial({ vertexColors: true }), 4);
    const b = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const [okA, okB] = await Promise.all([upgrade(a, 'crystal', { loader }), upgrade(b, 'crystal', { loader })]);
    expect(okA && okB).toBe(true);
    expect(loader.loadAsync).toHaveBeenCalledTimes(1);
    expect(loader.loadAsync).toHaveBeenCalledWith(propUrl('crystal'));
    expect(a.geometry.boundingBox.getSize(new THREE.Vector3()).x).toBeCloseTo(2, 4);
    expect(a.material.map).toBe(map);
    expect(a.material.vertexColors).toBe(false);
    // (the crystals glow their own colours)
    expect(a.material.emissiveMap).toBe(map);
    expect(a.material.emissiveIntensity).toBe(PROPS.crystal.look.emissive);
    expect(a.material).not.toBe(b.material); // (each mesh's own, to dispose)
    expect(a.userData.prop).toBe('crystal');
  });

  it('brings Meshy’s rock up to the belt’s stone: its albedo raised, no metal, lit in its shade as rock', async () => {
    for (const name of ['asteroid', 'asteroidlo']) {
      clearGLTFCache();
      clearProps();
      const { scene } = model();
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
      expect(await upgrade(mesh, name, { loader: loaderOf({ scene }) })).toBe(true);
      expect(mesh.material.color.r).toBeCloseTo(PROPS[name].look.albedo, 5);
      expect(mesh.material.metalness).toBe(0);
      expect(mesh.material.userData.fill ?? 0).toBe(ROCK_FILL); // (nought: no fill is asked for)
    }
    // (its map's mean is 0.05 linear, the belt's stone's 0.18: the gain takes it most of the way)
    expect(PROPS.asteroid.look.albedo * 0.05).toBeGreaterThan(0.12);
    expect(PROPS.asteroid.look.albedo * 0.05).toBeLessThan(0.2);
  });

  it('raises no texel of Meshy’s rock past an albedo of one', async () => {
    const { readFileSync } = await import('node:fs');
    const sharp = (await import('sharp')).default;
    const lin = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
    for (const name of ['asteroid', 'asteroidlo']) {
      // (the GLB's base colour map, read from its binary chunk)
      const glb = readFileSync(new URL(`../../../public/models/universe/props/${name}.glb`, import.meta.url));
      const jsonLength = glb.readUInt32LE(12);
      const json = JSON.parse(glb.subarray(20, 20 + jsonLength).toString());
      const bin = glb.subarray(20 + jsonLength + 8);
      const tex = json.textures[json.materials[0].pbrMetallicRoughness.baseColorTexture.index];
      const view = json.bufferViews[json.images[tex.source ?? Object.values(tex.extensions ?? {})[0].source].bufferView];
      const start = view.byteOffset ?? 0;
      const { data, info } = await sharp(bin.subarray(start, start + view.byteLength)).raw().toBuffer({ resolveWithObject: true });
      let most = 0;
      for (let i = 0; i < data.length; i += info.channels) most = Math.max(most, lin(data[i]), lin(data[i + 1]), lin(data[i + 2]));
      expect(most * PROPS[name].look.albedo).toBeLessThanOrEqual(1);
    }
  });

  it('lays the maps on a material the map still drives, the same one, where told to adopt', async () => {
    const { scene, map } = model();
    const own = new THREE.MeshStandardMaterial({ color: '#888888', emissive: '#ff7a2a', emissiveIntensity: 3 });
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), own, 2);
    await upgrade(mesh, 'plate', { adopt: true, loader: loaderOf({ scene }) });
    expect(mesh.material).toBe(own);
    expect(own.map).toBe(map);
    expect(own.emissiveIntensity).toBe(3);
    expect(own.color.getHex()).toBe(0xffffff);
  });

  it('frees the built shape where it was the mesh’s alone, and leaves one gone since as it was', async () => {
    const m = model();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const geo = mesh.geometry;
    const gone = vi.fn();
    geo.addEventListener('dispose', gone);
    await upgrade(mesh, 'canister', { free: true, loader: loaderOf(m) });
    expect(gone).toHaveBeenCalled();
    const later = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const was = later.geometry;
    later.userData.propGone = true;
    expect(await upgrade(later, 'canister', { loader: loaderOf(m) })).toBe(false);
    expect(later.geometry).toBe(was);
  });

  it('keeps the built shape when the file fails', async () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const was = mesh.geometry;
    expect(await upgrade(mesh, 'comet', { loader: { loadAsync: async () => Promise.reject(new Error('404')) } })).toBe(false);
    expect(mesh.geometry).toBe(was);
  });

  it('hands a thing’s part its model, the meshes made from it swapped, its tint paled', async () => {
    const part = { name: 'rocks', prop: 'asteroidlo', geometry: new THREE.BoxGeometry(), material: new THREE.MeshStandardMaterial(), tint: '#6b5f55' };
    const old = part.geometry;
    const freed = vi.fn();
    old.addEventListener('dispose', freed);
    const swapped = vi.fn((p) => expect(p.geometry).not.toBe(old));
    expect(await upgradePart(part, { swapped, loader: loaderOf(model()) })).toBe(true);
    expect(swapped).toHaveBeenCalledWith(part);
    expect(freed).toHaveBeenCalled();
    expect(part.tint).toBe('#f2f2f2');
  });

  it('puts a model already in in place within the call that asks for it: no frame of the built shape', async () => {
    const loader = loaderOf(model());
    const first = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    await upgrade(first, 'ore', { loader });
    expect(propReady('ore')).toBe(true);
    const later = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const built = later.geometry;
    const pending = upgrade(later, 'ore', { loader });
    expect(later.geometry).not.toBe(built); // (before the promise has settled)
    expect(later.userData.prop).toBe('ore');
    expect(await pending).toBe(true);
  });

  it('warms what an event brings, from mid up, one after another, and nothing ahead on the low tier', async () => {
    const loader = loaderOf(model());
    await warmProps({ tier: 'low', loader, now: true });
    expect(loader.loadAsync).not.toHaveBeenCalled();
    await warmProps({ tier: 'mid', loader, now: true });
    expect(loader.loadAsync.mock.calls.map(([url]) => url)).toEqual(WARM.map(propUrl));
    for (const name of WARM) expect(propReady(name), name).toBe(true);
    expect(WARM.every((name) => PROPS[name])).toBe(true);
  });

  it('starts a warm waiting for the first frame at once when the loading page asks for it now', async () => {
    // (a page whose map has not drawn: the first ask waits for its first frame, ./startAhead.js's ask does not)
    vi.stubGlobal('document', { querySelector: () => null, documentElement: {}, body: {} });
    vi.stubGlobal('MutationObserver', class { observe() {} disconnect() {} });
    try {
      const loader = loaderOf(model());
      const deferred = warmProps({ tier: 'mid', loader });
      await Promise.resolve();
      expect(loader.loadAsync).not.toHaveBeenCalled();
      expect(warmProps({ tier: 'mid', loader, now: true })).toBe(deferred);
      await deferred;
      expect(loader.loadAsync.mock.calls.map(([url]) => url)).toEqual(WARM.map(propUrl));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('gives a painted creature its skin, and asked for, its swim', async () => {
    const { scene } = model();
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.3, 1), new THREE.MeshStandardMaterial(), 3);
    expect(await upgrade(mesh, 'purrgil', { swim: true, loader: loaderOf({ scene }) })).toBe(true);
    expect(mesh.geometry.getAttribute('uv')).toBeTruthy();
    expect(mesh.material.map).toBeTruthy();
    expect(mesh.geometry.morphAttributes.position).toHaveLength(2);
    // (an instanced mesh's weights, a row for every instance it holds, made before it's drawn)
    expect(mesh.morphTexture.image.height).toBe(3);
    expect(mesh.morphTargetInfluences).toEqual([0, 0]);
    // (not asked for: no swim, as lane 4a's drawers have it)
    const part = { name: 'body', prop: 'ray', geometry: new THREE.BoxGeometry(), material: new THREE.MeshStandardMaterial() };
    await upgradePart(part, { loader: loaderOf(model()) });
    expect(part.geometry.getAttribute('uv')).toBeTruthy();
    expect(part.geometry.morphAttributes.position).toBeUndefined();
  });

  it('has a model on disk for every prop it names, and every part of lane 4a’s that names one names a prop it has', async () => {
    const { existsSync } = await import('node:fs');
    for (const name of Object.keys(PROPS)) expect(existsSync(`public${propUrl(name)}`), name).toBe(true);
    const { DRAWN, partsOf } = await import('./things/shapes');
    for (const kind of DRAWN) for (const p of partsOf(kind)) if (p.prop) expect(PROPS[p.prop], `${kind}:${p.name}`).toBeTruthy();
    // (and every model a crash's or a ring's flakes are drawn as: crashFlavour.js)
    for (const p of CHUNK_PROPS) expect(PROPS[p], p).toBeTruthy();
  });
});
