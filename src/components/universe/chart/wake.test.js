import { describe, expect, it } from 'vitest';
import { CHART_WORDS } from '../words';
import { WAKE, wakeDiscs, wakeMark } from './wake';

const flat = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]);
// (how far a point is from the path, across the plane)
const off = (p, path) => {
  let d = Infinity;
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]];
    const ux = b[0] - a[0];
    const uz = b[2] - a[2];
    const k = Math.max(0, Math.min(1, ((p[0] - a[0]) * ux + (p[2] - a[2]) * uz) / (ux * ux + uz * uz || 1)));
    d = Math.min(d, Math.hypot(p[0] - a[0] - ux * k, p[2] - a[2] - uz * k));
  }
  return d;
};

describe('the Maw’s wake on the chart', () => {
  const path = Array.from({ length: 20 }, (_, i) => [i * 300, 50, Math.sin(i / 3) * 900]);
  const wake = { path, r: 2160 };

  it('lays discs of the tear’s radius along its path, never more than half a radius apart', () => {
    const discs = wakeDiscs(wake);
    expect(discs[0]).toEqual(path[0]);
    expect(discs.at(-1)).toEqual(path.at(-1));
    for (let i = 1; i < discs.length; i++) expect(Math.hypot(discs[i][0] - discs[i - 1][0], discs[i][2] - discs[i - 1][2])).toBeLessThanOrEqual(2160 * WAKE.step + 1e-6);
    for (const p of discs) expect(off(p, path)).toBeLessThan(1e-6);
    for (const p of path) expect(discs.some((d) => flat(d, p) < 1e-6)).toBe(true);
  });

  it('is nothing with no path or no reach', () => {
    expect(wakeDiscs(null)).toEqual([]);
    expect(wakeDiscs({ path: [], r: 2160 })).toEqual([]);
    expect(wakeDiscs({ path, r: 0 })).toEqual([]);
    expect(wakeMark(null, [0, 0, 0])).toBeNull();
  });

  it('takes a stretch where it stood still in its stride', () => {
    const discs = wakeDiscs({ path: [[0, 0, 0], [0, 0, 0], [100, 0, 0]], r: 10 });
    expect(discs.every((p) => p.every(Number.isFinite))).toBe(true);
    expect(discs.length).toBe(21);
  });

  it('names it once, where its path comes nearest the chart’s focus: a label, not a place to pick', () => {
    const m = wakeMark(wake, [3000, 0, 5000]);
    const nearest = path.reduce((a, p) => (flat(p, [3000, 0, 5000]) < flat(a, [3000, 0, 5000]) ? p : a));
    expect(m).toMatchObject({ id: 'wake', kind: 'wake', name: CHART_WORDS.wake, at: nearest, pickable: false });
    expect(m.levels).toEqual(['system', 'neighbourhood', 'universe']);
  });

  it('says when a torn place re-forms, in hours, minutes or a moment', () => {
    expect(CHART_WORDS.torn(6 * 3600)).toBe('Torn up by the Maw · re-forms in 6 h');
    expect(CHART_WORDS.torn(1200)).toBe('Torn up by the Maw · re-forms in 20 min');
    expect(CHART_WORDS.torn(30)).toBe('Torn up by the Maw · re-forms in a moment');
  });
});
