import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { solid } from '../drawnHull';
import { createHullScars, heat, ripple } from './hullScars';

describe('a struck plate’s colour', () => {
  it('is struck white-hot, over the bloom’s line, and cools to nothing', () => {
    const struck = heat(0);
    expect(Math.min(struck[0], struck[1], struck[2])).toBeGreaterThan(1.4); // (the map's bloom starts at 1.4)
    // and only the strike blooms: a plate that glowed over the line would be a ball of light
    expect(Math.max(...heat(0.1).slice(0, 3))).toBeLessThan(1.7);
    expect(heat(0.3)[1]).toBeLessThan(1);
    const cold = heat(1);
    expect(Math.max(cold[0], cold[1], cold[2])).toBeLessThan(0.3);
    expect(cold[3]).toBe(0);
    expect(heat(0.5)[3]).toBe(1);
  });

  it('only ever cools, and reddens as it does', () => {
    let last = heat(0).slice();
    for (let k = 0.02; k <= 1.0001; k += 0.02) {
      const now = heat(k).slice();
      for (let c = 0; c < 3; c++) expect(now[c]).toBeLessThanOrEqual(last[c] + 1e-9);
      expect(now[0]).toBeGreaterThanOrEqual(now[1]);
      expect(now[1]).toBeGreaterThanOrEqual(now[2]);
      last = now;
    }
  });

  it('holds at its ends past them', () => {
    expect(heat(-1)).toEqual(heat(0));
    expect(heat(2)).toEqual(heat(1));
  });
});

describe('a splash off a shield', () => {
  it('is blue-white, bright as it lands and gone at the end', () => {
    const a = ripple(0);
    expect(a[2]).toBeGreaterThan(a[0]);
    expect(a[2]).toBeGreaterThan(2);
    expect(Math.max(...ripple(1).slice(0, 3))).toBe(0);
  });

  it('runs out as it fades, where a burn draws in', () => {
    const scars = createHullScars();
    const g = new THREE.Group();
    const wave = scars.add(g, [0, 0, 0], [0, 1, 0], { size: 1, life: 1, shield: true });
    const burn = scars.add(g, [0, 0, 0], [0, 1, 0], { size: 1, life: 1 });
    scars.update(0.2);
    const [w0, b0] = [wave.scale.x, burn.scale.x];
    scars.update(0.5);
    expect(wave.scale.x).toBeGreaterThan(w0);
    expect(burn.scale.x).toBeLessThan(b0);
    expect(wave.material.color.b).toBeGreaterThan(wave.material.color.r);
  });
});

describe('the marks on a hull', () => {
  const ship = () => {
    const g = new THREE.Group();
    g.position.set(40, 0, -10);
    g.scale.setScalar(16);
    return g;
  };

  it('lies on the ship where it was struck, facing out, and rides with it', () => {
    const scars = createHullScars();
    const g = ship();
    const mesh = scars.add(g, [0.1, 0.05, -0.2], [0, 1, 0], { size: 0.03 });
    expect(mesh.parent).toBe(g);
    expect(mesh.position.x).toBeCloseTo(0.1, 6);
    expect(mesh.position.z).toBeCloseTo(-0.2, 6);
    expect(mesh.position.y).toBeGreaterThan(0.05); // (lifted off the plating)
    expect(mesh.position.y).toBeLessThan(0.052);
    // its face (+z of the plane) along the normal
    expect(new THREE.Vector3(0, 0, 1).applyQuaternion(mesh.quaternion).y).toBeCloseTo(1, 5);
    // the ship moves: the mark is where the ship’s plate is
    g.position.x += 100;
    g.updateMatrixWorld(true);
    expect(mesh.getWorldPosition(new THREE.Vector3()).x).toBeCloseTo(140 + 0.1 * 16, 4);
  });

  it('struck in the map’s frame, lands on the ship’s plate there, at the map’s size', () => {
    const scars = createHullScars();
    const g = ship(); // (at (40, 0, −10), 16 to a unit)
    g.rotation.y = Math.PI / 2; // (its +z along the map’s +x)
    const mesh = scars.strike(g, [48, 1.6, -10], [0, 1, 0], { size: 0.8 });
    // 8 along the map’s x is half a length along its own z; 1.6 up is a tenth of a length
    expect(mesh.position.z).toBeCloseTo(0.5, 5);
    expect(mesh.position.x).toBeCloseTo(0, 5);
    expect(mesh.position.y).toBeGreaterThan(0.1);
    expect(mesh.scale.x * 16).toBeCloseTo(0.8 * 0.7, 5); // (struck at 0.7 of its size)
    g.updateMatrixWorld(true);
    const at = mesh.getWorldPosition(new THREE.Vector3());
    expect(at.x).toBeCloseTo(48, 4);
    expect(at.z).toBeCloseTo(-10, 4);
  });

  it('is not hull itself', () => {
    const scars = createHullScars();
    expect(solid(scars.add(ship(), [0, 0, 0], [0, 1, 0]))).toBe(false);
  });

  it('cools and is gone at the end of its life', () => {
    const scars = createHullScars();
    const g = ship();
    const mesh = scars.add(g, [0, 0, 0], [0, 0, 1], { life: 2 });
    const first = mesh.material.color.r;
    scars.update(1);
    expect(mesh.material.color.r).toBeLessThan(first);
    expect(scars.count).toBe(1);
    scars.update(1.1);
    expect(scars.count).toBe(0);
    expect(mesh.parent).toBeNull();
  });

  it('gives the oldest up when every one is out, and makes no more than `max`', () => {
    const scars = createHullScars({ max: 3 });
    const g = ship();
    const a = scars.add(g, [0, 0, 0], [0, 1, 0]);
    scars.add(g, [1, 0, 0], [0, 1, 0]);
    scars.add(g, [2, 0, 0], [0, 1, 0]);
    const d = scars.add(g, [3, 0, 0], [0, 1, 0]);
    expect(scars.count).toBe(3);
    expect(d).toBe(a); // (the first one’s mesh, struck again)
    expect(d.position.x).toBeCloseTo(3, 6);
    expect(g.children).toHaveLength(3);
  });

  it('goes with a ship taken off the scene, and clears by ship', () => {
    const scars = createHullScars();
    const [a, b] = [ship(), ship()];
    const world = new THREE.Group();
    world.add(a, b);
    scars.add(a, [0, 0, 0], [0, 1, 0]);
    scars.add(b, [0, 0, 0], [0, 1, 0]);
    scars.add(b, [0, 0, 0], [0, 1, 0]);
    scars.clear(a);
    expect(scars.count).toBe(2);
    expect(a.children).toHaveLength(0);
    scars.clear();
    expect(scars.count).toBe(0);
    expect(b.children).toHaveLength(0);
  });

  it('takes a normal of no length as facing out of the plane it has', () => {
    const scars = createHullScars();
    const mesh = scars.add(ship(), [0, 0, 0], [0, 0, 0]);
    expect(Number.isFinite(mesh.quaternion.x)).toBe(true);
  });
});

describe('the lasting scorch', () => {
  it('lays one under a burn, none under a shield’s ripple, and lets it go after its stay', async () => {
    const { createHullScars: make, SCORCH_STAY: STAY } = await import('./hullScars');
    const THREE = await import('three');
    const ship = new THREE.Group();
    const scars = make({ scorches: [new THREE.Texture()] });
    scars.add(ship, [0, 0, 0], [0, 1, 0], { size: 2, life: 1 });
    scars.add(ship, [1, 0, 0], [0, 1, 0], { shield: true });
    expect(scars.scorched).toBe(1);
    scars.update(2); // (the burn is out; the scorch stays)
    expect(scars.count).toBe(1);
    expect(scars.scorched).toBe(1);
    scars.update(STAY + 10);
    expect(scars.scorched).toBe(0);
    scars.add(ship, [0, 0, 0], [0, 1, 0]);
    scars.clear(ship);
    expect(scars.scorched).toBe(0);
    scars.dispose();
  });

  it('lays none without the decals', async () => {
    const { createHullScars: make } = await import('./hullScars');
    const THREE = await import('three');
    const scars = make();
    scars.add(new THREE.Group(), [0, 0, 0], [0, 1, 0]);
    expect(scars.scorched).toBe(0);
  });
});
