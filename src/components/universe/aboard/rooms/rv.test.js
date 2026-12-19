import { describe, expect, it } from 'vitest';
import { COACH } from './rvPlan';
import { FITTINGS, FLOORS, LAMP_DECAY, LAMPS, MATERIALS, RV_MOTES, plan } from './rv';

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

  it('hangs the galley strip flush under the kerb-side cabinet, over the counter, not over the window', () => {
    const strip = LAMPS.find((f) => f.id === 'galley-strip');
    const H = COACH.height;
    const W = COACH.width / 2;
    const underside = H - 0.21 - 0.19; // (the overhead cabinet: 0.38 tall, its centre at H - 0.21)
    const [x, y] = strip.at;
    expect(y + 0.01).toBeGreaterThanOrEqual(underside); // (the strip's top, 2 cm thick, touches it)
    expect(y - 0.01).toBeLessThan(underside);
    expect(x - strip.strip[0] / 2).toBeGreaterThan(W - 0.36); // (under the cabinet's 0.36 m depth)
    expect(x + strip.strip[0] / 2).toBeLessThan(W);
    expect(y).toBeGreaterThan(1.52); // (the window's head)
  });

  it('stands the galley and the refrigerator against the kerb wall, fronts to the aisle, clear of each other', () => {
    const W = COACH.width / 2;
    // (each file's footprint, read from its bounds: the galley ±0.8 along x, ±0.306 along z, front +z;
    // the refrigerator ±0.295 along x, ±0.300 along z, its doors and handles on +x)
    const foot = (f, [hx, hz], front) => {
      const c = Math.round(Math.cos(f.turn));
      const s = Math.round(Math.sin(f.turn));
      // (three's turn about y: x' = x cos + z sin, z' = −x sin + z cos)
      const ex = Math.abs(c) * hx + Math.abs(s) * hz;
      const ez = Math.abs(s) * hx + Math.abs(c) * hz;
      const faces = (front === 'x' ? [c, -s] : [s, c]).map((v) => v + 0); // (no −0)
      return { x0: f.at[0] - ex, x1: f.at[0] + ex, z0: f.at[2] - ez, z1: f.at[2] + ez, faces };
    };
    const row = (id) => FITTINGS.find((f) => f.id === id);
    const galley = foot(row('galley'), [0.8, 0.306], 'z');
    const fridge = foot(row('fridge'), [0.295, 0.3], 'x');
    for (const f of [galley, fridge]) {
      expect(f.faces).toEqual([-1, 0]); // (facing −x, the aisle)
      expect(f.x1).toBeLessThanOrEqual(W);
      expect(f.x1).toBeGreaterThan(W - 0.02);
    }
    expect(galley.z0).toBeGreaterThanOrEqual(1.15); // (aft of the entry door)
    expect(fridge.z0).toBeGreaterThanOrEqual(galley.z1);
    expect(fridge.z1).toBeLessThanOrEqual(3.4 - 0.025); // (the wet bay's partition)
    expect(row('galley').pane.size[0]).toBeLessThan(0.8);
  });

  it('keeps its wood satin and its almond enamel smooth', () => {
    expect(MATERIALS.wood.rough).toBeGreaterThanOrEqual(0.7);
    expect(MATERIALS.almond.rough).toBeGreaterThanOrEqual(0.55);
    expect(MATERIALS.almond.bump).toBeLessThan(0.5);
  });
});
