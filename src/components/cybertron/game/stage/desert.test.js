import { describe, expect, it } from 'vitest';
import { bushGeometry, clearOf, mesa, poleLine, rockGeometry, scatter, wash } from './desert';
import { JASPER } from '../areas/jasper';

describe('a mesa', () => {
  const s = { x: 40, z: -30, r: 50, top: 120 };
  const g = mesa(s, 0.37);
  const p = g.attributes.position;

  it('stands on the circle the rules stop you at: the wall you see is the wall you meet', () => {
    for (const seed of [0, 0.137, 0.5, 0.91]) {
      const q = mesa(s, seed).attributes.position;
      for (let i = 0; i < q.count; i++) {
        if (q.getY(i) > 8) continue;
        const d = Math.hypot(q.getX(i) - s.x, q.getZ(i) - s.z);
        expect(d).toBeGreaterThan(s.r * 0.93);
        expect(d).toBeLessThan(s.r * 1.08);
      }
    }
  });

  it('is as tall as its data says, narrower at its cap than at its foot, and never wider than its foot', () => {
    let top = 0;
    let widest = 0;
    let cap = 0;
    for (let i = 0; i < p.count; i++) {
      top = Math.max(top, p.getY(i));
      const d = Math.hypot(p.getX(i) - s.x, p.getZ(i) - s.z);
      widest = Math.max(widest, d);
      if (Math.abs(p.getY(i) - s.top) < 0.01) cap = Math.max(cap, d);
    }
    expect(top).toBeGreaterThanOrEqual(s.top);
    expect(top).toBeLessThan(s.top + 3.1);
    expect(widest).toBeLessThan(s.r * 1.08);
    expect(cap).toBeLessThan(s.r * 0.85);
  });

  it('carries the scan in tiles that meet round it, and its strata as colour', () => {
    const uv = g.attributes.uv;
    const segs = 28;
    // (the seam's two columns are a whole number of tiles apart)
    expect(uv.getX(segs) - uv.getX(0)).toBeCloseTo(Math.round((Math.PI * 2 * s.r) / 46), 6);
    const c = g.attributes.color;
    for (let i = 0; i < c.count; i++) {
      expect(c.getX(i)).toBeGreaterThan(0.4);
      expect(c.getX(i)).toBeLessThanOrEqual(1);
    }
    expect(g.attributes.normal.count).toBe(p.count);
  });
});

describe('what lies about the desert', () => {
  const keep = [[JASPER.stage.portal.x, JASPER.stage.portal.z, 16]];
  const out = scatter(JASPER, { rocks: 240, bushes: 340, keep });

  it('is the same every visit, and as many as asked', () => {
    expect(scatter(JASPER, { rocks: 240, bushes: 340, keep })).toEqual(out);
    expect(out.rocks.length).toBe(240);
    expect(out.bushes.length).toBe(340);
  });

  it('keeps off the road, out of every solid and clear of what was to be kept clear', () => {
    for (const [x, z] of [...out.rocks, ...out.bushes]) {
      expect(Math.abs(z)).toBeGreaterThan(JASPER.stage.road.half + 2);
      expect(clearOf(JASPER, x, z, 0.9, keep)).toBe(true);
      expect(Math.hypot(x - keep[0][0], z - keep[0][1])).toBeGreaterThanOrEqual(16);
    }
    expect(clearOf(JASPER, 0, 0)).toBe(false); // (the road)
    const m = JASPER.solids.find((s) => s.kind === 'circle');
    expect(clearOf(JASPER, m.x + m.r - 1, m.z)).toBe(false);
  });

  it('is small: a rock to step over, a bush under a robot’s knee', () => {
    for (const [, , size] of out.rocks) expect(size).toBeLessThanOrEqual(2.2);
    for (const [, , size] of out.bushes) expect(size).toBeLessThanOrEqual(1.5);
    for (const g of [rockGeometry(), bushGeometry()]) {
      g.computeBoundingBox();
      expect(g.boundingBox.min.y).toBeGreaterThanOrEqual(-0.01);
      expect(g.boundingBox.max.y).toBeLessThan(1);
      expect(g.attributes.position.count / 3).toBeLessThanOrEqual(60);
    }
  });

  it('washes the sand in patches, between 0 and 1, smoothly', () => {
    let lo = 1;
    let hi = 0;
    for (let x = -1500; x <= 1500; x += 37)
      for (let z = -1500; z <= 1500; z += 41) {
        const w = wash(x, z);
        lo = Math.min(lo, w);
        hi = Math.max(hi, w);
        expect(Math.abs(wash(x + 1, z) - w)).toBeLessThan(0.03);
      }
    expect(lo).toBeGreaterThanOrEqual(0);
    expect(hi).toBeLessThanOrEqual(1);
    expect(hi - lo).toBeGreaterThan(0.5);
  });
});

describe('the line of poles', () => {
  it('stands a pole every step, with or without its wires', () => {
    const bare = poleLine({ z: -25, x0: 0, x1: 300, step: 60, wires: false });
    expect(bare.length).toBe(6 * 2);
    const wired = poleLine({ z: -25, x0: 0, x1: 300, step: 60 });
    expect(wired.length).toBe(6 * 2 + 5 * 6);
  });
});
