import { describe, expect, it } from 'vitest';
import { DRAWN, emberBands, partsOf, softDot } from './shapes';

describe('the shapes of the things in space', () => {
  it('draws every part with a stock material: no shader text of its own', () => {
    for (const kind of DRAWN)
      for (const p of partsOf(kind)) {
        expect(p.material.isShaderMaterial, `${kind} ${p.name}`).not.toBe(true);
        expect(p.geometry.isBufferGeometry, `${kind} ${p.name}`).toBe(true);
      }
  });

  it('makes a brown dwarf’s bands once, in code, meeting themselves at the seam', () => {
    const t = emberBands();
    expect(emberBands()).toBe(t);
    const { data, width: w, height: h } = t.image;
    expect([w, h, data.length]).toEqual([256, 128, 256 * 128 * 4]);
    let sum = 0;
    let least = 255;
    let most = 0;
    for (let i = 0; i < w * h; i++) {
      const r = data[i * 4];
      sum += r;
      least = Math.min(least, r);
      most = Math.max(most, r);
      expect(data[i * 4 + 3]).toBe(255);
      // (a darker belt is redder: green and blue never over the red)
      expect(data[i * 4 + 1] <= r && data[i * 4 + 2] <= data[i * 4 + 1]).toBe(true);
    }
    // (bands, not a flat ball: and their mean what the ball's colour is weighed by, shapes.js)
    expect(most - least).toBeGreaterThan(100);
    expect(sum / (w * h) / 255).toBeCloseTo(0.56, 1);
    // (the last column runs on into the first as any column into the next)
    for (let y = 0; y < h; y++) expect(Math.abs(data[(y * w + w - 1) * 4] - data[y * w * 4]), `row ${y}`).toBeLessThan(12);
  });

  it('wears the bands on the dwarf’s ball, in its ember’s colour, and keeps its haze', () => {
    const [ball, halo] = partsOf('dwarf');
    expect(ball.name).toBe('ball');
    expect(ball.material.map).toBe(emberBands());
    expect(ball.material.isMeshBasicMaterial).toBe(true);
    expect(halo.material.map).toBe(softDot());
    expect(partsOf('dwarf')).toHaveLength(2); // (the two draws it was)
  });
});
