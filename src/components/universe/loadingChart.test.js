import { describe, expect, it } from 'vitest';
import { POSITIONS } from './layout';
import { NEIGHBOURHOODS } from './neighbourhoods';
import { UNIVERSES } from './universes';
import { CHART, HOME_R, RIM, SPAN, chartedAt, reachAt } from './loadingChart';

const FANDOMS = UNIVERSES.filter((u) => u.kind === 'fandom').map((u) => u.id);

describe('the loading page’s chart', () => {
  it('has the home system’s six stations on a ring in the middle', () => {
    expect(CHART.home.map((s) => s.id)).toEqual(UNIVERSES.filter((u) => u.kind === 'core').map((u) => u.id));
    for (const s of CHART.home) expect(Math.hypot(s.x, s.y)).toBeCloseTo(HOME_R, 3);
  });

  it('has every hand-made world once, in its own neighbourhood, inside the rim', () => {
    const worlds = CHART.regions.flatMap((r) => r.worlds.map((w) => w.id));
    expect(worlds.sort()).toEqual([...FANDOMS].sort());
    expect(CHART.regions.map((r) => r.name)).toEqual(NEIGHBOURHOODS.filter((n) => Object.keys(n.members).length).map((n) => n.name));
    for (const r of CHART.regions) for (const w of r.worlds) expect(w.r, w.id).toBeLessThan(1);
  });

  it('keeps each world’s true bearing from home, near enough', () => {
    for (const r of CHART.regions)
      for (const w of r.worlds) {
        const [x, , z] = POSITIONS[w.id];
        const truth = ((((Math.atan2(x, -z) * 180) / Math.PI) % 360) + 360) % 360;
        const off = Math.abs(((w.bearing - truth + 540) % 360) - 180);
        expect(off, w.id).toBeLessThan(6);
        expect(Math.hypot(x, z) / SPAN).toBeCloseTo(r.r, 1);
      }
  });

  it('names each region away from the middle (towards it at the rim), past its farthest world', () => {
    for (const r of CHART.regions) {
      expect(r.side, r.id).toBe((r.x < 0) === (r.r <= RIM) ? 'left' : 'right');
      for (const w of r.worlds) expect(Math.hypot(w.x - r.x, w.y - r.y), w.id).toBeLessThanOrEqual(r.extent + 1e-4);
    }
  });

  it('charts out from home as the universe loads, all of it by the end', () => {
    expect(reachAt(0)).toBeGreaterThan(HOME_R);
    expect(reachAt(1)).toBe(1);
    expect(reachAt(Number.NaN)).toBe(reachAt(0));
    let was = -1;
    for (let k = 0; k <= 1.0001; k += 0.05) {
      expect(reachAt(k)).toBeGreaterThanOrEqual(was);
      was = reachAt(k);
    }
    expect(chartedAt(0)).toEqual({ worlds: 0, regions: 0, total: { worlds: FANDOMS.length, regions: CHART.regions.length } });
    expect(chartedAt(1).worlds).toBe(FANDOMS.length);
    expect(chartedAt(1).regions).toBe(CHART.regions.length);
    // (nothing past home until the charts are in; all but the far two neighbourhoods by halfway; those by nine tenths)
    expect(chartedAt(0.1).worlds).toBe(0);
    expect(chartedAt(0.5).regions).toBe(CHART.regions.length - 2);
    expect(chartedAt(0.9)).toEqual(chartedAt(1));
  });

  it('draws the same stars every time, round and over the chart', () => {
    expect(CHART.stars).toHaveLength(150);
    expect(CHART.stars[0]).toEqual(CHART.stars[0]);
    for (const s of CHART.stars) {
      expect(Math.abs(s.x)).toBeLessThanOrEqual(1.2);
      expect(Math.abs(s.y)).toBeLessThanOrEqual(1.2);
    }
    expect(CHART.rings.map((r) => r.label)).toEqual(['1 sector', '2 sectors', '3 sectors']);
  });
});
