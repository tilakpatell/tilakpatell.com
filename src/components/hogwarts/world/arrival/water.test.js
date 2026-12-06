import { describe, expect, it } from 'vitest';
import { armCurve, createSquid } from './water';

describe('the squid’s arm', () => {
  const base = [100, 0, -250];
  const out = [1, 0];

  it('is under the water before it rises and after it sinks, and up out of it between', () => {
    const top = (k) => Math.max(...armCurve(k, base, out, { reach: 15, n: 40 }).map((p) => p[1]));
    expect(top(0)).toBeLessThan(0.01);
    expect(top(1)).toBeLessThan(0.3);
    expect(top(0.45)).toBeGreaterThan(8);
  });

  it('leans away and curls over: its tip further out than its middle at the height of it', () => {
    const pts = armCurve(0.55, base, out, { reach: 15, n: 40 });
    const tip = pts.at(-1);
    const mid = pts[20];
    expect(tip[0] - base[0]).toBeGreaterThan(mid[0] - base[0]);
    expect(tip[1]).toBeLessThan(Math.max(...pts.map((p) => p[1])));
    for (const p of pts) for (const v of p) expect(Number.isFinite(v)).toBe(true);
  });

  it('draws one closed skin as the arm bends and resets its pose before a replay', () => {
    const squid = createSquid({ at: base, toward: out });
    const [body, cups] = squid.group.children;
    const geometry = body.geometry;
    try {
      expect(body.isInstancedMesh).toBeFalsy();
      expect(cups.isInstancedMesh).toBe(true);
      const edges = new Map();
      const index = geometry.index.array;
      for (let i = 0; i < index.length; i += 3) {
        for (let j = 0; j < 3; j++) {
          const a = index[i + j];
          const b = index[i + (j + 1) % 3];
          const key = a < b ? [a, b].join(',') : [b, a].join(',');
          edges.set(key, (edges.get(key) ?? 0) + 1);
        }
      }
      expect([...edges.values()].every((count) => count === 2)).toBe(true);
      squid.play(10);
      squid.update(5);
      geometry.computeBoundingBox();
      expect(geometry.boundingBox.max.y).toBeGreaterThan(8);
      expect(geometry.attributes.normal.array.every(Number.isFinite)).toBe(true);
      squid.update(5);
      expect(squid.group.visible).toBe(false);
      squid.play(10);
      expect(squid.group.visible).toBe(true);
      geometry.computeBoundingBox();
      expect(geometry.boundingBox.max.y).toBeLessThan(base[1]);
    } finally {
      squid.dispose();
    }
  });
});
