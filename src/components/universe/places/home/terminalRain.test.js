import { describe, expect, it } from 'vitest';
import { GLYPHS, RAIN, cellAt, columnOf, hash, trail } from './terminalRain';

describe('the Terminal’s rain of code', () => {
  it('lights a stream brightest at its head, dimmer down its trail, and nothing past it', () => {
    expect(trail(0, 12)).toBe(1);
    expect(trail(12, 12)).toBe(0);
    expect(trail(13, 12)).toBe(0);
    expect(trail(-0.5, 12)).toBe(0); // (below the head: not yet fallen)
    let was = 1;
    for (let d = 0; d <= 12; d += 0.5) {
      const b = trail(d, 12);
      expect(b).toBeLessThanOrEqual(was);
      expect(b >= 0 && b <= 1).toBe(true);
      was = b;
    }
  });

  it('gives each column its own speed, length and start, the same every visit', () => {
    const a = columnOf(3);
    expect(columnOf(3)).toEqual(a);
    expect(a.speed).toBeGreaterThanOrEqual(RAIN.speed[0]);
    expect(a.speed).toBeLessThanOrEqual(RAIN.speed[1]);
    expect(a.len).toBeGreaterThanOrEqual(RAIN.len[0]);
    expect(a.len).toBeLessThanOrEqual(RAIN.len[1]);
    const speeds = new Set(Array.from({ length: 40 }, (_, i) => columnOf(i).speed.toFixed(2)));
    expect(speeds.size).toBeGreaterThan(30);
    for (let i = 0; i < 500; i++) expect(hash(i) >= 0 && hash(i) < 1).toBe(true);
  });

  it('falls: a column’s head moves down its rows as the flow runs, and comes round again', () => {
    const rows = 40;
    const heads = [0, 0.5, 1, 1.5].map((f) => {
      for (let r = 0; r < rows; r++) if (cellAt(5, r, f, rows).head) return r;
      return null;
    });
    const seen = heads.filter((h) => h !== null);
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThanOrEqual(seen[i - 1]);
    // (over a long while every row of a column is lit at some time)
    const lit = new Set();
    for (let f = 0; f < 60; f += 0.05) for (let r = 0; r < rows; r++) if (cellAt(5, r, f, rows).b > 0) lit.add(r);
    expect(lit.size).toBe(rows);
  });

  it('draws its glyphs from its own sheet, changing now and then as they fall', () => {
    const g = new Set();
    for (let f = 0; f < 20; f += 0.25) g.add(cellAt(2, 7, f, 40).glyph);
    expect(g.size).toBeGreaterThan(3);
    for (const x of g) expect(x >= 0 && x < GLYPHS.length).toBe(true);
    expect(new Set(GLYPHS).size).toBe(GLYPHS.length);
  });
});
