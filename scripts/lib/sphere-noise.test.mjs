import { describe, expect, it } from 'vitest';
import { fbm, seeded } from './sphere-noise.mjs';

describe('noise for maps made on a sphere', () => {
  it('gives the same field for the same seed, and another for another', () => {
    const a = seeded('saturn');
    const b = seeded('saturn');
    const c = seeded('neptune');
    const at = (n) => [0.3, 1.7, 4.2].map((v) => n.at(v, v * 1.3, v * 0.7));
    expect(at(a)).toEqual(at(b));
    expect(at(a)).not.toEqual(at(c));
    expect(seeded('x').random()).toBe(seeded('x').random());
  });

  it('stays within about one either way and is smooth between near points', () => {
    const n = seeded('range');
    let top = 0;
    for (let i = 0; i < 4000; i++) top = Math.max(top, Math.abs(fbm(n, i * 0.137, i * 0.071, i * 0.053, 5)));
    expect(top).toBeLessThanOrEqual(1);
    expect(top).toBeGreaterThan(0.3);
    expect(Math.abs(n.at(1.2, 3.4, 5.6) - n.at(1.2001, 3.4, 5.6))).toBeLessThan(0.001);
  });

  it('has no seam where a map’s east edge meets its west', () => {
    const n = seeded('seam');
    const on = (lon) => fbm(n, Math.cos(lon) * 20, Math.sin(lon) * 20, 3, 4);
    expect(Math.abs(on(0) - on(2 * Math.PI))).toBeLessThan(1e-9);
  });
});
