import { describe, expect, it } from 'vitest';
import { POSITIONS } from './layout';
import { NEIGHBOURHOODS } from './neighbourhoods';
import { UNIVERSES } from './universes';
import { BANDS, CHART, CURVE_SPAN, HOME_R, RIM, SECTOR, SPAN, chartFor, chartedAt, litBands, markOn, reachAt } from './loadingChart';
import { HOME_RADIUS, LAID, SECTORS } from './layout';
import { MOONS } from './universes';
import { WONDERS } from './deep';
import { neighbourhoodById } from './neighbourhoods';
import { UNIVERSE, hash64, leadSystems } from '../expanse/shared/gen';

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
    expect(chartedAt(0)).toEqual({ worlds: 0, regions: 0, systems: 0, total: { worlds: FANDOMS.length, regions: CHART.regions.length, systems: 0 } });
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

describe('each universe’s own chart', () => {
  const shared = chartFor('universe', UNIVERSE);
  const marble = chartFor('universe', hash64('marble'));

  it('is made once a kind and seed, the shared one with the shared stars', () => {
    expect(chartFor('universe', UNIVERSE)).toBe(shared);
    expect(chartFor('curve')).toBe(chartFor('curve', hash64('anything')));
    expect(shared.stars).toBe(CHART.stars);
    expect(shared.regions).toBe(CHART.regions);
    expect(marble.stars).not.toEqual(CHART.stars);
    expect(marble.stars).toHaveLength(150);
  });

  it('draws a universe’s generated systems, the sky’s own, inside the rim, each in its band of reach', () => {
    const all = shared.bands.flatMap((b) => b.systems);
    expect(all.length).toBeGreaterThan(150);
    expect(shared.bands).toHaveLength(BANDS);
    shared.bands.forEach((b, i) => {
      expect(b.r).toBeCloseTo((i + 1) / BANDS, 4);
      for (const s of b.systems) {
        expect(s.r).toBeLessThanOrEqual(Math.min(1, b.r) + 1e-4);
        expect(s.r).toBeGreaterThanOrEqual(i / BANDS - 1e-4);
      }
    });
    // (a dot is a system that is there: the first of a sector's, where the sky puts it)
    const [first] = leadSystems(UNIVERSE, 2, 0, 1, 1);
    expect(all.find((s) => s.id === first.id)).toMatchObject({ x: Math.round((first.at[0] / SPAN) * 1e4) / 1e4, c: first.star.color });
    // (the Core's own sector has none)
    expect(all.some((s) => s.id.startsWith('E:0,0:'))).toBe(false);
  });

  it('gives a pocket universe its own systems round the same worlds', () => {
    expect(marble.regions).toBe(CHART.regions);
    const ids = (c) => c.bands.flatMap((b) => b.systems.map((s) => `${s.x},${s.y}`));
    const same = ids(marble).filter((p) => ids(shared).includes(p));
    expect(same.length).toBeLessThan(ids(marble).length / 10);
  });

  it('lights the bands as the reach passes them, every one by the end, and counts what it has lit', () => {
    let was = -1;
    for (let k = 0; k <= 1.0001; k += 0.05) {
      expect(litBands(k)).toBeGreaterThanOrEqual(was);
      expect(litBands(k) / BANDS).toBeLessThanOrEqual(reachAt(k) + 1e-9);
      was = litBands(k);
    }
    expect(litBands(1)).toBe(BANDS);
    const total = shared.bands.reduce((t, b) => t + b.systems.length, 0);
    expect(chartedAt(1, shared).systems).toBe(total);
    expect(chartedAt(1, shared).total.systems).toBe(total);
    expect(chartedAt(0, shared).systems).toBe(0);
    expect(chartedAt(0.5, shared).systems).toBe(shared.bands.slice(0, litBands(0.5)).reduce((t, b) => t + b.systems.length, 0));
  });

  it('charts the Curve as its own: the Citadel in the middle, its ten worlds a region each, its wall the rim', () => {
    const curve = chartFor('curve');
    expect(curve.kind).toBe('curve');
    expect(curve.centre).toBe('The Citadel');
    expect(curve.home).toEqual([]);
    expect(curve.bands).toEqual([]);
    expect(curve.regions.map((r) => r.id)).toEqual(MOONS.map((m) => m.id));
    for (const r of curve.regions) {
      expect(r.worlds).toHaveLength(1);
      expect(r.name).toBe(r.worlds[0].world);
      expect(r.r).toBeLessThan(1);
      expect(r.side).toBe((r.x < 0) === (r.r <= RIM) ? 'left' : 'right');
    }
    expect(CURVE_SPAN).toBe(SECTORS.rickmorty.edge);
    expect(chartedAt(1, curve)).toEqual({ worlds: 10, regions: 10, systems: 0, total: { worlds: 10, regions: 10, systems: 0 } });
  });
});

describe('where a place is drawn on a chart', () => {
  it('puts a world where its own dot is, on the universe’s chart and on the Curve’s', () => {
    for (const r of CHART.regions)
      for (const w of r.worlds) {
        const m = markOn(CHART, LAID[w.id]);
        expect(m.x, w.id).toBeCloseTo(w.x, 3);
        expect(m.y, w.id).toBeCloseTo(w.y, 3);
        expect(m.out).toBe(0);
      }
    const curve = chartFor('curve');
    for (const r of curve.regions) {
      const m = markOn(curve, LAID[r.id]);
      expect(m.x).toBeCloseTo(r.x, 3);
      expect(m.y).toBeCloseTo(r.y, 3);
    }
  });

  it('draws the home system as its stations are: one on their ring, its edge just past them and inside the first sector', () => {
    for (const s of CHART.home) {
      const m = markOn(CHART, LAID[s.id]);
      expect(m.r).toBeCloseTo(HOME_R, 3);
    }
    const edge = markOn(CHART, [0, 0, HOME_RADIUS + 240]);
    expect(edge.r).toBeGreaterThan(HOME_R * 2);
    expect(edge.r).toBeLessThan(CHART.rings[0].r);
    expect(edge.bearing).toBe(180);
  });

  it('spreads a point in a neighbourhood about its middle as its worlds are, so it lands among them', () => {
    const r = CHART.regions.find((x) => x.id === 'heroes');
    const n = neighbourhoodById('heroes');
    const m = markOn(CHART, [n.centre[0] + 1500, 0, n.centre[2] - 1000]);
    expect(Math.hypot(m.x - r.x, m.y - r.y)).toBeLessThan(r.extent + 0.02);
  });

  it('keeps a wonder in the open at its true place', () => {
    const graveyard = WONDERS.find((w) => w.id === 'graveyard');
    const m = markOn(CHART, graveyard.at);
    expect(m.x).toBeCloseTo(graveyard.at[0] / SPAN, 4);
    expect(m.y).toBeCloseTo(graveyard.at[2] / SPAN, 4);
  });

  it('puts a point past the rim on it, at its bearing, with the sectors it is out', () => {
    const far = [7 * SECTOR, 0, 7 * SECTOR];
    const m = markOn(CHART, far);
    expect(m.r).toBe(1);
    expect(m.bearing).toBeCloseTo(135, 3);
    expect(Math.hypot(m.x, m.y)).toBeCloseTo(1, 3);
    expect(m.out).toBe(Math.round(Math.hypot(7, 7)));
    expect(markOn(CHART, [0, 0, -1.2 * SPAN]).out).toBe(Math.round((1.2 * SPAN) / SECTOR));
  });
});
