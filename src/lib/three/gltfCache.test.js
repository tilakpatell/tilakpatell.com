import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { clearGLTFCache, cloneScene, forgetGLTF, gltfStats, loadGLTF } from './gltfCache';
import { disposeTree } from './renderer';

// a parsed model: one textured mesh (and, for the skinned case, one with bones)
const model = () => {
  const map = new THREE.Texture();
  const scene = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map }));
  scene.add(mesh);
  return { scene, animations: [], mesh, map };
};

const skinned = () => {
  const bone = new THREE.Bone();
  const geometry = new THREE.BoxGeometry();
  const count = geometry.attributes.position.count;
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(count * 4).fill(0), 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Array(count).fill([1, 0, 0, 0]).flat(), 4));
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial());
  mesh.add(bone);
  mesh.bind(new THREE.Skeleton([bone]));
  const scene = new THREE.Group();
  scene.add(mesh);
  return { scene, animations: [], mesh, bone };
};

beforeEach(() => clearGLTFCache());

describe('loadGLTF', () => {
  it('marks what its copies share (geometry, textures) so a copy freed with keepShared keeps them, and frees its own materials', async () => {
    const gltf = model();
    const loader = { loadAsync: vi.fn(async () => gltf) };
    const g = await loadGLTF('/s.glb', { loader });
    expect(g.mesh.geometry.userData.shared).toBe(true);
    expect(g.map.userData.shared).toBe(true);
    const copy = cloneScene(g);
    const mesh = copy.children[0];
    const freed = [];
    for (const [name, thing] of [['geometry', mesh.geometry], ['map', mesh.material.map], ['material', mesh.material]]) thing.addEventListener('dispose', () => freed.push(name));
    disposeTree(copy, { keepShared: true });
    expect(freed).toEqual(['material']);
    // (without it, everything, as other worlds have it)
    const again = cloneScene(g);
    const all = [];
    again.children[0].geometry.addEventListener('dispose', () => all.push('geometry'));
    disposeTree(again);
    expect(all).toEqual(['geometry']);
  });

  it('fetches and parses each url once', async () => {
    const gltf = model();
    const loader = { loadAsync: vi.fn(async () => gltf) };
    const [a, b] = await Promise.all([loadGLTF('/a.glb', { loader }), loadGLTF('/a.glb', { loader })]);
    const c = await loadGLTF('/a.glb', { loader });
    expect(loader.loadAsync).toHaveBeenCalledTimes(1);
    expect(loader.loadAsync).toHaveBeenCalledWith('/a.glb');
    expect(a).toBe(gltf);
    expect(b).toBe(gltf);
    expect(c).toBe(gltf);
    await loadGLTF('/b.glb', { loader });
    expect(loader.loadAsync).toHaveBeenCalledTimes(2);
    expect(gltfStats()).toEqual({ requests: 4, parses: 2 });
  });

  it('forgets a failure so the next call retries', async () => {
    const gltf = model();
    const loader = { loadAsync: vi.fn().mockRejectedValueOnce(new Error('404')).mockResolvedValueOnce(gltf) };
    expect(await loadGLTF('/a.glb', { loader })).toBeNull();
    expect(await loadGLTF('/a.glb', { loader })).toBe(gltf);
    expect(loader.loadAsync).toHaveBeenCalledTimes(2);
    expect(await loadGLTF('/a.glb', { loader })).toBe(gltf);
    expect(loader.loadAsync).toHaveBeenCalledTimes(2);
  });
});

describe('forgetGLTF', () => {
  it('forgets a file, so it is fetched again, and frees its pictures, a decoded one closed', async () => {
    const gltf = model();
    const close = vi.fn();
    gltf.map.image = { width: 4, height: 4, close };
    const freed = vi.fn();
    gltf.map.addEventListener('dispose', freed);
    const loader = { loadAsync: vi.fn(async () => gltf) };
    await loadGLTF('/f.glb', { loader });
    forgetGLTF('/f.glb');
    await Promise.resolve();
    expect(freed).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
    await loadGLTF('/f.glb', { loader });
    expect(loader.loadAsync).toHaveBeenCalledTimes(2);
    forgetGLTF('/never.glb'); // (one never asked for: nothing)
  });
});

describe('cloneScene', () => {
  it('clones with materials of its own and the textures and geometry shared', () => {
    const gltf = model();
    const clone = cloneScene(gltf);
    const mesh = clone.children[0];
    expect(clone).not.toBe(gltf.scene);
    expect(mesh).not.toBe(gltf.mesh);
    expect(mesh.material).not.toBe(gltf.mesh.material);
    expect(mesh.material.map).toBe(gltf.map);
    expect(mesh.geometry).toBe(gltf.mesh.geometry);
  });

  it('clones each material of a mesh that has several', () => {
    const gltf = model();
    const second = new THREE.MeshStandardMaterial({ color: 'red' });
    gltf.mesh.material = [gltf.mesh.material, second];
    const mesh = cloneScene(gltf).children[0];
    expect(mesh.material).toHaveLength(2);
    expect(mesh.material[0]).not.toBe(gltf.mesh.material[0]);
    expect(mesh.material[1]).not.toBe(second);
    expect(mesh.material[1].color.getHexString()).toBe(second.color.getHexString());
    expect(mesh.material[0].map).toBe(gltf.map);
  });

  it('meshes that shared a material share its clone, one new material for the lot', () => {
    const gltf = model();
    const shared = gltf.mesh.material;
    const other = new THREE.Mesh(new THREE.SphereGeometry(), shared);
    const lone = new THREE.Mesh(new THREE.SphereGeometry(), new THREE.MeshStandardMaterial({ color: 'blue' }));
    gltf.scene.add(other, lone);
    const [a, b, c] = cloneScene(gltf).children;
    expect(a.material).toBe(b.material);
    expect(a.material).not.toBe(shared);
    expect(a.material.map).toBe(gltf.map);
    expect(c.material).not.toBe(a.material);
    expect(c.material).not.toBe(lone.material);
    // (and each call makes its own, so a copy's disposal leaves the next alone)
    expect(cloneScene(gltf).children[0].material).not.toBe(a.material);
  });

  it('a mesh with several materials shares them with the meshes that use them singly', () => {
    const gltf = model();
    const first = gltf.mesh.material;
    const second = new THREE.MeshStandardMaterial({ color: 'red' });
    gltf.scene.add(new THREE.Mesh(new THREE.SphereGeometry(), [second, first]));
    const [a, b] = cloneScene(gltf).children;
    expect(b.material[1]).toBe(a.material);
    expect(b.material[0]).not.toBe(second);
  });

  it('a cached entry still clones after an earlier clone is disposed', () => {
    const gltf = model();
    const first = cloneScene(gltf);
    first.children[0].material.dispose();
    const again = cloneScene(gltf);
    expect(again.children[0].material).not.toBe(first.children[0].material);
    expect(again.children[0].material.map).toBe(gltf.map);
    expect(gltf.mesh.material.map).toBe(gltf.map);
  });

  it('gives a skinned model bones of its own', () => {
    const gltf = skinned();
    const clone = cloneScene(gltf);
    const mesh = clone.children[0];
    expect(mesh.isSkinnedMesh).toBe(true);
    expect(mesh.skeleton).not.toBe(gltf.mesh.skeleton);
    expect(mesh.skeleton.bones[0]).not.toBe(gltf.bone);
    expect(mesh.material).not.toBe(gltf.mesh.material);
    expect(mesh.geometry).toBe(gltf.mesh.geometry);
  });

  it('keeps the parts of a body on one skeleton sharing one in the copy', () => {
    const gltf = skinned();
    // (a second part on the same skin, as a glTF mesh of several primitives is)
    const part = new THREE.SkinnedMesh(gltf.mesh.geometry, new THREE.MeshStandardMaterial());
    part.bind(gltf.mesh.skeleton);
    gltf.scene.add(part);
    // (and one on a skin of its own, which keeps its own)
    const other = new THREE.Bone();
    const lone = new THREE.SkinnedMesh(gltf.mesh.geometry, new THREE.MeshStandardMaterial());
    lone.add(other);
    lone.bind(new THREE.Skeleton([other]));
    gltf.scene.add(lone);
    const clone = cloneScene(gltf);
    const [a, b, c] = clone.children;
    expect(a.skeleton).toBe(b.skeleton);
    expect(a.skeleton).not.toBe(gltf.mesh.skeleton);
    expect(a.skeleton.bones[0]).toBe(a.children[0]);
    expect(c.skeleton).not.toBe(a.skeleton);
    expect(c.skeleton.bones[0]).toBe(c.children[0]);
  });
});
