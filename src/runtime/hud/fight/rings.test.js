// The bay's three rings (the design, §6.2; the brief 7800633965): in the mouth, nested, each in ink while its test
// passes and in the warning's colour when it does not; no words. Read from the capital lane's bay.landing (#3330).
import { describe, expect, it } from 'vitest';
import { RINGS, ringsOf, passes } from './rings.js';

const mouth = { at: [960, 400], width: 300, height: 170 };
const ok = { value: 1, max: 2 };
const bad = { value: 3, max: 2 };

describe('the bay’s rings', () => {
  it('nests speed outside, the angle within it, the offset innermost', () => {
    expect(RINGS).toEqual({ order: ['speed', 'angle', 'off'], scale: [1, 0.72, 0.46] });
  });

  it('passes a test at its pass mark and under it', () => {
    expect(passes({ value: 2, max: 2 })).toBe(true);
    expect(passes({ value: 2.01, max: 2 })).toBe(false);
    expect(passes(null)).toBe(false);
  });

  it('draws three ellipses in the mouth, ink when each passes, the warning when it does not, and no words', () => {
    const list = ringsOf({ mouth, speed: ok, angle: bad, off: ok });
    expect(list.map((s) => s.role)).toEqual(['ink', 'warn', 'ink']);
    expect(list[0].ellipse).toEqual([0, 0, 150, 85]);
    expect(list[1].ellipse).toEqual([0, 0, 150 * 0.72, 85 * 0.72]);
    for (const s of list) expect(Object.keys(s)).not.toContain('text');
  });

  it('draws nothing with no landing, or a mouth with no size', () => {
    expect(ringsOf({ mouth, speed: null, angle: null, off: null })).toEqual([]);
    expect(ringsOf({ mouth: { at: [0, 0], width: 0, height: 0 }, speed: ok, angle: ok, off: ok })).toEqual([]);
  });

  it('takes bay.landing as the capital lane reads it', () => {
    const landing = { speed: { value: 4, max: 6 }, angle: { value: 0.3, max: 0.2 }, off: { value: 5, max: 12 } };
    expect(ringsOf({ mouth, ...landing }).map((s) => s.role)).toEqual(['ink', 'warn', 'ink']);
  });
});
