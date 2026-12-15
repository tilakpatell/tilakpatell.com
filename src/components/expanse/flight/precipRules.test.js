import { describe, expect, it } from 'vitest';
import { FALLS, medianDrop, fallSpeed, countFor, mixOf, LEVELS } from './precipRules';

describe('what falls, as a camera sees it', () => {
  it('sizes rain by Marshall and Palmer', () => {
    expect(medianDrop(5) * 1000).toBeCloseTo(1.25, 1);
    expect(medianDrop(50)).toBeGreaterThan(medianDrop(5));
    expect(medianDrop(0)).toBe(0);
  });

  it('falls at the measured speeds, faster in thin air and strong gravity', () => {
    expect(fallSpeed('rain', 0.002)).toBeCloseTo(6.5, 0);
    expect(fallSpeed('rain', 0.005)).toBeGreaterThan(9);
    expect(fallSpeed('snow', 0.005)).toBeGreaterThan(0.8);
    expect(fallSpeed('snow', 0.005)).toBeLessThan(1.5);
    expect(fallSpeed('hail', 0.02)).toBeCloseTo(20, 0);
    expect(fallSpeed('rain', 0.002, 0.3)).toBeGreaterThan(fallSpeed('rain', 0.002));
    expect(fallSpeed('rain', 0.002, 1.225, 20)).toBeGreaterThan(fallSpeed('rain', 0.002));
  });

  it('draws fewer on a lower level, each more opaque, so the rain is as dense as on Ultra', () => {
    const ultra = countFor('rain', 1, 'ultra');
    const low = countFor('rain', 1, 'low');
    expect(low.count).toBeLessThan(ultra.count);
    expect(low.alpha * low.width * low.count).toBeGreaterThan(0.5 * ultra.alpha * ultra.width * ultra.count);
    expect(countFor('rain', 0, 'high').count).toBe(0);
    for (const level of Object.keys(LEVELS)) for (const k of Object.keys(FALLS)) expect(countFor(k, 1, level).count).toBeLessThanOrEqual(countFor(k, 1, level).capacity);
  });

  it('mixes the forecast’s fall into amounts by kind', () => {
    const m = mixOf({ precip: { rate: 8, rain: 0.2, snow: 0.6, sleet: 0.2, freezing: 0, hail: 0 } });
    expect(m.snow).toBeGreaterThan(m.rain);
    expect(m.hail).toBeGreaterThan(0);
    expect(mixOf({ precip: { rate: 0 }, dust: { load: 0.15 } }).dust).toBeCloseTo(0.5, 5);
    expect(mixOf({ kind: 'rain', strength: 0.4 }).rain).toBeCloseTo(0.4, 5);
    expect(mixOf(null).rain).toBe(0);
  });
});
