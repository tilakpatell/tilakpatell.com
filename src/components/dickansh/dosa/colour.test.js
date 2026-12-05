import { describe, expect, it } from 'vitest';
import { dosaColor } from './colour';

describe('a dosa’s colour', () => {
  it('browns as it cooks, and a green batter stays a little green', () => {
    const lum = (c) => [1, 3, 5].reduce((a, i) => a + parseInt(c.slice(i, i + 2), 16), 0);
    const steps = [0, 0.3, 0.5, 0.7, 0.9, 1.1].map((t) => lum(dosaColor('rice', t)));
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeLessThan(steps[i - 1]);
    expect(dosaColor('rice', 0.5)).toMatch(/^#[0-9a-f]{6}$/);
    expect(dosaColor('pesara', 0)).not.toBe(dosaColor('rice', 0));
    expect(dosaColor('nonsense', 0)).toBe(dosaColor('rice', 0));
  });
});
