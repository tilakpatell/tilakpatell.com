import { describe, expect, it } from 'vitest';
import { distances, gateOf } from './gate.mjs';

const row = (k) => ({ channel: [0.1 * k, 0.1 * k, 0.1 * k], energy: 2 ** (0.2 * k), lit: 1, shade: 1 });
const report = (k) => ({ mode: 'ci', size: [8, 8], spp: 1, cases: [{ name: 'xwing', light: 'deep', paths: { universe: row(k) }, agree: {} }] });

describe('the light bench’s gate', () => {
  it('reads a row as distances from right', () => {
    expect(distances(row(1)).energy).toBeCloseTo(0.2, 9);
    expect(distances(row(0)).error).toBe(0);
  });
  it('passes a path no worse than its baseline and fails one that drifted', () => {
    const baseline = { 'xwing/deep/universe': { energy: 0.2, error: 0.1 } };
    expect(gateOf(report(1), { baseline, rebase: false }).failed).toEqual([]);
    const worse = gateOf(report(3), { baseline, rebase: false });
    expect(worse.failed.length).toBe(2);
    expect(worse.past.some((l) => l.includes('energy'))).toBe(true);
  });
  it('fails a path that did not draw', () => {
    const r = { mode: 'ci', size: [8, 8], spp: 1, cases: [{ name: 'x', light: 'deep', paths: { galaxy: { error: 'boom' } } }] };
    expect(gateOf(r, { baseline: {}, rebase: false }).failed[0]).toMatch(/did not draw/);
  });
});
