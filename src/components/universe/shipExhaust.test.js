import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { BURN, burnReach, createEngines } from './engines';
import { BUILT } from './shipModels';
import { createShipExhaust } from './shipExhaust';

function fixture() {
  const scene = new THREE.Scene();
  const map = new THREE.Group();
  const group = new THREE.Group();
  const pivot = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  scene.add(map, camera);
  map.add(group);
  group.add(pivot);
  camera.position.x = 4;
  let t = 0;
  const engines = createEngines({ parent: map, clock: () => t }); // (the flames follow on the frames' own time)
  const exhaust = createShipExhaust({ parent: map, engines });
  const at = [0.08, 0.015, 0.13];
  const model = { group, pivot, nozzles: [{ at, r: 0.012, colour: '#ff8040' }] };
  exhaust.mount('xwing', model);
  function frame() {
    t += 1 / 30;
    scene.updateMatrixWorld();
    exhaust.update(1 / 30, t, camera);
    engines.update(t, camera);
  }
  return { map, group, pivot, camera, exhaust, engines, model, at, frame };
}

// (in the batch's parent's space: the batch itself is drawn from the camera, engines.js)
const instance = (mesh, index) => {
  const matrix = new THREE.Matrix4();
  mesh.getMatrixAt(index, matrix);
  return matrix.premultiply(mesh.matrix);
};

function ribbonCentre(mesh, last = false) {
  const vertices = mesh.geometry.attributes.position;
  const first = last ? vertices.count - 2 : 0;
  return new THREE.Vector3().fromBufferAttribute(vertices, first)
    .lerp(new THREE.Vector3().fromBufferAttribute(vertices, first + 1), 0.5)
    .add(mesh.position);
}

describe('the player ship’s exhaust on the flight maps', () => {
  it('keeps the attached jet and wake at the same banked nozzle after the map turns', () => {
    const { map, group, pivot, camera, exhaust, engines, at, frame } = fixture();
    map.position.set(4, -8, 2);
    map.rotation.y = -0.8;
    group.position.set(-3, 1, 4);
    group.rotation.set(0.2, 0.6, -0.1);
    pivot.rotation.set(-0.15, 0.3, 1.1);
    pivot.scale.setScalar(0.72);
    const side = new THREE.Vector3(3, 0, 0);
    camera.position.copy(pivot.localToWorld(side.clone()));
    exhaust.set(1, 0.7);
    frame();
    map.rotation.y += 0.3;
    camera.position.copy(pivot.localToWorld(side));
    frame();

    const mouth = map.worldToLocal(pivot.localToWorld(new THREE.Vector3(...at)));
    const aft = map.worldToLocal(pivot.localToWorld(new THREE.Vector3(...at).add(new THREE.Vector3(0, 0, 1)))).sub(mouth).normalize();
    const plume = exhaust.meshes[0].children[0];
    const jet = instance(engines.flames, 0);
    expect(plume.visible).toBe(true);
    expect(new THREE.Vector3().setFromMatrixPosition(jet).distanceTo(mouth)).toBeLessThan(1e-5);
    expect(new THREE.Vector3().setFromMatrixColumn(jet, 2).normalize().dot(aft)).toBeCloseTo(1);
    expect(ribbonCentre(plume).distanceTo(mouth)).toBeLessThan(1e-5);
    expect(ribbonCentre(plume, true).sub(mouth).normalize().dot(aft)).toBeCloseTo(1);
  });

  it('only fires fitted boosters under boost and clears the whole exhaust for the cockpit or a powered-down ship', () => {
    const { group, exhaust, engines, frame } = fixture();
    const tip = [-0.03, 0, 0.15];
    exhaust.fit({ nozzles: [tip], boosterColor: '#00ff00' });
    exhaust.set(1, 0);
    frame();
    frame();
    expect(engines.flames.count).toBe(1);
    const [main, booster] = exhaust.meshes.map((holder) => holder.children[0]);
    expect(main.visible).toBe(true);
    expect(booster.visible).toBe(false);
    exhaust.set(1, 1);
    // (they light as the flames grow into the boost, not on the frame it's pressed: engines.js's follow)
    for (let i = 0; i < 40; i++) frame();
    expect(engines.flames.count).toBe(2);
    expect(booster.visible).toBe(true);

    group.visible = false;
    frame();
    expect(engines.count).toBe(0);
    expect(main.visible || booster.visible).toBe(false);
    group.visible = true;
    frame();
    frame();
    expect(engines.count).toBe(2);
    expect(main.visible && booster.visible).toBe(true);
    exhaust.set(1, 1, 0);
    frame();
    expect(engines.count).toBe(0);
    expect(main.visible || booster.visible).toBe(false);
    exhaust.set(1, 0);
    frame();
    expect(main.visible).toBe(false); // History restarts at this frame’s mouth.
    frame();
    expect(main.visible).toBe(true);
    // (the boost let go: the boosters die back with it, and are out soon after)
    for (let i = 0; i < 180; i++) frame();
    expect(engines.flames.count).toBe(1);
  });

  it('replaces the stand-in with the mounted cans, then releases the main and fitted wakes when switching ships', () => {
    const { pivot, group, exhaust, engines, model, frame } = fixture();
    exhaust.mount('cruiser', model);
    const stand = exhaust.meshes[0];
    // The hull is centred and turned to face -z when it's mounted. Its
    // two glow sprites sit on the axes of the cans, at their back rims.
    const hull = new THREE.Group();
    pivot.add(hull);
    hull.rotation.y = Math.PI;
    hull.scale.setScalar(BUILT / 3.54);
    const cans = [-1, 1].map((side) => {
      const can = new THREE.Group();
      can.position.set(-side * 1.486, 0.854 - 0.85, -0.692);
      hull.add(can);
      return can;
    });
    exhaust.mounted(cans);
    exhaust.fit({ nozzles: [[-0.05, 0, 0.13]], boosterColor: '#ffff00' });
    exhaust.set(1, 1);
    frame();
    expect(stand.parent).toBeNull();
    expect(engines.flames.count).toBe(3);
    // each flame from just inside its can's back rim, on the can's axis (the rim's middle, measured on the model)
    for (const [i, side] of [[0, -1], [1, 1]]) {
      const mouth = pivot.localToWorld(new THREE.Vector3(side * 0.15112, 0.00041, 0.07037 - 0.002));
      const flame = instance(engines.flames, i);
      expect(new THREE.Vector3().setFromMatrixPosition(flame).distanceTo(mouth)).toBeLessThan(1e-5);
      expect(new THREE.Vector3().setFromMatrixScale(flame).x).toBeCloseTo(0.4 * BUILT / 8.532 * (1 + BURN.wide), 6);
    }

    const old = exhaust.meshes;
    const disposed = old.map((holder) => {
      const listener = vi.fn();
      holder.children[0].geometry.addEventListener('dispose', listener);
      return listener;
    });
    exhaust.mount('rv', { group, pivot });
    frame();
    expect(old.every((holder) => !holder.parent)).toBe(true);
    for (const listener of disposed) expect(listener).toHaveBeenCalledOnce();
    expect(engines.count).toBe(2); // Only the RV's own two engines.
    const current = exhaust.meshes;
    exhaust.dispose();
    frame();
    expect(engines.count).toBe(0);
    expect(current.every((holder) => !holder.parent)).toBe(true);
    expect(exhaust.meshes).toEqual([]);
  });

  it('sheds by whose ship it is: an X-wing’s flare and no sparks, the cruiser’s strapped-on rockets portal fluid like its own', () => {
    const { exhaust, model, frame, camera } = fixture();
    camera.position.set(0.08, 0.05, 2); // (astern, looking into its engine)
    camera.lookAt(0.08, 0.015, 0.13);
    exhaust.set(1, 0);
    for (let i = 0; i < 30; i++) frame();
    const seen = exhaust.sparks.census();
    expect(seen.flare).toBe(1);
    expect(exhaust.sparks.count).toBe(0); // (a Star Wars drive sheds nothing)
    exhaust.mount('cruiser', model);
    exhaust.fit({ nozzles: [[-0.05, 0, 0.13]], nozzleStyles: ['rocket'], boosterColor: '#ffb15c' });
    expect(exhaust.sparks.count).toBe(0); // (a ship mounted afresh starts clean)
    exhaust.set(1, 1);
    for (let i = 0; i < 30; i++) frame();
    const cruiser = exhaust.sparks.census();
    expect(cruiser.spark).toBeGreaterThan(0);
    expect(cruiser.mote + cruiser.flare).toBe(0); // (no embers from its rocket: portal fluid)
  });

  it('clears its sparks across a jump and as its engines go out, so none streak across the gap', () => {
    const { group, exhaust, model, frame } = fixture();
    exhaust.mount('rv', model);
    exhaust.set(1, 1);
    for (let i = 0; i < 20; i++) frame();
    expect(exhaust.sparks.count).toBeGreaterThan(0);
    group.position.x += 5000;
    frame();
    // (only what this frame shed, at the far end)
    const after = exhaust.sparks.mesh.geometry;
    for (let i = 0; i < after.instanceCount; i++) expect(Math.abs(after.attributes.iPos.getX(i) + exhaust.sparks.mesh.position.x - 5000)).toBeLessThan(2);
    exhaust.set(1, 1, 0);
    frame();
    expect(exhaust.sparks.count).toBe(0);
  });

  it('says where its flame lies, for the heat haze: from its nozzles, aft, reaching further boosting', () => {
    const { exhaust, frame, at } = fixture();
    exhaust.set(1, 0);
    for (let i = 0; i < 30; i++) frame();
    const cruise = { ...exhaust.plume, from: exhaust.plume.from.clone(), to: exhaust.plume.to.clone() };
    expect(cruise.k).toBe(0);
    expect(cruise.from.distanceTo(new THREE.Vector3(...at))).toBeLessThan(1e-9);
    expect(cruise.radius).toBeCloseTo(0.012, 9);
    exhaust.set(1, 1);
    for (let i = 0; i < 60; i++) frame();
    const p = exhaust.plume;
    expect(p.k).toBeGreaterThan(0.95);
    // (aft is +z in the pivot: a model's nose is −z there)
    expect(p.to.z).toBeGreaterThan(p.from.z);
    // (as far past the cruise's as the burn reaches: engines.js's burnReach)
    expect(p.to.distanceTo(p.from) / cruise.to.distanceTo(cruise.from)).toBeCloseTo(burnReach(p.k), 2);
    // (powered down: none)
    exhaust.set(1, 1, 0);
    frame();
    expect(exhaust.plume.k).toBe(0);
  });

  it('says how bright its engines burn, for their light: with the throttle, more boosting, none powered down', () => {
    const { exhaust, frame } = fixture();
    exhaust.set(1, 0);
    for (let i = 0; i < 30; i++) frame();
    const cruise = exhaust.plume.heat;
    expect(cruise).toBeGreaterThan(0.5);
    exhaust.set(1, 1);
    for (let i = 0; i < 60; i++) frame();
    expect(exhaust.plume.heat).toBeGreaterThan(cruise);
    expect(exhaust.plume.heat).toBeLessThanOrEqual(1);
    exhaust.set(1, 1, 0);
    frame();
    expect(exhaust.plume.heat).toBe(0);
  });
});
