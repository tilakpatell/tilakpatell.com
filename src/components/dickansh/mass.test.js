import { describe, expect, it } from 'vitest';
import { DRAIN, FINALE, GAIN, massAfter, massFire } from './mass';

describe('the party’s mass meter', () => {
  it('fills a little with each thing set off, and not at all with anything else', () => {
    expect(massFire(0, 'confetti')).toEqual({ level: GAIN.confetti, full: false });
    expect(massFire(0.3, 'nothing')).toEqual({ level: 0.3, full: false });
  });

  it('fills faster on a drop', () => {
    expect(massFire(0, 'boom', { drop: true }).level).toBeGreaterThan(massFire(0, 'boom').level);
  });

  it('goes full mass when it fills, and starts again from empty', () => {
    let level = 0;
    let fills = 0;
    for (let i = 0; i < 30; i++) {
      const r = massFire(level, ['confetti', 'boom', 'rockets', 'flashmob'][i % 4]);
      level = r.level;
      if (r.full) {
        fills += 1;
        expect(level).toBe(0);
      }
    }
    expect(fills).toBeGreaterThan(1);
  });

  it('takes a good few set-offs to fill, not one or two', () => {
    const most = Math.max(...Object.values(GAIN));
    expect(Math.ceil(1 / most)).toBeGreaterThanOrEqual(4);
  });

  it('drains when nothing is set off, and never below empty', () => {
    expect(massAfter(0.5, 1)).toBeCloseTo(0.5 - DRAIN, 6);
    expect(massAfter(0.01, 10)).toBe(0);
    expect(massAfter(0.5, -1)).toBe(0.5);
  });

  it('sets off only what the party can, in order', () => {
    for (const [what] of FINALE) expect(GAIN[what]).toBeGreaterThan(0);
    const after = FINALE.map(([, t]) => t);
    expect(after).toEqual([...after].sort((a, b) => a - b));
  });
});
