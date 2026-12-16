import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BOLT, FLASH, HIT_COST, SPARK } from './hitLook';
import { createHitFx } from './hitFx';

const seeded = (s = 11) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const up = new THREE.Vector3(0, 1, 0);

describe('a hit, drawn', () => {
  it('throws its level’s sparks out of the plating, and a flash of light just off it', () => {
    const parent = new THREE.Group();
    const fx = createHitFx(parent, { level: 'ultra' });
    fx.strike({ point: new THREE.Vector3(1, 2, 3), normal: up, size: 0.3, colour: [6.5, 0.6, 0.4], rand: seeded() });
    fx.update(1 / 60, null);
    expect(fx.count).toBe(HIT_COST.ultra.sparks);
    const heads = fx.mesh.geometry.getAttribute('aHead').array;
    let outward = 0;
    for (let j = 0; j < fx.count; j++) if (heads[j * 3 + 1] + fx.mesh.position.y > 2) outward++;
    expect(outward / fx.count).toBeGreaterThan(0.8);
    const [flash] = fx.glows([]);
    expect(flash.at.y).toBeGreaterThan(2); // (off the plating)
    expect(flash.strength).toBeGreaterThan(0);
    expect(Math.max(...flash.colour)).toBeCloseTo(1); // (the bolt's hue; the strength is the pool's)
    expect(flash.colour[0]).toBeGreaterThan(flash.colour[1]);
    fx.dispose();
  });

  it('is out in a fraction of a second: the flash in its life, the sparks in theirs', () => {
    const parent = new THREE.Group();
    const fx = createHitFx(parent, { level: 'low' });
    fx.strike({ point: new THREE.Vector3(), normal: up, size: 0.3, rand: seeded() });
    for (let t = 0; t < FLASH.life + 0.02; t += 1 / 60) fx.update(1 / 60, null);
    expect(fx.glows([])).toHaveLength(0);
    for (let t = 0; t < SPARK.life[1]; t += 1 / 60) fx.update(1 / 60, null);
    expect(fx.count).toBe(0);
    expect(fx.update(1 / 60, null)).toBe(false);
    fx.dispose();
  });

  it('flares a shield, wider, and throws no sparks off it', () => {
    const parent = new THREE.Group();
    const fx = createHitFx(parent);
    fx.strike({ point: new THREE.Vector3(), normal: up, size: 0.3 });
    fx.strike({ point: new THREE.Vector3(5, 0, 0), normal: up, size: 0.3, shield: true });
    fx.update(FLASH.rise, null);
    const [hull, shield] = fx.glows([]);
    expect(shield.reach).toBeGreaterThan(hull.reach);
    expect(shield.colour[2]).toBeGreaterThan(shield.colour[0]); // (blue-white)
    expect(fx.count).toBe(HIT_COST.high.sparks);
    fx.dispose();
  });

  it('keeps no more sparks than its level holds', () => {
    const parent = new THREE.Group();
    const fx = createHitFx(parent, { level: 'low' });
    for (let i = 0; i < 40; i++) fx.strike({ point: new THREE.Vector3(i, 0, 0), normal: up, size: 0.3 });
    fx.update(1 / 60, null);
    expect(fx.count).toBeLessThanOrEqual(HIT_COST.low.most);
    fx.dispose();
  });
});

describe('bolts as light', () => {
  it('hands the pool the bolts nearest the eye, each its own colour, no more than its level’s', () => {
    const parent = new THREE.Group();
    const camera = new THREE.PerspectiveCamera();
    parent.add(camera);
    const list = Array.from({ length: 30 }, (_, i) => ({ at: { x: i, y: 0, z: 0 }, colour: i % 2 ? [0.4, 6.5, 0.6] : new THREE.Color(6.5, 0.5, 0.4) }));
    const fx = createHitFx(parent, { level: 'mid', bolts: () => list });
    fx.update(1 / 60, camera);
    const got = fx.glows([]);
    expect(got).toHaveLength(HIT_COST.mid.bolts);
    expect(Math.max(...got.map((g) => g.at.x))).toBe(HIT_COST.mid.bolts - 1);
    for (const g of got) {
      expect(g.strength).toBe(BOLT.strength);
      expect(Math.max(...g.colour)).toBeCloseTo(1);
    }
    fx.dispose();
  });

  it('reads a bolt’s colour given as a CSS string, as the guns’ looks give it (a NaN light blackened every lit hull)', () => {
    const parent = new THREE.Group();
    const camera = new THREE.PerspectiveCamera();
    parent.add(camera);
    const fx = createHitFx(parent, { level: 'mid', bolts: () => [{ at: { x: 1, y: 0, z: 0 }, colour: '#ff4a3d' }] });
    fx.update(1 / 60, camera);
    const [g] = fx.glows([]);
    expect(g.colour.every(Number.isFinite)).toBe(true);
    expect(g.colour[0]).toBeCloseTo(1);
    fx.strike({ point: new THREE.Vector3(0, 0, 0), normal: up, size: 0.3, colour: '#3dff6a' });
    for (const c of fx.glows([])) expect(c.colour.every(Number.isFinite)).toBe(true);
    fx.dispose();
  });

  it('draws its sparks about the eye, so a hit far out on the map keeps its place', () => {
    const parent = new THREE.Group();
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(-391671, -207, -54929);
    parent.add(camera);
    const fx = createHitFx(parent);
    fx.strike({ point: new THREE.Vector3(-391670.5, -207, -54929), normal: up, size: 0.3 });
    fx.update(1 / 60, camera);
    const heads = fx.mesh.geometry.getAttribute('aHead').array;
    for (let j = 0; j < fx.count; j++) expect(Math.abs(heads[j * 3])).toBeLessThan(2);
    fx.dispose();
  });
});
