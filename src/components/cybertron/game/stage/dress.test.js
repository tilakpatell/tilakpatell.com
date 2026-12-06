import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { crossings, deck, makePools, trenchLights, wreck } from './dress';
import { tower } from './common';
import { ROBOT } from '../rules';

const box = (g) => {
  g.computeBoundingBox();
  return g.boundingBox;
};
const B = { minX: -400, maxX: 400, minZ: -400, maxZ: 400 };

describe('the deck', () => {
  const opts = { road: 30, runs: [[-300, -70], [170, 430]], step: 2.5 };
  const parts = deck(B, opts);
  // what covers a point of the deck's top (y = 0, a slab's own top)
  const covers = (x, z) => parts.some((g) => {
    const b = box(g);
    return Math.abs(b.max.y) < 1e-6 && b.min.x <= x && b.max.x >= x && b.min.z <= z && b.max.z >= z;
  });

  it('is whole everywhere but the slots', () => {
    for (const [x, z] of [[0, 0], [200, -350], [-380, 380], [30, 0], [-30, 100], [30, -320], [30, 440], [28.4, -200], [31.6, -200]]) expect(covers(x, z), `${x}, ${z}`).toBe(true);
  });

  it('is open along each run, on both sides of the road', () => {
    for (const x of [-30, 30]) for (const z of [-299, -200, -71, 171, 300, 429]) expect(covers(x, z), `${x}, ${z}`).toBe(false);
  });

  it('puts a bottom under each slot and bars across it, none proud of the deck', () => {
    const below = parts.filter((g) => box(g).max.y < -0.5);
    expect(below.length).toBe(4);
    const bars = parts.filter((g) => {
      const b = box(g);
      return b.max.y < 0 && b.max.y > -0.05 && b.max.z - b.min.z < 0.5;
    });
    expect(bars.length).toBeGreaterThan(2 * (230 + 260) / 2.5 - 8);
    for (const g of parts) expect(box(g).max.y).toBeLessThanOrEqual(1e-6);
  });

  it('lights each slot along its bottom', () => {
    const lights = trenchLights(opts);
    expect(lights.length).toBe(4);
    for (const [x0, z0, x1, z1, y] of lights) {
      expect(Math.abs(Math.abs(x0) - 30)).toBeLessThan(1.5);
      expect(x1).toBe(x0);
      expect(z1).toBeGreaterThan(z0);
      expect(y).toBeLessThan(0);
    }
  });
});

describe('what stands in a street without being solid', () => {
  it('wreckage is low enough to step over, and lies where it was put', () => {
    for (let k = 0; k < 200; k++) {
      for (const g of wreck(k, 100, -50)) {
        const b = box(g);
        expect(b.max.y, `wreck ${k}`).toBeLessThan(3.2);
        expect(b.min.y).toBeGreaterThan(-1.6);
        expect(Math.hypot((b.min.x + b.max.x) / 2 - 100, (b.min.z + b.max.z) / 2 + 50)).toBeLessThan(8);
      }
    }
  });

  it('pipes cross an alley over a robot’s head, from inside one lot to inside the other', () => {
    const towers = [
      { x: 0, z: 0, hw: 30, hd: 30 },
      { x: 80, z: 5, hw: 30, hd: 25 }, // 20 m across x
      { x: 0, z: 90, hw: 25, hd: 30 }, // 30 m across z
      { x: 300, z: 300, hw: 20, hd: 20 }, // nobody near
    ];
    const parts = [];
    const strips = [];
    crossings(towers, parts, strips, { share: 1 });
    const pipes = parts.filter((g) => g.type === 'CylinderGeometry');
    expect(pipes.length).toBeGreaterThanOrEqual(4);
    const inLot = (x, z) => towers.some((t) => Math.abs(x - t.x) <= t.hw && Math.abs(z - t.z) <= t.hd);
    for (const g of pipes) {
      const b = box(g);
      expect(b.min.y).toBeGreaterThan(ROBOT.height + 1);
      const alongX = b.max.x - b.min.x > b.max.z - b.min.z;
      const mz = (b.min.z + b.max.z) / 2;
      const mx = (b.min.x + b.max.x) / 2;
      if (alongX) expect(inLot(b.min.x + 0.01, mz) && inLot(b.max.x - 0.01, mz)).toBe(true);
      else expect(inLot(mx, b.min.z + 0.01) && inLot(mx, b.max.z - 0.01)).toBe(true);
      expect(b.max.x).toBeLessThan(200);
    }
  });

  it('a tower’s doors, pipes and buttresses stay inside its lot: where you stop is where the stone is', () => {
    for (let i = 0; i < 40; i++) {
      const s = { x: 10, z: -20, hw: 22 + (i % 5) * 6, hd: 20 + (i % 7) * 5, top: 90 + i * 3 };
      for (const low of [false, true]) {
        const parts = [];
        const strips = [];
        const doors = [];
        tower(s, i, parts, strips, { low, doors });
        for (const g of parts) {
          const b = box(g);
          if (b.min.y > 12) continue; // (what is overhead may reach out: a collar, a crown)
          expect(b.min.x, `tower ${i}`).toBeGreaterThanOrEqual(s.x - s.hw - 1e-3);
          expect(b.max.x).toBeLessThanOrEqual(s.x + s.hw + 1e-3);
          expect(b.min.z).toBeGreaterThanOrEqual(s.z - s.hd - 1e-3);
          expect(b.max.z).toBeLessThanOrEqual(s.z + s.hd + 1e-3);
        }
        expect(doors.length).toBe(2);
        // (the light at a door lies just outside it, on the street)
        for (const [x, z] of doors) expect(Math.max(Math.abs(x - s.x) - s.hw, Math.abs(z - s.z) - s.hd)).toBeLessThan(1.5);
      }
    }
  });

  it('the lowest tier draws less of it', () => {
    const count = (low) => {
      const parts = [];
      tower({ x: 0, z: 0, hw: 40, hd: 30, top: 150 }, 3, parts, [], { low });
      return parts.reduce((n, g) => n + (g.index ? g.index.count : g.attributes.position.count) / 3, 0);
    };
    expect(count(true)).toBeLessThan(count(false));
  });
});

describe('light and scorch on the ground', () => {
  it('is one instanced draw, however many', () => {
    expect(makePools([])).toBe(null);
    const p = makePools([[0, 0, 10, '#3fd2ff', 0.2], [5, 5, 4, '#ff7a2a']]);
    expect(p.mesh.geometry.instanceCount).toBe(2);
    expect(p.mesh.material.blending).toBe(THREE.CustomBlending);
    expect(makePools([[0, 0, 5, '#000000', 0.7]], { dark: true }).mesh.material.blending).toBe(THREE.NormalBlending);
    p.dispose();
  });
});
