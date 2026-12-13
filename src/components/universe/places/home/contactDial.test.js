import { describe, expect, it } from 'vitest';
import { BAND, LOCK, STEP, WIDTH, clarity, locked, mhz, signalsOf, turn } from './contactDial';

const ids = ['starwars', 'music', 'middleearth', 'transformers', 'marvel', 'breakingbad', 'office', 'rickmorty', 'gaming', 'travel', 'caribbean', 'invincible', 'potter'];

describe('the listening post’s dial', () => {
  it('gives every world a signal of its own on the band, the same each visit, none within reach of another', () => {
    const a = signalsOf(ids);
    expect(signalsOf(ids)).toEqual(a);
    const fs = ids.map((id) => a[id]).sort((x, y) => x - y);
    for (const f of fs) expect(f > 0 && f < 1).toBe(true);
    for (let i = 1; i < fs.length; i++) expect(fs[i] - fs[i - 1]).toBeGreaterThan(2 * WIDTH);
    // (not simply the map’s order along the band)
    expect(ids.map((id) => a[id])).not.toEqual(fs);
  });

  it('is clear on the signal, fades to nothing a width off, never less clear nearer it', () => {
    expect(clarity(0.4, 0.4)).toBe(1);
    expect(clarity(0.4 + WIDTH, 0.4)).toBe(0);
    expect(clarity(0.9, 0.4)).toBe(0);
    expect(clarity(0.43, 0.4)).toBeCloseTo(clarity(0.37, 0.4), 12);
    let last = 1;
    for (let d = 0; d <= WIDTH * 1.5; d += WIDTH / 40) {
      const c = clarity(0.5 + d, 0.5);
      expect(c >= 0 && c <= 1).toBe(true);
      expect(c).toBeLessThanOrEqual(last + 1e-12);
      last = c;
    }
  });

  it('locks within a step’s reach of the signal, so the fine step can always find it', () => {
    expect(LOCK).toBeGreaterThanOrEqual(STEP / 2);
    expect(locked(0.5 + LOCK * 0.99, 0.5)).toBe(true);
    expect(locked(0.5 + LOCK * 1.01, 0.5)).toBe(false);
    // (from anywhere, fine steps toward a signal land on it)
    const f = signalsOf(ids).potter;
    let d = 0;
    while (!locked(d, f) && d < 1) d = turn(d, 1);
    expect(locked(d, f)).toBe(true);
  });

  it('turns the dial within the band, and reads it in megahertz', () => {
    expect(turn(0, -1)).toBe(0);
    expect(turn(1, 1)).toBe(1);
    expect(turn(0.5, 1)).toBeCloseTo(0.5 + STEP, 12);
    expect(turn(0.5, -10)).toBeCloseTo(0.5 - 10 * STEP, 12);
    expect(mhz(0)).toBe(BAND[0].toFixed(2));
    expect(mhz(1)).toBe(BAND[1].toFixed(2));
  });
});
