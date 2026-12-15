import { describe, expect, it } from 'vitest';
import { CURRENT_MAX, circulation, currentAt } from './currents';

const body = { id: 'u:1:2:3', seed: 77.5, spin: 1.1, pressure: 1 };
const dirs = [];
for (let i = 0; i < 200; i++) {
  const y = 1 - (2 * (i + 0.5)) / 200, r = Math.sqrt(1 - y * y), a = i * 2.39996323;
  dirs.push([r * Math.cos(a), y, r * Math.sin(a)]);
}

describe('the sea’s currents', () => {
  it('is the same every time, and another planet’s is its own', () => {
    const m = circulation(body);
    expect(currentAt(circulation(body), dirs[40])).toEqual(currentAt(m, dirs[40]));
    expect(currentAt(circulation({ ...body, seed: 78 }), dirs[40])).not.toEqual(currentAt(m, dirs[40]));
  });

  it('never runs faster than its most, anywhere', () => {
    const m = circulation(body);
    let fastest = 0;
    for (const n of dirs) {
      const c = currentAt(m, n);
      expect(Number.isFinite(c.east) && Number.isFinite(c.north)).toBe(true);
      expect(c.speed).toBeLessThanOrEqual(CURRENT_MAX + 1e-9);
      fastest = Math.max(fastest, c.speed);
    }
    expect(fastest).toBeGreaterThan(0.2);
  });

  it('changes smoothly from place to place', () => {
    const m = circulation(body);
    const a = currentAt(m, [0.6, 0.5, 0.62]);
    const b = currentAt(m, [0.6005, 0.5, 0.62]);
    expect(Math.hypot(a.east - b.east, a.north - b.north)).toBeLessThan(0.05);
  });

  it('turns the other way on a world that spins backwards', () => {
    const fwd = circulation(body), back = circulation({ ...body, spin: -1.1 });
    expect(back.forcing).toBeCloseTo(-fwd.forcing, 9);
  });

  it('holds at the poles, where east has no meaning', () => {
    const c = currentAt(circulation(body), [0, 1, 0]);
    expect(Number.isFinite(c.speed)).toBe(true);
  });
});
