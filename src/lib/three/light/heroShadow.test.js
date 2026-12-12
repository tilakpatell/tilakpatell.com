import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createHeroShadow, shadowBounds } from './heroShadow';

// three's own shadow camera, as DirectionalLightShadow.updateMatrices places it
function shadowCamera(light, b) {
  const cam = new THREE.OrthographicCamera(b.left, b.right, b.top, b.bottom, b.near, b.far);
  cam.position.setFromMatrixPosition(light.matrixWorld);
  cam.lookAt(new THREE.Vector3().setFromMatrixPosition(light.target.matrixWorld));
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}
const ndc = (cam, p) => p.clone().project(cam);

describe('shadowBounds', () => {
  it('frames a sphere far from where the light is, in three’s own shadow camera', () => {
    const light = new THREE.DirectionalLight();
    light.position.set(-0.6, 0.62, 0.48).normalize().multiplyScalar(50);
    light.updateMatrixWorld(true);
    light.target.updateMatrixWorld(true);
    const centre = new THREE.Vector3(812.4, -37.2, -1290.7);
    const r = 0.15;
    const cam = shadowCamera(light, shadowBounds(light.position, light.target.position, centre, r));
    const c = ndc(cam, centre);
    expect(Math.abs(c.x)).toBeLessThan(1e-3);
    expect(Math.abs(c.y)).toBeLessThan(1e-3);
    expect(Math.abs(c.z)).toBeLessThan(1e-3);
    // the sphere's edge, across the light and along it, at the box's edges
    const dir = light.position.clone().normalize();
    const side = new THREE.Vector3(0, 1, 0).cross(dir).normalize();
    expect(Math.abs(ndc(cam, centre.clone().addScaledVector(side, r)).x)).toBeCloseTo(1, 2);
    expect(Math.abs(ndc(cam, centre.clone().addScaledVector(dir, r)).z)).toBeCloseTo(1, 2);
  });
});

describe('createHeroShadow', () => {
  it('turns the light’s shadow on at its size and fits it, the light where it was', () => {
    const light = new THREE.DirectionalLight();
    light.position.set(0, 50, 0.1);
    light.updateMatrixWorld(true);
    const s = createHeroShadow(light, { size: 1024, radius: 3 });
    expect(light.castShadow).toBe(true);
    expect(light.shadow.mapSize.x).toBe(1024);
    s.fit(new THREE.Vector3(10, 0, 5), 0.2);
    expect(light.position.toArray()).toEqual([0, 50, 0.1]);
    expect(light.shadow.camera.right - light.shadow.camera.left).toBeCloseTo(0.42, 6);
    expect(light.shadow.normalBias).toBeCloseTo(0.4 / 1024, 9);
  });
  it('fits where the light is now, though it moved since it was last drawn', () => {
    const light = new THREE.DirectionalLight();
    light.position.set(0, 50, 0.1);
    light.updateMatrixWorld(true);
    const s = createHeroShadow(light);
    // (the map turned this frame: the key's way moved, its matrix not yet worked out)
    light.position.set(-0.6, 0.62, 0.48).normalize().multiplyScalar(50);
    const centre = new THREE.Vector3(12, -3, 7);
    s.fit(centre, 0.5);
    const c = light.shadow.camera;
    const cam = shadowCamera(light, { left: c.left, right: c.right, top: c.top, bottom: c.bottom, near: c.near, far: c.far });
    const at = ndc(cam, centre);
    expect(Math.hypot(at.x, at.y, at.z)).toBeLessThan(1e-3);
  });
  it('changes its map’s size without touching anything that compiles', () => {
    const light = new THREE.DirectionalLight();
    const s = createHeroShadow(light, { size: 2048 });
    const map = { dispose: () => (map.gone = true) };
    light.shadow.map = map;
    s.setSize(1024);
    expect(map.gone).toBe(true);
    expect(light.shadow.map).toBe(null);
    expect(light.shadow.mapSize.x).toBe(1024);
    expect(light.castShadow).toBe(true);
  });
});
