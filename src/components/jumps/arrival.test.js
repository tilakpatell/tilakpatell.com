import { describe, expect, it } from 'vitest';
import { ARRIVAL, PART_FROM, depthAt, partStops, seen, wispsOf } from './arrival';

const { eye, far, near, fall } = ARRIVAL;

describe('the way down through the cloud', () => {
  it('draws a thing at depth z at the true perspective of it, as CSS’s perspective does', () => {
    expect(seen(0)).toBe(1);
    expect(seen(far)).toBeCloseTo(eye / (eye - far), 12);
    for (let z = far; z < near; z += 37) expect(seen(z + 37)).toBeGreaterThan(seen(z));
  });

  it('starts a wisp small and far and passes it by beside the eye', () => {
    expect(seen(far)).toBeLessThan(0.3);
    expect(seen(near)).toBeGreaterThan(2.5);
    expect(near).toBeLessThan(eye);
  });

  it('falls each wisp at one speed: its depth is linear in time, round and round', () => {
    for (const w of wispsOf(ARRIVAL.wisps)) {
      const z = (t) => depthAt(w, t);
      const t0 = 0.37;
      const h = fall / 7;
      // (away from its wrap, equal times are equal depths)
      const a = z(t0);
      const b = z(t0 + h);
      if (b > a) expect(b - a).toBeCloseTo(((near - far) * h) / fall, 9);
      expect(z(t0 + fall)).toBeCloseTo(z(t0), 9);
      expect(z(t0)).toBeGreaterThanOrEqual(far);
      expect(z(t0)).toBeLessThan(near);
    }
  });

  it('keeps the stream even from its first frame: no gap, no clump, at any moment', () => {
    const ws = wispsOf(ARRIVAL.wisps);
    const step = (near - far) / ws.length;
    for (const t of [0, 0.4, 1.3, 5.9]) {
      const zs = ws.map((w) => depthAt(w, t)).sort((p, q) => p - q);
      const gaps = zs.slice(1).map((z, i) => z - zs[i]);
      gaps.push(zs[0] + (near - far) - zs[zs.length - 1]);
      for (const g of gaps) {
        expect(g).toBeGreaterThan(step * (1 - 2 * ARRIVAL.jitter) - 1e-9);
        expect(g).toBeLessThan(step * (1 + 2 * ARRIVAL.jitter) + 1e-9);
      }
    }
  });

  it('lays the wisps out across the screen, the same every time', () => {
    const ws = wispsOf(ARRIVAL.wisps);
    expect(wispsOf(ARRIVAL.wisps)).toEqual(ws);
    for (const w of ws) {
      expect(Math.abs(w.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(w.y)).toBeLessThanOrEqual(1);
      expect(w.size).toBeGreaterThan(0);
      expect(w.delay).toBeLessThanOrEqual(0); // (begun already: the stream is full at once)
    }
    expect(Math.min(...ws.map((w) => w.x))).toBeLessThan(-0.4);
    expect(Math.max(...ws.map((w) => w.x))).toBeGreaterThan(0.4);
  });
});

describe('the cloud parting onto the world', () => {
  it('covers the whole screen at its start and clears it at its end', () => {
    const [, edge0] = partStops(PART_FROM);
    expect(edge0).toBeLessThanOrEqual(0);
    const [hole1] = partStops(1);
    expect(hole1).toBeGreaterThanOrEqual(100);
  });

  it('only ever opens, its edge as soft all the way', () => {
    let was = partStops(PART_FROM);
    for (let p = PART_FROM; p <= 1; p += 0.05) {
      const now = partStops(p);
      expect(now[0]).toBeGreaterThanOrEqual(was[0]);
      expect(now[1] - now[0]).toBeCloseTo(ARRIVAL.soft * 100, 9);
      was = now;
    }
  });
});

describe('a page flown into', () => {
  it('comes up from a third of its size to itself', () => {
    expect(seen(ARRIVAL.from)).toBeCloseTo(1 / 3, 12);
    expect(seen(0)).toBe(1);
  });
});
