import { describe, expect, it } from 'vitest';
import { strands } from './herolights';

const front = { x0: -9.6, x1: 9.6, z: -31.66, top: 13.55, bottom: 1.9, gap: 0.8 };

describe('the serial sets down the house’s front', () => {
  it('hangs a strand every gap across the front, from the eaves down', () => {
    const b = strands(front);
    const xs = [...new Set(b.filter((p) => p.y < front.top).map((p) => p.x.toFixed(3)))];
    expect(xs).toHaveLength(25);
    for (const p of b) {
      expect(p.x).toBeGreaterThanOrEqual(front.x0 - 1e-9);
      expect(p.x).toBeLessThanOrEqual(front.x1 + 1e-9);
      expect(p.y).toBeGreaterThanOrEqual(front.bottom);
      expect(p.z).toBe(front.z);
    }
  });

  it('runs a row of bulbs along the eaves over them', () => {
    const eaves = strands(front).filter((p) => p.y > front.top);
    expect(eaves.length).toBeGreaterThan(40);
  });

  it('hangs half as many strands where the detail is low', () => {
    const down = (b) => b.filter((p) => p.y < front.top).length;
    expect(down(strands({ ...front, gap: 1.6 }))).toBeLessThan(down(strands(front)) * 0.6);
  });

  it('runs each strand’s lights downward, the next strand a step behind', () => {
    const b = strands(front).filter((p) => p.y < front.top);
    const first = b.filter((p) => p.x === front.x0);
    expect(first[0].phase).toBeGreaterThan(first[1].phase);
  });
});
