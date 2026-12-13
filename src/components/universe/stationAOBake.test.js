import { describe, expect, it } from 'vitest';
import { aoPoints, stationAO } from './stationAOBake';

// a quad of two triangles, facing +y, `y` up, `w` across, centred on (cx, cz)
const quad = (cx, cz, w, y = 0) => {
  const h = w / 2;
  const p = [cx - h, y, cz - h, cx - h, y, cz + h, cx + h, y, cz + h, cx - h, y, cz - h, cx + h, y, cz + h, cx + h, y, cz - h];
  return { positions: Float32Array.from(p), normals: Float32Array.from(Array.from({ length: 6 }, () => [0, 1, 0]).flat()) };
};

describe('aoPoints', () => {
  it('welds corners that share a place and a normal, and keeps apart those that differ in either', () => {
    const { positions, normals } = quad(0, 0, 2);
    const w = aoPoints(positions, normals);
    expect(w.points.length / 3).toBe(4);
    expect(w.of[0]).toBe(w.of[3]);
    const turned = Float32Array.from(normals);
    turned.set([1, 0, 0], 0);
    expect(aoPoints(positions, turned).points.length / 3).toBe(5);
  });
});

describe('stationAO', () => {
  it('shuts a floor under a roof close over it, and leaves one with nothing over it open', () => {
    // a roof facing down, 0.2 over the floor's first quad; the second quad far off
    const roof = quad(0, 0, 4, 0.2);
    for (let i = 0; i < roof.positions.length; i += 9) {
      // (turned over: its winding and its normal down)
      const b = roof.positions.slice(i + 3, i + 6);
      roof.positions.copyWithin(i + 3, i + 6, i + 9);
      roof.positions.set(b, i + 6);
    }
    roof.normals.fill(0);
    for (let i = 1; i < roof.normals.length; i += 3) roof.normals[i] = -1;
    const under = quad(0, 0, 1);
    const open = quad(20, 0, 1);
    const [a, b] = stationAO([under, open, roof], { rays: 16, reach: 1 });
    expect(Math.min(...a)).toBeGreaterThan(0.5);
    expect(Math.max(...b)).toBe(0);
  });
});
