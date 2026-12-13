import { describe, expect, it } from 'vitest';
import { skyEnvDue, spanOf } from './skyEnv';

describe('spanOf', () => {
  it('is the plain distance with no period', () => {
    expect(spanOf(0.2, 0.5)).toBeCloseTo(0.3);
    expect(spanOf(0.5, 0.2)).toBeCloseTo(0.3);
  });
  it('goes the short way round a period', () => {
    expect(spanOf(0.98, 0.02, 1)).toBeCloseTo(0.04);
    expect(spanOf(0.02, 0.98, 1)).toBeCloseTo(0.04);
    expect(spanOf(0.25, 0.75, 1)).toBeCloseTo(0.5);
  });
});

describe('skyEnvDue', () => {
  const opts = { step: 0.01, period: 1, minMs: 2000, big: 0.05 };
  it('bakes the first time', () => {
    expect(skyEnvDue(null, 0.7, 0, opts)).toBe(true);
  });
  it('waits for the sky to move a step', () => {
    expect(skyEnvDue({ value: 0.7, at: 0 }, 0.705, 10000, opts)).toBe(false);
    expect(skyEnvDue({ value: 0.7, at: 0 }, 0.711, 10000, opts)).toBe(true);
  });
  it('never bakes twice inside its wait, however the sky moves a little', () => {
    expect(skyEnvDue({ value: 0.7, at: 1000 }, 0.73, 2500, opts)).toBe(false);
    expect(skyEnvDue({ value: 0.7, at: 1000 }, 0.73, 3000, opts)).toBe(true);
  });
  it('bakes at once after a jump', () => {
    expect(skyEnvDue({ value: 0.7, at: 1000 }, 0.9, 1100, opts)).toBe(true);
  });
  it('counts round the period: midnight’s step is small', () => {
    expect(skyEnvDue({ value: 0.998, at: 0 }, 0.004, 10000, opts)).toBe(false);
  });
  it('is never due again for the same value', () => {
    expect(skyEnvDue({ value: 0.3, at: 0 }, 0.3, 1e9, opts)).toBe(false);
  });
});
