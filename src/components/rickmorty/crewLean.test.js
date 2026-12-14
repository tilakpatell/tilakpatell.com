import { describe, expect, it } from 'vitest';
import { crewLean } from './crewLean';

describe('seated crew follow-through', () => {
  it('leans into a turn, braces under thrust and settles when the ship levels', () => {
    let s = crewLean(null, 0, {});
    for (let i = 0; i < 60; i++) s = crewLean(s, 1 / 60, { turn: 1, throttle: 1 });
    expect(Math.abs(s.roll)).toBeGreaterThan(0.04);
    expect(s.pitch).toBeLessThan(0);
    for (let i = 0; i < 180; i++) s = crewLean(s, 1 / 60, {});
    expect(s.roll).toBeCloseTo(0, 5);
    expect(s.pitch).toBeCloseTo(0, 5);
  });
  it('holds its pose through a zero step and keeps abrupt dives under the glass', () => {
    const st = crewLean(null, 1, { dive: 10, turn: -6 });
    expect(crewLean(st, 0, {})).toEqual(st);
    expect(Math.abs(st.roll)).toBeLessThan(.09);
    expect(Math.abs(st.pitch)).toBeLessThan(.09);
  });
});
