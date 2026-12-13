import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { cellsOf, scatterOver } from './cells';

describe('the town’s cells', () => {
  it('puts every point in the one square of the grid it stands in, each once', () => {
    const pts = [{ x: 1, z: 1 }, { x: 59, z: 2 }, { x: 61, z: 2 }, { x: -1, z: -1 }, { x: 0, z: 0 }];
    const cells = cellsOf(pts, 60);
    expect([...cells.values()].flat().sort()).toEqual([0, 1, 2, 3, 4]);
    expect(cells.get('0,0')).toEqual([0, 1, 4]);
    expect(cells.get('1,0')).toEqual([2]);
    expect(cells.get('-1,-1')).toEqual([3]);
  });

  it('keeps a grid of the size asked for', () => {
    const pts = Array.from({ length: 100 }, (_, i) => ({ x: (i % 10) * 25, z: Math.floor(i / 10) * 25 }));
    // 0 to 225 m each way, in 100 m squares: three a side
    expect(cellsOf(pts, 100).size).toBe(9);
    expect(cellsOf(pts, 1000).size).toBe(1);
  });
});

describe('the desert’s scatter', () => {
  const seeded = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const opts = { rand: seeded(7), clear: (x) => x > -300, height: () => 2, rMax: 420 };

  it('places as many as asked, where it is clear, in one mesh a square', () => {
    const geo = new THREE.BoxGeometry();
    const mat = new THREE.MeshBasicMaterial();
    const one = scatterOver(geo, mat, 200, { ...opts, rand: seeded(7) });
    expect(one).toHaveLength(1);
    expect(one[0].count).toBe(200);
    const cells = scatterOver(geo, mat, 200, { ...opts, rand: seeded(7), cell: 140 });
    expect(cells.length).toBeGreaterThan(4);
    expect(cells.reduce((n, m) => n + m.count, 0)).toBe(200);
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    for (const inst of cells) {
      // (every instance on the ground, clear of what's kept clear, and inside its square's bounds)
      for (let i = 0; i < inst.count; i++) {
        inst.getMatrixAt(i, m);
        p.setFromMatrixPosition(m);
        expect(p.y).toBe(2);
        expect(p.x).toBeGreaterThan(-300);
        expect(inst.boundingSphere.containsPoint(p)).toBe(true);
      }
    }
  });

  it('gives each a colour between the two asked for', () => {
    const tint = [new THREE.Color(0, 0, 0), new THREE.Color(1, 1, 1)];
    const [inst] = scatterOver(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 20, { ...opts, rand: seeded(3), tint });
    expect(inst.instanceColor).toBeTruthy();
    const c = new THREE.Color();
    inst.getColorAt(5, c);
    expect(c.r).toBeGreaterThanOrEqual(0);
    expect(c.r).toBeLessThanOrEqual(1);
  });
});
