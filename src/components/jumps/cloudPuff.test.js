import { describe, expect, it } from 'vitest';
import { PUFF, puffAt } from './cloudPuff';

describe('the puff a wisp of cloud is cut from', () => {
  it('lies in [0, 1], its cover and its light', () => {
    for (let i = 0; i <= 40; i++) {
      for (let j = 0; j <= 40; j++) {
        const { a, l } = puffAt(i / 40, j / 40);
        expect(a).toBeGreaterThanOrEqual(0);
        expect(a).toBeLessThanOrEqual(1);
        expect(l).toBeGreaterThanOrEqual(0);
        expect(l).toBeLessThanOrEqual(1);
      }
    }
  });

  it('is nothing at its rim, so no square edge shows', () => {
    for (let k = 0; k <= 20; k++) {
      const s = k / 20;
      for (const [u, v] of [[s, 0], [s, 1], [0, s], [1, s]]) expect(puffAt(u, v).a).toBe(0);
    }
  });

  it('is thick in its middle and broken up toward its edge, not a disc', () => {
    expect(puffAt(0.5, 0.5).a).toBeGreaterThan(0.5);
    // (round a ring halfway out its cover varies: billows, not a smooth fall-off)
    const ring = [];
    for (let k = 0; k < 64; k++) {
      const t = (k / 64) * Math.PI * 2;
      ring.push(puffAt(0.5 + 0.28 * Math.cos(t), 0.5 + 0.28 * Math.sin(t)).a);
    }
    expect(Math.max(...ring) - Math.min(...ring)).toBeGreaterThan(0.15);
  });

  it('is lit from above: its tops brighter than its undersides', () => {
    let top = 0;
    let under = 0;
    for (let k = 0; k < 32; k++) {
      const u = 0.3 + (k / 32) * 0.4;
      top += puffAt(u, 0.35).l;
      under += puffAt(u, 0.65).l;
    }
    expect(top).toBeGreaterThan(under);
  });

  it('is the same every time', () => {
    expect(puffAt(0.31, 0.62)).toEqual(puffAt(0.31, 0.62));
    expect(PUFF.size).toBeGreaterThanOrEqual(128);
  });
});
