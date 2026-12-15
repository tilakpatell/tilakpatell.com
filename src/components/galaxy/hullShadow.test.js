import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { HULL_SHADOW, OPEN, SHEET_DEPTH, createHullShadow, openShare, sheetDepthMaterial } from './hullShadow';

const fakeRenderer = () => ({ shadowMap: { enabled: false, autoUpdate: true } });

function ship() {
  const group = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 10), new THREE.MeshStandardMaterial());
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1, 0.5, 1), new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.4 }));
  glass.position.set(0, 0.8, 3);
  group.add(hull, glass);
  return { group, hull, glass };
}

function key() {
  const light = new THREE.DirectionalLight(0xffffff, 2);
  light.position.set(100, 60, 20);
  return light;
}

describe('the galaxy’s hull shadow', () => {
  it('turns the shadow map on and the key casting, at the level’s size', () => {
    const renderer = fakeRenderer();
    const light = key();
    createHullShadow(renderer, light, 'ultra');
    expect(renderer.shadowMap.enabled).toBe(true);
    expect(light.castShadow).toBe(true);
    expect(light.shadow.mapSize.x).toBe(HULL_SHADOW.ultra);
    expect(Object.values(HULL_SHADOW)).toEqual([512, 1024, 2048, 4096]);
  });

  it('frames the box round the ship wherever it is, a texel along the normal', () => {
    const light = key();
    const s = createHullShadow(fakeRenderer(), light, 'high');
    const { group } = ship();
    group.position.set(500, 0, -300);
    expect(s.follow(group)).toBe(true);
    const cam = light.shadow.camera;
    const across = cam.right - cam.left;
    // (the box holds the ship's furthest part, a twentieth spare, and no more than its whole box)
    expect(across).toBeGreaterThan(10);
    expect(across).toBeLessThan(2 * Math.hypot(2, 0.5, 5) * 1.06 + 1);
    expect(light.shadow.normalBias).toBeCloseTo(across / HULL_SHADOW.high, 6);
  });

  it('lets the hull cast and take, and the glass take without casting', () => {
    const { group, hull, glass } = ship();
    createHullShadow(fakeRenderer(), key()).follow(group);
    expect([hull.castShadow, hull.receiveShadow]).toEqual([true, true]);
    expect([glass.castShadow, glass.receiveShadow]).toEqual([false, true]);
  });

  it('keeps its last frame with no ship, and puts the renderer back as it was', () => {
    const renderer = fakeRenderer();
    const light = key();
    const s = createHullShadow(renderer, light);
    expect(s.follow(null)).toBe(false);
    expect(light.castShadow).toBe(true);
    // (and the map is not drawn again for a box nobody is in, till a ship comes)
    expect(renderer.shadowMap.autoUpdate).toBe(false);
    s.follow(ship().group);
    expect(renderer.shadowMap.autoUpdate).toBe(true);
    s.follow(null);
    s.dispose();
    expect(renderer.shadowMap.enabled).toBe(false);
    expect(renderer.shadowMap.autoUpdate).toBe(true);
    expect(light.castShadow).toBe(false);
  });

  it('tells an open sheet from a closed hull, its seams welded', () => {
    expect(openShare(new THREE.PlaneGeometry(3, 3, 8, 8))).toBeGreaterThan(OPEN);
    expect(openShare(new THREE.BoxGeometry(1, 1, 1, 4, 4, 4))).toBe(0);
    expect(openShare(new THREE.SphereGeometry(1, 32, 16))).toBe(0);
    expect(openShare(new THREE.BoxGeometry(1, 1, 1).toNonIndexed())).toBe(0);
  });

  it('lets a material only open parts wear cast from both sides, and leaves a closed hull’s alone', () => {
    const { group, hull } = ship();
    const fin = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 4, 4), new THREE.MeshStandardMaterial());
    // (a sheet sharing the hull's material: that material stays one-sided)
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), hull.material);
    group.add(fin, plate);
    createHullShadow(fakeRenderer(), key()).follow(group);
    expect(fin.material.shadowSide).toBe(THREE.DoubleSide);
    expect(hull.material.shadowSide).toBeNull();
    // (the sheet's own depth pushed back by its slope, so its lit face doesn't acne; the hull's left to three)
    expect(fin.customDepthMaterial).toBe(sheetDepthMaterial());
    expect(fin.customDepthMaterial).toMatchObject({ polygonOffset: true, polygonOffsetFactor: SHEET_DEPTH.factor, polygonOffsetUnits: SHEET_DEPTH.units, depthPacking: THREE.RGBADepthPacking });
    expect(hull.customDepthMaterial).toBeUndefined();
    expect(plate.customDepthMaterial).toBeUndefined();
  });
});
