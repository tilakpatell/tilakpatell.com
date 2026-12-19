import { describe, it, expect } from 'vitest';
import { bodyFit, rowsOf, usedBy } from './fit';

// (a canvas that measures every character 10 units wide at a 20-unit font, scaled with the font’s size)
const canvas = () => {
  const c = { font: '500 20px X' };
  c.measureText = (t) => ({
    width: String(t).length * 0.5 * Number(/(\d+)px/.exec(c.font)[1]),
  });
  return c;
};

describe('fitting a panel’s words without cutting them', () => {
  it('wraps at the spaces, as the kit’s wrapText does', () => {
    const c = canvas();
    c.font = '500 20px X';
    expect(rowsOf(c, 'aaaa bbbb cccc', 90)).toBe(2);
    expect(rowsOf(c, 'aaaa bbbb cccc', 1000)).toBe(1);
    expect(rowsOf(c, '', 100)).toBe(0);
  });

  it('keeps the panel’s own size where its words fit, and shrinks them only as far as they must', () => {
    const p = {
      title: 'Org',
      kicker: 'k',
      sub: 'sub',
      lines: ['short line'],
      foot: 'f',
      body: 0.036,
    };
    expect(bodyFit(canvas(), 1024, 533, p)).toBe(0.036);
    const long = { ...p, lines: ['word '.repeat(70).trim()] };
    const k = bodyFit(canvas(), 1024, 533, long);
    expect(k).toBeLessThan(0.036);
    expect(usedBy(canvas(), 1024, 533, { ...long, body: k })).toBeLessThanOrEqual(533);
    // (a step larger would not have fitted)
    expect(usedBy(canvas(), 1024, 533, { ...long, body: k + 0.001 })).toBeGreaterThan(533);
  });
});
