import { describe, expect, it } from 'vitest';
import { COACH } from './rvPlan';
import { LAMPS, MATERIALS, plan } from './rv';

describe('the RV’s coach, built', () => {
  it('walks rvPlan’s rooms', () => {
    expect(plan.id).toBe('rv');
  });

  it('hangs every lamp inside the coach, under its roof, each a fitting with a size', () => {
    for (const f of LAMPS) {
      const [x, y, z] = f.at;
      expect(Math.abs(x)).toBeLessThan(COACH.width / 2);
      expect(y).toBeLessThanOrEqual(COACH.height);
      expect(z).toBeGreaterThan(0);
      expect(z).toBeLessThan(COACH.length);
      expect(f.dome ?? f.strip).toBeTruthy();
      expect(f.power).toBeGreaterThan(0);
    }
  });

  it('lays every finish from a scan, at a real tile size', () => {
    for (const row of Object.values(MATERIALS)) {
      expect(row.at).toMatch(/^\/(cc0\/materials|hq\/tex)\//);
      expect(row.tile).toBeGreaterThan(0.2);
      expect(row.tile).toBeLessThan(2);
      expect(row.rough).toBeGreaterThan(0.25);
    }
  });
});
