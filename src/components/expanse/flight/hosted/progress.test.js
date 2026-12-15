import { describe, expect, it } from 'vitest';
import { BEAT, ahead, nudge } from './progress';

describe('how far Astra’s load has come', () => {
  it('never goes back', () => {
    expect(ahead(0.5, 0.3)).toBe(0.5);
    expect(ahead(0.3, 0.5)).toBe(0.5);
  });

  it('moves every beat while a step runs, toward its end and never past it', () => {
    let s = 0.45;
    const seen = [s];
    // (ten minutes of beats, a software renderer's whole compile and more: the 2 s the contract asks for is four)
    for (let i = 0; i < 600_000 / BEAT; i++) seen.push((s = nudge(s, 0.9)));
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThan(seen[i - 1]);
    expect(s).toBeLessThan(0.9);
    expect(nudge(0.9, 0.9)).toBe(0.9);
    expect(BEAT * 4).toBeLessThanOrEqual(2000);
  });
});
