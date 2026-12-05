import { describe, expect, it } from 'vitest';
import { layout } from './cards';

describe('the cards’ sheet', () => {
  const cells = [
    { name: 'a', w: 600, h: 200 },
    { name: 'b', w: 300, h: 260 },
    { name: 'c', w: 500, h: 100 },
    { name: 'd', w: 500, h: 120 },
  ];
  const { cells: at, height } = layout(cells, 1024);

  it('keeps every card whole and on the sheet', () => {
    for (const c of cells) {
      expect(at[c.name].w).toBe(c.w);
      expect(at[c.name].h).toBe(c.h);
      expect(at[c.name].x + c.w).toBeLessThanOrEqual(1024);
      expect(at[c.name].y + c.h).toBeLessThanOrEqual(height);
    }
  });

  it('lays no card over another', () => {
    const names = Object.keys(at);
    for (const p of names)
      for (const q of names) {
        if (p >= q) continue;
        const [a, b] = [at[p], at[q]];
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        expect(apart, `${p} and ${q}`).toBe(true);
      }
  });

  it('starts a new shelf under the tallest card of the last', () => {
    expect(at.c.x).toBe(0);
    expect(at.c.y).toBeGreaterThanOrEqual(260);
    expect(at.d.y).toBe(at.c.y);
  });
});
