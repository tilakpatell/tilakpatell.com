import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SQUID_EVERY, SQUID_SPOTS, createLake, glintOf, rippleData, squidAt } from './lake';
import { light } from '../rules/clock';
import { heightAt, shoreAt } from './terrain';

describe('the giant squid', () => {
  it('rises once every few minutes, and is gone the rest of the time', () => {
    let up = 0;
    let risings = 0;
    let was = false;
    for (let t = 0; t < SQUID_EVERY * 6; t += 0.5) {
      const s = squidAt(t);
      if (s) up += 0.5;
      if (Boolean(s) && !was) risings += 1;
      was = Boolean(s);
    }
    expect(risings).toBe(6);
    expect(up / (SQUID_EVERY * 6)).toBeLessThan(0.15);
    expect(SQUID_EVERY).toBeGreaterThanOrEqual(120);
  });

  it('comes up out of deep water, in sight of a shore, and goes back the way it came', () => {
    for (const [x, z] of SQUID_SPOTS) {
      expect(heightAt(x, z)).toBeLessThan(-4);
      expect(shoreAt(x, z)).toBeGreaterThan(-200);
    }
    let first = null;
    for (let t = 0; t < SQUID_EVERY; t += 0.25) {
      const s = squidAt(t);
      if (!s) continue;
      first ??= s;
      expect(s.up).toBeGreaterThanOrEqual(0);
      expect(s.up).toBeLessThanOrEqual(1);
      expect(s.spot).toEqual(first.spot);
    }
    expect(first).not.toBeNull();
  });
});

describe('the water’s ripple, as a picture', () => {
  const size = 64;
  const px = rippleData(size);
  const at = (i, j, c) => px[(((j + size) % size) * size + ((i + size) % size)) * 4 + c];
  it('is level on the whole: as much slope one way as the other', () => {
    for (const c of [0, 1]) {
      let sum = 0;
      for (let k = c; k < px.length; k += 4) sum += px[k] - 127.5;
      expect(Math.abs(sum / (size * size))).toBeLessThan(3);
    }
  });
  it('tiles: no step across its edges bigger than the steps inside it', () => {
    let inside = 0;
    let seam = 0;
    for (let j = 0; j < size; j++) {
      for (let i = 1; i < size - 1; i++) inside = Math.max(inside, Math.abs(at(i + 1, j, 2) - at(i, j, 2)));
      seam = Math.max(seam, Math.abs(at(0, j, 2) - at(size - 1, j, 2)), Math.abs(at(j, 0, 2) - at(j, size - 1, 2)));
    }
    expect(seam).toBeLessThanOrEqual(inside);
  });
  it('uses its range: a broken surface, not a grey one', () => {
    let lo = 255;
    let hi = 0;
    for (let k = 0; k < px.length; k += 4) {
      lo = Math.min(lo, px[k]);
      hi = Math.max(hi, px[k]);
    }
    expect(hi - lo).toBeGreaterThan(120);
  });
});

describe('the glint on the water', () => {
  it('goes from the sun’s to the moon’s through nothing, a tenth of a world minute at a time', () => {
    let was = glintOf(light(12));
    for (let h = 12; h < 36; h += 1 / 600) {
      const g = glintOf(light(h % 24, { day: Math.floor(h / 24) }));
      expect(Math.abs(g.k - was.k)).toBeLessThan(0.01);
      was = g;
    }
  });
  it('lays the moon’s path at night', () => {
    const g = glintOf(light(23));
    expect(g.moon).toBe(true);
    expect(g.k).toBeGreaterThan(0.4);
  });
});

describe('the Black Lake’s reflection', () => {
  it('waits for a new capture after crossing the waterline or re-enabling the mirror', () => {
    const camera = new THREE.PerspectiveCamera();
    camera.lookAt(0, 0, -2);
    let renders = 0;
    const renderer = {
      getDrawingBufferSize: (out) => out.set(320, 240),
      getRenderTarget: () => null, setRenderTarget() {}, render() { renders++; },
    };
    const lake = createLake({ camera, tier: 'high' });
    const capture = () => lake.reflect(renderer, {}, camera);
    try {
      camera.position.y = -0.1;
      capture();
      expect(lake.drawn.mirrors).toBe(0);
      camera.position.y = 0.1;
      capture();
      expect(renders).toBe(1);
      lake.mirrored(false);
      capture();
      expect(renders).toBe(1);
      lake.mirrored(true);
      capture();
      expect(renders).toBe(2);
      camera.position.y = 0;
      capture();
      camera.position.y = 0.1;
      capture();
      expect(lake.drawn.mirrors).toBe(3);
      expect(renders).toBe(3);
    } finally {
      lake.dispose();
    }
  });

  it.each([THREE.WebGLCoordinateSystem, THREE.WebGPUCoordinateSystem])('keeps the captured projection between mirror frames (%s)', (coordinateSystem) => {
    const camera = new THREE.PerspectiveCamera(55, 1.5, 0.2, 1200);
    camera.coordinateSystem = coordinateSystem;
    camera.updateProjectionMatrix();
    camera.position.set(4, 8, 20);
    camera.lookAt(0, 0, 0);
    const lake = createLake({ camera, tier: 'high' });
    const renderer = {
      getDrawingBufferSize: (out) => out.set(320, 240),
      getRenderTarget: () => null, setRenderTarget() {}, render() {},
    };
    try {
      const stone = new THREE.Vector3(1, 0, 2);
      const captured = () => stone.clone().applyMatrix4(lake.mirror.projection.value);
      lake.reflect(renderer, {}, camera);
      const original = captured();
      const projected = stone.clone().project(camera);
      // A point on the surface follows a horizontally reflected screen position
      // inside the capture’s guard band. The oblique near plane changes only depth.
      const guard = original.y / projected.y;
      expect(guard).toBeGreaterThan(0.75);
      expect(guard).toBeLessThan(1);
      expect(original.x).toBeCloseTo(-projected.x * guard, 7);
      camera.rotateY(0.06);
      lake.reflect(renderer, {}, camera);
      expect(lake.drawn.mirrors).toBe(1);
      expect(captured().toArray()).toEqual(original.toArray());
      lake.reflect(renderer, {}, camera);
      expect(lake.drawn.mirrors).toBe(2);
      expect(captured().x).toBeCloseTo(-stone.clone().project(camera).x * guard, 7);
      expect(captured().x).not.toBeCloseTo(original.x, 2);
    } finally {
      lake.dispose();
    }
  });
});
