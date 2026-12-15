import { describe, expect, it } from 'vitest';
import {
  airDensity, soundSpeed, wetBulb, phaseOf, freezingOf, koschmieder, rainExtinction, snowExtinction,
  fogExtinction, dustExtinction, dustThreshold, blowingSnowThreshold, flashRate, gustFactor, hailSize,
} from './weatherPhysics.js';

describe('the weather’s physics against its sources', () => {
  it('gives sea-level air and its speed of sound', () => {
    expect(airDensity(1.01325, 288.15, 28.97)).toBeCloseTo(1.225, 2);
    expect(soundSpeed(293.15, 28.97)).toBeCloseTo(343, 0);
    // Mars: 6 hPa of CO₂ at 210 K
    expect(airDensity(0.006, 210, 44)).toBeCloseTo(0.0151, 3);
    expect(airDensity(0, 300)).toBe(0);
  });

  it('matches Stull’s worked wet-bulb (20 °C, 50 % → 13.7 °C)', () => {
    expect(wetBulb(20, 50)).toBeCloseTo(13.7, 1);
    expect(wetBulb(0, 100)).toBeCloseTo(0, 0);
  });

  it('turns rain to sleet to snow across the wet-bulb thresholds', () => {
    expect(phaseOf('Water and ice', 6, 90).rain).toBeCloseTo(1, 5);
    expect(phaseOf('Water and ice', -3, 90).snow).toBeCloseTo(1, 5);
    const mixed = phaseOf('Water and ice', 1.4, 95);
    expect(mixed.sleet + mixed.snow).toBeGreaterThan(0.3);
    expect(mixed.rain).toBeGreaterThan(0.05);
    for (const t of [-10, -1, 0.5, 1, 2, 4, 10]) {
      const p = phaseOf('Water', t, 85, 0.6);
      expect(p.rain + p.snow + p.sleet + p.freezing).toBeCloseTo(1, 6);
    }
  });

  it('makes freezing rain under a warm nose in shallow cold, sleet in deep cold', () => {
    expect(phaseOf('Water', -1.5, 95, 1).freezing).toBeGreaterThan(0.4);
    const deep = phaseOf('Water', -9, 95, 1);
    expect(deep.sleet).toBeGreaterThan(deep.freezing);
  });

  it('freezes each condensate at its own point (Titan’s methane rains at 94 K)', () => {
    expect(freezingOf('Methane')).toBeCloseTo(-182.5, 1);
    expect(phaseOf('Methane', 94 - 273.15, 80).rain).toBeCloseTo(1, 5);
    expect(phaseOf('Methane', 80 - 273.15, 80).snow).toBeCloseTo(1, 5);
    expect(phaseOf('Nitrogen frost', 50 - 273.15, 80).snow).toBeCloseTo(1, 5);
  });

  it('holds the visibility calibrations the spec names', () => {
    expect(koschmieder(3.912e-3)).toBeCloseTo(1000, 6);
    expect(koschmieder(0)).toBe(Infinity);
    expect(koschmieder(rainExtinction(7.6)) / 1000).toBeCloseTo(4.4, 0);
    expect(koschmieder(snowExtinction(2.5))).toBeGreaterThan(350);
    expect(koschmieder(snowExtinction(2.5))).toBeLessThan(450);
    // snow hides far more than rain at the same water
    expect(snowExtinction(1)).toBeGreaterThan(10 * rainExtinction(1));
    expect(koschmieder(fogExtinction(0.05))).toBeCloseTo(170, -1);
    expect(koschmieder(dustExtinction(0.056))).toBeCloseTo(1000, -1);
    expect(koschmieder(dustExtinction(0.42))).toBeLessThan(220);
  });

  it('lifts sand at ~7 m/s on Earth and ~30 m/s on Mars', () => {
    const earth = dustThreshold(1.225, 9.81);
    expect(earth).toBeGreaterThan(5.5);
    expect(earth).toBeLessThan(8);
    const mars = dustThreshold(0.015, 3.71);
    expect(mars).toBeGreaterThan(25);
    expect(mars).toBeLessThan(40);
    expect(dustThreshold(0)).toBe(Infinity);
  });

  it('lifts snow at Li and Pomeroy’s threshold, and harder in thin air', () => {
    expect(blowingSnowThreshold(-10, 1.225, 9.80665)).toBeCloseTo(7.96, 1);
    expect(blowingSnowThreshold(-10, 0.1, 9.80665)).toBeGreaterThan(20);
  });

  it('flashes as Price and Rind’s storm does', () => {
    expect(flashRate(12)).toBeGreaterThan(5);
    expect(flashRate(12)).toBeLessThan(9);
    expect(flashRate(12, true)).toBeLessThan(flashRate(12));
    expect(flashRate(0)).toBe(0);
  });

  it('gusts by the WMO guideline’s factor', () => {
    expect(gustFactor(0.2, 3)).toBeCloseTo(1.71, 1);
    expect(gustFactor(0.1, 3)).toBeLessThan(gustFactor(0.2, 3));
    expect(gustFactor(0.2, 3600)).toBeCloseTo(1, 6);
  });

  it('holds up NWS-sized hail', () => {
    expect(hailSize(25) * 100).toBeGreaterThan(3.2);
    expect(hailSize(25) * 100).toBeLessThan(4.6);
    expect(hailSize(44) * 100).toBeGreaterThan(10);
    expect(hailSize(0)).toBe(0);
  });
});
