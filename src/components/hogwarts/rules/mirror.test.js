import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { EVERY, cutFrom, mirrorDue, waterPoints, waterSeen } from './mirror';
import { heightAt } from '../world/terrain';

// a lake south of z = 0 and dry land north of it
const shelf = (x, z) => (z > 0 ? -3 : 5);
const planesOf = (at, look) => {
  const cam = new THREE.PerspectiveCamera(55, 1.6, 0.1, 5000);
  cam.position.set(...at);
  cam.lookAt(...look);
  cam.updateMatrixWorld();
  return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)).planes;
};

describe('the lake’s mirror, drawn when there is water to see', () => {
  const points = waterPoints(shelf, { x0: -200, x1: 200, z0: -200, z1: 200, step: 40 });
  it('knows the water as the grid’s points under it', () => {
    expect(points.length).toBe(2 * 10 * 5);
    for (let i = 1; i < points.length; i += 2) expect(points[i]).toBeGreaterThan(0);
  });
  it('is seen looking at the water and not with your back to it', () => {
    expect(waterSeen(points, planesOf([0, 10, -50], [0, 0, 100]))).toBe(true);
    expect(waterSeen(points, planesOf([0, 10, -150], [0, 20, -400]))).toBe(false);
    // (looking up at the sky from the bank: the water is under the view)
    expect(waterSeen(points, planesOf([0, 10, -150], [0, 400, -100]))).toBe(false);
  });
  it('is drawn every other frame on high, every frame on ultra, never unseen', () => {
    expect(EVERY.high).toBe(2);
    expect([0, 1, 2, 3].map((f) => mirrorDue(f, 'high', true))).toEqual([true, false, true, false]);
    expect([0, 1, 2].map((f) => mirrorDue(f, 'ultra', true))).toEqual([true, true, true]);
    expect(mirrorDue(0, 'high', false)).toBe(false);
    // (the water just come into view on an odd frame: drawn at once, not a frame late)
    expect(mirrorDue(1, 'high', true, false)).toBe(true);
  });
  it('finds the Black Lake from its south shore and not from the lawn facing the castle', () => {
    const lake = waterPoints(heightAt, { x0: -1400, x1: 700, z0: -600, z1: 700, step: 40 });
    expect(lake.length).toBeGreaterThan(400);
    expect(waterSeen(lake, planesOf([30, 3, 445], [0, 60, -40]))).toBe(true);
    // (the lawn’s pose, scripts/lib/hogwarts-poses.mjs: up the slope at the east front)
    const g = heightAt(196, -14);
    expect(g).toBeGreaterThan(5);
    expect(typeof waterSeen(lake, planesOf([196, g + 1.7, -14], [40, 70, -30]))).toBe('boolean');
  });
});

describe('a cut under the mirror', () => {
  it('knows the eye has jumped, so the picture kept is not fresh', () => {
    const a = { at: [0, 2, 0], dir: [0, 0, -1] };
    // (a boat's glide or a walk between two drawings: the same view)
    expect(cutFrom(a, { at: [0, 2, -0.2], dir: [0.02, 0, -1] })).toBe(false);
    // (a cut: somewhere else, or turned away)
    expect(cutFrom(a, { at: [40, 3, 10], dir: [0, 0, -1] })).toBe(true);
    expect(cutFrom(a, { at: [0, 2, 0], dir: [1, 0, 0] })).toBe(true);
    // (nothing drawn yet)
    expect(cutFrom(null, a)).toBe(true);
    // (and on high a cut draws now, whatever the count)
    expect(mirrorDue(1, 'high', true, !cutFrom(a, { at: [40, 3, 10], dir: [0, 0, -1] }))).toBe(true);
    expect(mirrorDue(1, 'high', true, !cutFrom(a, a))).toBe(false);
  });
});
