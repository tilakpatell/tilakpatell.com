import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { OPEN, bakeEnv, groundLight, lambert, openScene, roomScene, shedEnv, sideLight, wearEnv } from './wornEnv';

// a PMREMGenerator stand-in: what it was asked to filter, and whether it and its targets were let go
const fakePMREM = ({ fail = false } = {}) => {
  const made = [];
  class PMREM {
    constructor(renderer) {
      this.renderer = renderer;
      this.disposed = false;
      this.asked = null;
      made.push(this);
    }
    fromScene(scene, sigma, near, far) {
      if (fail) throw new Error('no backend');
      this.asked = { scene, sigma, near, far };
      this.rt = { texture: new THREE.Texture(), dispose: vi.fn() };
      return this.rt;
    }
    dispose() {
      this.disposed = true;
    }
  }
  return { PMREM, made };
};

describe('bakeEnv', () => {
  it('filters the scene once, frees its generator, and lets the texture free the target it was made in', () => {
    const { PMREM, made } = fakePMREM();
    const scene = new THREE.Scene();
    const tex = bakeEnv({}, scene, { PMREMGenerator: PMREM });
    expect(made).toHaveLength(1);
    expect(made[0].asked).toEqual({ scene, sigma: 0.02, near: 0.1, far: 100 });
    expect(made[0].disposed).toBe(true);
    expect(tex).toBe(made[0].rt.texture);
    tex.dispose();
    expect(made[0].rt.dispose).toHaveBeenCalledTimes(1);
  });
  it('is nothing without a renderer, a scene or a generator, and nothing (its generator freed) when the filter fails', () => {
    const { PMREM, made } = fakePMREM({ fail: true });
    expect(bakeEnv(null, new THREE.Scene(), { PMREMGenerator: PMREM })).toBeNull();
    expect(bakeEnv({}, null, { PMREMGenerator: PMREM })).toBeNull();
    expect(bakeEnv({}, new THREE.Scene(), {})).toBeNull();
    expect(bakeEnv({}, new THREE.Scene(), { PMREMGenerator: PMREM })).toBeNull();
    expect(made).toHaveLength(1);
    expect(made[0].disposed).toBe(true);
  });
});

describe('the scenes it bakes', () => {
  it('a room: its box, eighteen warm spots up high, six cold windows down each side', () => {
    const room = roomScene();
    const meshes = room.scene.children.filter((o) => o.isMesh);
    expect(meshes).toHaveLength(1 + 18 + 12);
    const spots = meshes.filter((m) => m.geometry.type === 'SphereGeometry');
    expect(spots.every((m) => m.position.y >= 4)).toBe(true);
    const frees = vi.spyOn(meshes[0].geometry, 'dispose');
    room.dispose();
    expect(frees).toHaveBeenCalled();
  });
  it('out of doors: the caller’s sky within the cube’s reach and never freed here, a ground, a ring of fronts, its windows one draw facing the eye', () => {
    const skyGeo = new THREE.SphereGeometry(1700, 8, 6);
    const skyMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide });
    const open = openScene({ sky: new THREE.Mesh(skyGeo, skyMat), radius: 80 });
    const held = open.scene.children.find((o) => o.geometry === skyGeo);
    expect(held.scale.x).toBeCloseTo(80 / 1700);
    expect(held.renderOrder).toBeLessThan(0);
    const panes = open.scene.children.find((o) => o.isInstancedMesh);
    expect(panes.count).toBe(OPEN.windows * OPEN.rows);
    const m = new THREE.Matrix4();
    const at = new THREE.Vector3();
    const facing = new THREE.Vector3();
    for (let i = 0; i < panes.count; i++) {
      panes.getMatrixAt(i, m);
      at.setFromMatrixPosition(m);
      // (a plane faces +z in its own frame: turned, it faces the middle)
      facing.set(0, 0, 1).transformDirection(m);
      expect(Math.hypot(at.x, at.z)).toBeCloseTo(OPEN.fronts - 0.05, 3);
      expect(facing.dot(at.clone().setY(0).normalize())).toBeCloseTo(-1, 3);
    }
    open.set({ ground: [0.1, 0.2, 0.3], fronts: [0.4, 0.5, 0.6], windows: [2, 1, 0.5] });
    const colours = open.scene.children.filter((o) => o.isMesh && o !== held).map((o) => o.material.color.toArray());
    expect(colours).toEqual(expect.arrayContaining([[0.1, 0.2, 0.3], [0.4, 0.5, 0.6], [2, 1, 0.5]]));
    const skyFree = vi.spyOn(skyGeo, 'dispose');
    const skyMatFree = vi.spyOn(skyMat, 'dispose');
    const paneFree = vi.spyOn(panes.geometry, 'dispose');
    open.dispose();
    expect(skyFree).not.toHaveBeenCalled();
    expect(skyMatFree).not.toHaveBeenCalled();
    expect(paneFree).toHaveBeenCalled();
  });
});

describe('wearing it', () => {
  it('is worn by the materials that can, a program made again only for one that wore none before', () => {
    const a = new THREE.MeshStandardMaterial();
    const own = new THREE.Texture();
    const b = new THREE.MeshStandardMaterial({ envMap: own, envMapIntensity: 0.4 });
    const plain = new THREE.MeshBasicMaterial();
    delete plain.envMap;
    const tex = new THREE.Texture();
    const worn = new Map();
    const va = a.version;
    const vb = b.version;
    expect(wearEnv([a, b, plain, null], tex, 0.8, worn)).toBe(2);
    expect([a.envMap, b.envMap]).toEqual([tex, tex]);
    expect([a.envMapIntensity, b.envMapIntensity]).toEqual([0.8, 0.8]);
    expect(a.version).toBe(va + 1);
    expect(b.version).toBe(vb);
    // (a second one, of the same size, read through the same programs; what each wore first is kept)
    const next = new THREE.Texture();
    wearEnv([a, b], next, 1, worn);
    expect(a.version).toBe(va + 1);
    expect(worn.get(b)).toEqual({ envMap: own, envMapIntensity: 0.4 });
    shedEnv(worn);
    expect([a.envMap, b.envMap, b.envMapIntensity]).toEqual([null, own, 0.4]);
    expect(a.version).toBe(va + 2);
    expect(worn.size).toBe(0);
  });
  it('is nothing without a texture', () => {
    const a = new THREE.MeshStandardMaterial();
    expect(wearEnv([a], null)).toBe(0);
    expect(a.envMap).toBeNull();
  });
});

describe('the light on a face', () => {
  const key = { colour: [1, 0.9, 0.8], intensity: 2, dir: [0, 1, 0] };
  const hemi = { sky: [0.1, 0.2, 0.4], ground: [0.3, 0.2, 0.1], intensity: 1.5 };
  it('a face turned up takes the key by its height and the hemisphere’s sky', () => {
    expect(groundLight({ key, hemi })).toEqual([2 + 0.15, 1.8 + 0.3, 1.6 + 0.6].map((v) => expect.closeTo(v, 9)));
    // (a key from below lights it not at all)
    expect(groundLight({ key: { ...key, dir: [0, -1, 0] }, hemi })).toEqual([0.15, 0.3, 0.6].map((v) => expect.closeTo(v, 9)));
  });
  it('a ring of walls takes a level key at 1/π of its strength and the hemisphere’s even mix', () => {
    const level = { ...key, dir: [1, 0, 0] };
    expect(sideLight({ key: level, hemi })).toEqual([0, 1, 2].map((i) => expect.closeTo((2 * level.colour[i]) / Math.PI + ((hemi.sky[i] + hemi.ground[i]) * 1.5) / 2, 9)));
    // (straight overhead, the walls see none of the key)
    expect(sideLight({ key, hemi })).toEqual([0, 1, 2].map((i) => expect.closeTo(((hemi.sky[i] + hemi.ground[i]) * 1.5) / 2, 9)));
  });
  it('gives back its albedo over π of it, never below black', () => {
    expect(lambert(0.5, [Math.PI, 0, 2 * Math.PI])).toEqual([0.5, 0, 1].map((v) => expect.closeTo(v, 9)));
    expect(lambert([1, 0.5, 0], [Math.PI, Math.PI, Math.PI])).toEqual([1, 0.5, 0].map((v) => expect.closeTo(v, 9)));
    for (const k of [0, 0.3, 1]) for (const e of [0, 1, 5]) expect(lambert(k, [e, e, e]).every((v) => v >= 0)).toBe(true);
  });
});
