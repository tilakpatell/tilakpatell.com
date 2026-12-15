import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { imperialHull } from '../../lib/three/imperial';
import { FLEET_KEY, hunterModels, imperialCuts, imperialModel } from './imperialFleet';
import { portGlow } from '../../lib/three/destroyer';
import { HUNTER_GLB, LOD_FAR, LOD_NEAR, MODELS, createModels, farCut } from './models';
import { surfaceShip } from './surface/ships';

const fake = () => {
  const scene = new THREE.Group();
  scene.name = 'Imperial_test';
  const wing = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 1, 4), new THREE.MeshStandardMaterial({ roughness: 0.9 }), 2);
  wing.setMatrixAt(0, new THREE.Matrix4().makeTranslation(4, 0, 3));
  wing.setMatrixAt(1, new THREE.Matrix4().makeTranslation(8, 0, 3));
  scene.add(wing);
  return { scene };
};
const wait = () => new Promise((resolve) => setTimeout(resolve, 0));
const hulls = { want() {}, dispose() {} };

describe('Imperial ships in flight and over a landing', () => {
  beforeEach(() => {
    const ctx = new Proxy(function draw() {}, { get: (_, k) => (k === 'canvas' ? null : ctx), set: () => true, apply: () => ctx });
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('gives traffic, hunters and set pieces the same original hulls, each level its cut', () => {
    const hunters = hunterModels(HUNTER_GLB);
    for (const kind of ['destroyer', 'tie', 'interceptor', 'tieadvanced', 'tiebomber']) {
      const master = imperialHull(kind, 'near', 'ultra');
      expect(master.url).toMatch(/^\/models\/imperial\//);
      // (never the built one while its file is coming: universe/glbFleet.js)
      expect(hunters[kind]).toEqual({ ...imperialHull(kind), built: false });
      expect(MODELS[kind]).toEqual(master);
      expect(imperialCuts(kind, LOD_NEAR, 'ultra')).toEqual([{ ...master, distance: 0 }, { ...imperialHull(kind, 'far'), distance: LOD_NEAR }]);
      // (Low draws the far mesh close too, so it is the one cut; Mid keeps the Star Destroyer’s own mesh and the fighters’ far one)
      // (these fighters each have a lower level of their own mesh, which the shared loader serves in the master's place: two cuts at every level)
      if (kind !== 'destroyer') {
        for (const level of ['low', 'mid']) expect(imperialCuts(kind, LOD_NEAR, level)).toEqual([{ ...master, distance: 0 }, { ...imperialHull(kind, 'far'), distance: LOD_NEAR }]);
        continue;
      }
      expect(imperialCuts(kind, LOD_NEAR, 'low')).toEqual([{ ...imperialHull(kind, 'far'), distance: 0 }]);
      expect(imperialCuts(kind, LOD_NEAR, 'mid')).toHaveLength(kind === 'destroyer' ? 2 : 1);
      expect(farCut(kind)).toEqual(imperialHull(kind, 'far'));
    }
    expect(hunters.xwing).toBe(HUNTER_GLB.xwing);
    expect(imperialCuts('xwing', LOD_NEAR)).toEqual([]);
  });

  it('keeps instances, fits both cuts to length, shares draws and never paints a cached material', async () => {
    const gltf = fake();
    const load = vi.fn(async () => gltf);
    const models = createModels({ load, hulls });
    const a = models.slot('tie', 2);
    const b = models.slot('tie', 2, { tint: '#995544' });
    await wait();
    expect(load).toHaveBeenCalledTimes(2);
    expect(a.model.levels.map((l) => l.distance)).toEqual([0, 2 * LOD_NEAR, 2 * LOD_FAR]);
    for (const slot of [a, b]) {
      slot.holder.updateMatrixWorld(true);
      for (const { object } of slot.model.levels.slice(0, 2)) {
        const mesh = object.getObjectByProperty('isInstancedMesh', true);
        expect(mesh.count).toBe(2);
        expect(mesh.geometry).toBe(gltf.scene.children[0].geometry);
        expect(mesh.material).not.toBe(gltf.scene.children[0].material);
        expect(mesh.material.roughness).toBeCloseTo(0.9);
        const box = new THREE.Box3().setFromObject(mesh, true);
        expect(box.getSize(new THREE.Vector3()).z).toBeCloseTo(2, 5);
        expect(box.getCenter(new THREE.Vector3()).length()).toBeCloseTo(0, 5);
      }
    }
    const near = a.model.levels[0].object.getObjectByName('Ion exhaust');
    expect(near.userData.imperialExhaust).toBe(true);
    expect(a.model.levels[1].object.getObjectByName('Ion exhaust')).toBeUndefined();
    const release = vi.spyOn(near.material.map, 'dispose');
    expect(gltf.scene.children).toHaveLength(1);
    expect(gltf.scene.children[0].material.color.getHex()).toBe(0xffffff);
    models.dispose();
    expect(release).toHaveBeenCalledOnce();
  });

  it('gives the fleet’s Star Destroyer the flown one’s ports and paint, its far mesh neither, a fighter neither', async () => {
    const destroyer = () => {
      const scene = new THREE.Group();
      scene.name = 'Imperial Star Destroyer';
      for (const [name, strength] of [['Painted alloy', 1], ['Warm lights', 2.5], ['Cool lights', 2.5]]) scene.add(new THREE.Mesh(new THREE.BoxGeometry(2, 1, 4), new THREE.MeshStandardMaterial({ name, emissiveIntensity: strength })));
      return { scene };
    };
    const file = destroyer();
    const mat = (model, name) => model.holder.getObjectByProperty('isMesh', true).parent.children.find((o) => o.material?.name === name).material;
    const close = await imperialModel('destroyer', { url: 'x', nose: Math.PI, distance: 0 }, async () => file);
    expect(mat(close, 'Warm lights').emissiveIntensity).toBeCloseTo(portGlow(FLEET_KEY), 12);
    expect(mat(close, 'Cool lights').emissiveIntensity).toBeCloseTo(portGlow(FLEET_KEY), 12);
    expect(mat(close, 'Painted alloy').customProgramCacheKey()).toContain('|hullSurface');
    // no fill on the Destroyer's paint; a fighter's keeps its own
    expect(mat(close, 'Painted alloy').emissiveMap).toBeNull();
    expect(mat(close, 'Painted alloy').emissive.getHex()).toBe(0);
    // (the cached file is left as it came)
    expect(file.scene.children[1].material.emissiveIntensity).toBe(2.5);
    const far = await imperialModel('destroyer', { url: 'x', nose: Math.PI, distance: 90 }, async () => destroyer());
    expect(mat(far, 'Warm lights').emissiveIntensity).toBe(2.5);
    expect(mat(far, 'Painted alloy').userData.hullSurface).toBeUndefined();
    const tie = await imperialModel('tie', { url: 'x', nose: 0, distance: 0 }, async () => destroyer());
    expect(mat(tie, 'Warm lights').emissiveIntensity).toBe(2.5);
    const painted = () => {
      const f = destroyer();
      f.scene.children[0].material.map = new THREE.Texture();
      return f;
    };
    const lit = await imperialModel('tie', { url: 'x', nose: 0, distance: 0 }, async () => painted());
    expect(mat(lit, 'Painted alloy').emissiveMap).toBe(mat(lit, 'Painted alloy').map);
    const bare = await imperialModel('destroyer', { url: 'x', nose: Math.PI, distance: 0 }, async () => painted());
    expect(mat(bare, 'Painted alloy').emissiveMap).toBeNull();
  });

  it('retains the small cut when the master fails', async () => {
    const load = async (url) => url === imperialHull('tie', 'far').url ? fake() : null;
    const models = createModels({ load, hulls });
    const slot = models.slot('tie', 1);
    await wait();
    expect(slot.real).toBe(true);
    expect(slot.model.levels[0].distance).toBe(0);
    models.dispose();
  });

  it('leaves parked engines cold and never swaps a model into a departed flight', async () => {
    const settle = vi.fn();
    const parked = surfaceShip('tie', { settle, load: async () => fake() });
    const gone = surfaceShip('tie', { load: async () => fake() });
    gone.dispose();
    await wait();
    expect(settle).toHaveBeenCalledWith(parked);
    expect(parked.group.getObjectByName('Ion exhaust')).toBeUndefined();
    expect(gone.group.getObjectByProperty('isInstancedMesh', true)).toBeUndefined();
    parked.dispose();
  });

  it('keeps a skyship’s course and draws it through the clear air, leaving the cached file as it was', async () => {
    const gltf = fake();
    const ship = surfaceShip('destroyer', { sky: true, load: async () => gltf });
    ship.group.position.set(30, 50, 80);
    ship.group.scale.setScalar(1600);
    await wait();
    // (through the clear air's haze, lib/three/skyHaze.js, not the ground's fog, which blanked it)
    const drawn = ship.group.getObjectByProperty('isInstancedMesh', true).material;
    expect(drawn.userData.air?.k).toBeGreaterThan(0);
    expect(drawn.fog).toBe(true);
    expect(gltf.scene.children[0].material.userData.air).toBeUndefined();
    expect(ship.group.position.toArray()).toEqual([30, 50, 80]);
    expect(ship.group.scale.z).toBe(1600);
    ship.dispose();
  });
});
