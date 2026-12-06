import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { costOf, heldBy, letGo } from './held';

const picture = (size = 4) => new THREE.DataTexture(new Uint8Array(size * size * 4), size, size);
const part = (map, geometry = new THREE.BoxGeometry()) => new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map }));
const skinned = () => {
  const mesh = new THREE.SkinnedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  const bone = new THREE.Bone();
  mesh.add(bone);
  mesh.bind(new THREE.Skeleton([bone]));
  return mesh;
};

describe('what a part of the scene holds on the chip', () => {
  it('finds the pictures, the buffers and the skeletons under a root', () => {
    const map = picture();
    const root = new THREE.Group();
    const a = part(map);
    const b = skinned();
    root.add(a, b);
    const held = heldBy(root);
    expect([...held.pictures]).toEqual([map]);
    expect(held.geometries.has(a.geometry) && held.geometries.has(b.geometry)).toBe(true);
    expect([...held.skeletons]).toEqual([b.skeleton]);
  });

  it('finds a picture a shader holds as a uniform', () => {
    const map = picture();
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.ShaderMaterial({ uniforms: { uMap: { value: map } } }));
    expect(heldBy(mesh).pictures.has(map)).toBe(true);
  });

  it('reads nothing of nothing, and adds to what it is given', () => {
    const into = heldBy(null);
    expect(into.pictures.size + into.geometries.size + into.skeletons.size).toBe(0);
    heldBy(part(picture()), into);
    heldBy(part(picture()), into);
    expect(into.pictures.size).toBe(2);
  });
});

describe('letting an area go', () => {
  it('frees what the area held and leaves what is still in the scene', () => {
    const shared = picture();
    const own = picture();
    const sharedGeo = new THREE.BoxGeometry();
    const left = new THREE.Group();
    left.add(part(shared, sharedGeo), part(own), skinned());
    const scene = new THREE.Scene();
    scene.add(part(shared, sharedGeo));
    const freed = { shared: vi.fn(), own: vi.fn(), sharedGeo: vi.fn(), bones: vi.fn() };
    shared.addEventListener('dispose', freed.shared);
    own.addEventListener('dispose', freed.own);
    sharedGeo.addEventListener('dispose', freed.sharedGeo);
    const gone = heldBy(left);
    const [skeleton] = gone.skeletons;
    skeleton.dispose = freed.bones;
    // (its own picture, its two own buffers and its skeleton)
    expect(letGo(gone, heldBy(scene))).toBe(4);
    expect(freed.own).toHaveBeenCalledTimes(1);
    expect(freed.bones).toHaveBeenCalledTimes(1);
    expect(freed.shared).not.toHaveBeenCalled();
    expect(freed.sharedGeo).not.toHaveBeenCalled();
  });

  it('keeps the picture itself, so it can be sent again', () => {
    const map = picture();
    const mesh = part(map);
    letGo(heldBy(mesh), heldBy(null));
    expect(mesh.material.map).toBe(map);
    expect(map.image.data).toBeInstanceOf(Uint8Array);
  });

  it('leaves a render target’s picture to its buffer', () => {
    const target = new THREE.WebGLRenderTarget(4, 4);
    const freed = vi.fn();
    target.texture.addEventListener('dispose', freed);
    letGo(heldBy(part(target.texture)), heldBy(null));
    expect(freed).not.toHaveBeenCalled();
  });
});

describe('the scene’s count', () => {
  it('counts each picture once, with its mips, and names the big ones', () => {
    const scene = new THREE.Scene();
    const big = picture(2048);
    big.generateMipmaps = true;
    const small = picture(512);
    small.generateMipmaps = false;
    scene.add(part(big), part(big), part(small), new THREE.PointLight());
    const renderer = { info: { programs: [1, 2], memory: { textures: 7, geometries: 3 } } };
    const cost = costOf(renderer, scene, { calls: 9, triangles: 99 });
    expect(cost).toMatchObject({ calls: 9, triangles: 99, meshes: 3, materials: 3, lights: 1, pictures: 2, over: 1, programs: 2, textures: 7, geometries: 3 });
    // (2048² × 4 bytes and a third more for its mips; 512² × 4 with none)
    expect(cost.mb).toBeCloseTo((2048 * 2048 * 4 * 4) / 3 / 1048576 + (512 * 512 * 4) / 1048576, 1);
  });
});
