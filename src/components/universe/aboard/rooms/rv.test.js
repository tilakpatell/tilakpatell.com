import { describe, expect, it } from 'vitest';
import { COACH } from './rvPlan';
import { FLOORS, LAMP_DECAY, LAMPS, MATERIALS, RV_MOTES, plan } from './rv';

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

  it('tells its finishes apart by their sheen: matte carpet, waxed lino, satin wood, painted almond, brushed steel', () => {
    const { carpet, lino, wood, almond, steel } = MATERIALS;
    expect(carpet.rough).toBeGreaterThanOrEqual(0.9);
    expect(wood.rough).toBeLessThan(carpet.rough);
    expect(almond.rough).toBeLessThan(wood.rough);
    expect(lino.rough).toBeLessThan(almond.rough);
    expect(steel.rough).toBeLessThan(lino.rough);
    // (paint is not metal: the steel alone is)
    for (const [name, row] of Object.entries(MATERIALS)) expect(row.metal ?? 0).toBe(name === 'steel' ? 1 : 0);
  });

  it('bounces its domes off a floor it has, at an albedo a floor can have', () => {
    for (const a of Object.values(FLOORS)) for (const c of a) (expect(c).toBeGreaterThan(0.03), expect(c).toBeLessThan(0.9));
    const bouncing = LAMPS.filter((f) => f.bounce);
    expect(bouncing.length).toBeGreaterThan(0);
    for (const f of bouncing) expect(FLOORS[f.bounce]).toBeTruthy();
  });

  it('lets its domes fall off gently, and its air carry dust', () => {
    expect(LAMP_DECAY).toBeGreaterThan(1);
    expect(LAMP_DECAY).toBeLessThanOrEqual(2);
    expect(RV_MOTES).toBeGreaterThan(0);
  });
});
