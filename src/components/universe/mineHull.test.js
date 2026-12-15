import { describe, expect, it } from 'vitest';
import { buildMine } from './mineHull';

const span = (slots) => {
  let [lo, hi] = [Infinity, -Infinity];
  for (const s of Object.values(slots)) for (let i = 0; i < s.position.length; i += 3) [lo, hi] = [Math.min(lo, s.position[i]), Math.max(hi, s.position[i])];
  return hi - lo;
};

describe('a mine built from the kit', () => {
  it('is an armoured ball a unit across, its horns out past it, the same mine lighter on each level down', () => {
    const whole = buildMine();
    expect(Object.keys(whole.slots)).toEqual(expect.arrayContaining(['dark', 'worn', 'plating']));
    // (its ball a unit across, its horns to about 1.6)
    expect(span(whole.slots)).toBeGreaterThan(1.3);
    expect(span(whole.slots)).toBeLessThan(1.8);
    const light = buildMine({ detail: 0.3 });
    expect(light.triangles).toBeLessThan(whole.triangles);
    expect(span(light.slots)).toBeCloseTo(span(whole.slots), 1);
  });
});
