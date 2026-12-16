import { describe, expect, it } from 'vitest';
import { EXPOSURE, SUN } from '../three/pictureRules';
import { MATERIALS, SPACE, angularRadius, discOf, ev100OfSite, f0OfConductor, f0OfIor, harshness, luma, penumbraWidth, planetIrradiance } from './physics';

describe('the physics of a ship in space', () => {
  it('gives a dielectric its reflectance from its index', () => {
    expect(f0OfIor(1.5)).toBeCloseTo(0.04, 6);
    expect(MATERIALS.glass.f0).toBeCloseTo(f0OfIor(1.52), 3);
    // (a conductor with no absorption is a dielectric)
    expect(f0OfConductor(1.5, 0)).toBeCloseTo(f0OfIor(1.5), 9);
    // aluminium at 550 nm, n 0.96, k 6.69 (Rakić 1995): about 0.91
    expect(f0OfConductor(0.96, 6.69)).toBeCloseTo(0.916, 2);
  });

  it('keeps metal metal and paint paint, every row with its source', () => {
    for (const [name, m] of Object.entries(MATERIALS)) {
      expect(m.source, name).toBeTruthy();
      if (m.over) continue;
      expect([0, 1], name).toContain(m.metal);
      expect(m.roughness[0], name).toBeLessThanOrEqual(m.roughness[1]);
      if (m.metal) for (const c of m.f0) expect(c, name).toBeGreaterThan(0.15);
      else expect(m.f0, name).toBeLessThan(0.06);
      if (m.albedo) for (const c of m.albedo) expect(c, name).toBeLessThanOrEqual(0.9);
    }
    // (bare aluminium is brighter than any paint; steel darker than aluminium)
    expect(luma(MATERIALS.aluminium.f0)).toBeGreaterThan(luma(MATERIALS.paintWhite.albedo));
    expect(luma(MATERIALS.steel.f0)).toBeLessThan(luma(MATERIALS.aluminium.f0));
  });

  it('makes the star a disc whose light is the irradiance it gives', () => {
    const r = SPACE.sunRadius;
    const L = discOf({ irradiance: SUN, radius: r });
    // E = ∫ L cos over the cone = L π sin²θ
    expect(L * Math.PI * Math.sin(r) ** 2).toBeCloseTo(SUN, 9);
    expect(angularRadius(696000, 1.496e8)).toBeCloseTo(r, 4);
    // a wing 1 m over the hull casts an edge under a centimetre wide
    expect(penumbraWidth(1, r)).toBeCloseTo(0.0093, 4);
  });

  it('puts a lit planet’s light on the ship by its size in the sky', () => {
    expect(planetIrradiance({ sun: 1, albedo: 0.3, r: 1, d: 2 })).toBeCloseTo(0.075, 9);
    expect(planetIrradiance({ sun: 1, albedo: 0.3, r: 1, d: 2, phase: 0 })).toBe(0);
  });

  it('holds the site’s exposure where a camera in full sun would be: Sunny 16', () => {
    const ev = ev100OfSite(EXPOSURE, SUN);
    expect(Math.abs(ev - SPACE.sunnyEv100)).toBeLessThan(0.5);
  });

  it('says how harsh space light is: about 29 stops from the sunlit side to starlight', () => {
    expect(harshness({ key: SPACE.solarLux, fill: SPACE.starlightLux })).toBeGreaterThan(28);
    expect(harshness({ key: 1, fill: 0 })).toBe(Infinity);
  });
});
