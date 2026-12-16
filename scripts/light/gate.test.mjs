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
    const baseline = { 'xwing/deep/universe': { energy: 0.2, error: 0.1, lit: 0, shade: 0 } };
    expect(gateOf(report(1), { baseline, rebase: false }).failed).toEqual([]);
    const worse = gateOf(report(3), { baseline, rebase: false });
    expect(worse.failed.length).toBe(2);
    expect(worse.past.some((l) => l.includes('energy'))).toBe(true);
  });
  it('fails a path that did not draw', () => {
    const r = { mode: 'ci', size: [8, 8], spp: 1, cases: [{ name: 'x', light: 'deep', paths: { galaxy: { error: 'boom' } } }] };
    expect(gateOf(r, { baseline: {}, rebase: false }).failed[0]).toMatch(/did not draw/);
  });
  it('fails what it cannot vouch for: no number, no baseline, a guard dropped', () => {
    const baseline = { 'xwing/deep/universe': { energy: 0.2, error: 0.1, lit: 0, shade: 0 } };
    const nan = report(1);
    nan.cases[0].paths.universe.channel = [NaN, 0, 0];
    expect(gateOf(nan, { baseline, rebase: false }).failed).toEqual([expect.stringMatching(/error is not a number/)]);
    // (a new path, or a new measure of an old one, lands with its row)
    expect(gateOf(report(1), { baseline: {}, rebase: false }).failed).toHaveLength(4);
    expect(gateOf(report(1), { baseline: { 'xwing/deep/universe': { energy: 0.2 } }, rebase: false }).failed.every((l) => /no baseline/.test(l))).toBe(true);
    // (the whole set run, and a row of the baseline not among it)
    const more = { ...baseline, 'tie/deep/universe': { energy: 0.1 } };
    expect(gateOf(report(1), { baseline: more, rebase: false }).failed).toEqual([]);
    expect(gateOf(report(1), { baseline: more, rebase: false, whole: true }).failed).toEqual([expect.stringMatching(/tie\/deep\/universe .* a guard dropped/)]);
  });
  it('holds two paths to how far apart they stood', () => {
    const r = report(0);
    r.cases[0].agree = { 'universe~galaxy': { energy: 2 } };
    const baseline = { 'xwing/deep/universe': { energy: 0, error: 0, lit: 0, shade: 0 }, 'xwing/deep/universe~galaxy': { agree: 0.5 } };
    expect(gateOf(r, { baseline, rebase: false }).failed).toEqual([expect.stringMatching(/the two paths 1.000 apart/)]);
  });
  it('reads a case’s own measures as distances: a glint, an edge, stray light, a cast shadow', () => {
    const base = row(0);
    const d = distances({ ...base, glints: [{ energy: 1, peak: 2 }, { energy: 0.5, peak: 1 }], edge: { width: 8, refWidth: 16, at: 100, refAt: 108 }, stray: 0.2, cast: { overlap: 0.8, dark: 0.3, refDark: 0.05 } });
    expect(d.glint).toBeCloseTo(1, 9);
    expect(d.peak).toBeCloseTo(1, 9);
    expect(d.edgeWidth).toBeCloseTo(1, 9);
    expect(d.edgeShift).toBeCloseTo(0.5, 9);
    expect(d.stray).toBe(0.2);
    expect(d.cast).toBeCloseTo(0.2, 9);
    expect(d.castDark).toBeCloseTo(0.25, 9);
    // a path that draws no edge is as far from right as an edge gets, and still a number
    const none = distances({ ...base, edge: { width: null, refWidth: 16, at: null, refAt: 108 } });
    expect(none.edgeWidth).toBe(8);
    expect(none.edgeShift).toBe(8);
  });
});
