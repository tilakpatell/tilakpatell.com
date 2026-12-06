import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createEngines } from './engines';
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
  const engines = createEngines({ parent: map });
  const exhaust = createShipExhaust({ parent: map, engines });
  const at = [0.08, 0.015, 0.13];
  const model = { group, pivot, nozzles: [{ at, r: 0.012, colour: '#ff8040' }] };
  exhaust.mount('xwing', model);
  let t = 0;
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
    const can = new THREE.Group();
    const canParent = new THREE.Group();
    pivot.add(canParent);
    canParent.rotation.y = 0.4;
    can.position.set(0.08, 0.02, 0.15);
    canParent.add(can);
    // (from just inside the can's back rim, which is a can's radius ahead of its glow: a flame from the glow shows a gap)
    const mouth = pivot.worldToLocal(can.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(0, 0, -0.029));
    exhaust.mounted([can]);
    exhaust.fit({ nozzles: [[-0.05, 0, 0.13]], boosterColor: '#ffff00' });
    exhaust.set(1, 1);
    frame();
    expect(stand.parent).toBeNull();
    expect(engines.flames.count).toBe(2);
    expect(new THREE.Vector3().setFromMatrixPosition(instance(engines.flames, 0)).distanceTo(mouth)).toBeLessThan(1e-5);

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
});
