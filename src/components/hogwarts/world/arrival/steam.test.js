import { describe, expect, it } from 'vitest';
import { noiseTile } from './steam';

describe('the steam’s noise tile', () => {
  const n = 64;
  const t = noiseTile(n);
  it('fills the tile about its middle, with some spread', () => {
    const mean = t.reduce((a, b) => a + b, 0) / t.length;
    expect(mean).toBeGreaterThan(100);
    expect(mean).toBeLessThan(156);
    expect(Math.max(...t) - Math.min(...t)).toBeGreaterThan(120);
  });
  it('tiles: across each edge it steps no more than within it', () => {
    let edge = 0;
    let inner = 0;
    for (let i = 0; i < n; i++) {
      edge = Math.max(edge, Math.abs(t[i * n + n - 1] - t[i * n]), Math.abs(t[(n - 1) * n + i] - t[i]));
      inner = Math.max(inner, Math.abs(t[i * n + 1] - t[i * n]), Math.abs(t[n + i] - t[i]));
    }
    expect(edge).toBeLessThanOrEqual(inner * 1.5 + 2);
  });
  it('is the same tile every time', () => {
    expect(noiseTile(n)).toEqual(t);
  });
});
