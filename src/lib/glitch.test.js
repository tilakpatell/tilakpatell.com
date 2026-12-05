import { describe, expect, it } from 'vitest';
import { NOISE, decodeMs, scramble, tears } from './glitch';

const seeded = (s = 1) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

describe('scramble', () => {
  it('ends on the text and starts as noise of the same shape', () => {
    const text = '  Secure channel established.';
    expect(scramble(text, 1)).toBe(text);
    const start = scramble(text, 0, seeded());
    expect(start).toHaveLength(text.length);
    [...text].forEach((c, i) => {
      if (c === ' ') expect(start[i]).toBe(' ');
      else expect(NOISE).toContain(start[i]);
    });
  });

  it('resolves from the left as k grows', () => {
    const text = 'IMPERIAL TERMINAL';
    expect(scramble(text, 0.5, seeded()).slice(0, 8)).toBe(text.slice(0, 8));
  });

  it('holds outside 0…1 and counts a pair as one character', () => {
    expect(scramble('abc', 2)).toBe('abc');
    expect(Array.from(scramble('a😀b', -1, seeded()))).toHaveLength(3);
  });
});

describe('decodeMs', () => {
  it('grows with the line and stops', () => {
    expect(decodeMs('help')).toBeLessThan(decodeMs('a much longer line of output'));
    expect(decodeMs('x'.repeat(500))).toBe(650);
  });
});

describe('tears', () => {
  it('keeps every band on the screen', () => {
    const bands = tears(40, seeded(7));
    expect(bands).toHaveLength(40);
    bands.forEach((b) => {
      expect(b.top).toBeGreaterThanOrEqual(0);
      expect(b.top + b.height).toBeLessThanOrEqual(1);
      expect(Math.abs(b.dx)).toBeLessThanOrEqual(1);
    });
  });
});
