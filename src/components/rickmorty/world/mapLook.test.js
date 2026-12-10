import { describe, expect, it } from 'vitest';
import { AREAS, HOTSPOTS, TASKS } from './rules';
import { MAP_GAMES, SCAN, WHERE, fitWindow, gameMarks, legendOf, streetWindow } from './mapLook';

describe('C-137’s map', () => {
  it('fits a place inside the canvas, as large as it goes, centred', () => {
    const area = { x0: -10, x1: 30, z0: 0, z1: 10 };
    const { k, ox, oz } = fitWindow(area, 200, 100, 8);
    expect(k).toBeCloseTo(Math.min(184 / 40, 84 / 10), 12);
    const X = (x) => ox + x * k;
    const Z = (z) => oz + z * k;
    // (its middle in the canvas's, its corners inside the padding)
    expect(X(10)).toBeCloseTo(100, 10);
    expect(Z(5)).toBeCloseTo(50, 10);
    for (const [x, z] of [[-10, 0], [30, 0], [-10, 10], [30, 10]]) {
      expect(X(x)).toBeGreaterThanOrEqual(8 - 1e-9);
      expect(X(x)).toBeLessThanOrEqual(192 + 1e-9);
      expect(Z(z)).toBeGreaterThanOrEqual(8 - 1e-9);
      expect(Z(z)).toBeLessThanOrEqual(92 + 1e-9);
    }
    // (and every area C-137 has, on the corner map's canvas)
    for (const [id, a] of Object.entries(AREAS)) {
      const f = fitWindow(a, 368, 248, 16);
      expect(f.ox + a.x0 * f.k, id).toBeGreaterThanOrEqual(16 - 1e-6);
      expect(f.ox + a.x1 * f.k, id).toBeLessThanOrEqual(352 + 1e-6);
    }
  });

  it('shows a window on the street round Morty, slid in from the hedges', () => {
    const street = AREAS.street;
    const mid = streetWindow(street, { x: 0, z: 0 }, 184 / 124, 130);
    expect(mid.x1 - mid.x0).toBeCloseTo(130, 10);
    expect((mid.x1 - mid.x0) / (mid.z1 - mid.z0)).toBeCloseTo(184 / 124, 10);
    const corner = streetWindow(street, { x: 149, z: -149 }, 184 / 124, 130);
    expect(corner.x1).toBeCloseTo(street.x1, 10);
    expect(corner.z0).toBeCloseTo(street.z0, 10);
    // (wider than the town: the town, whole)
    const all = streetWindow(street, { x: 0, z: 0 }, 1, 999);
    expect(all).toEqual({ x0: street.x0, x1: street.x1, z0: street.z0, z1: street.z1 });
  });

  it('marks every game C-137 has at a hotspot that is there, with a thing to do that is on the list', () => {
    const spots = new Set(HOTSPOTS.map((h) => h.id));
    const tasks = new Set(TASKS.map((t) => t.id));
    expect(new Set(MAP_GAMES.map((g) => g.id)).size).toBe(MAP_GAMES.length);
    for (const g of MAP_GAMES) {
      if (g.spot) expect(spots.has(g.spot), g.id).toBe(true);
      if (g.task) expect(tasks.has(g.task), g.id).toBe(true);
      expect(['2D', '3D']).toContain(g.kind);
    }
    // the new ones among them
    for (const id of ['seedrush', 'mortyball', 'crush', 'sauce']) expect(MAP_GAMES.some((g) => g.id === id)).toBe(true);
  });

  it('puts the walkway’s three cabinets and Roy in Blips and Chitz, ticked as they’re done', () => {
    const marks = gameMarks('arcade', ['mortyball']);
    expect(marks.map((m) => m.id)).toEqual(['roy', 'mortyball', 'plumbus', 'crush']);
    expect(marks.find((m) => m.id === 'mortyball').done).toBe(true);
    expect(marks.find((m) => m.id === 'crush').done).toBe(false);
    // (Plumbus Smash has no thing to do of its own: never ticked)
    expect(gameMarks('arcade', ['cabinet']).find((m) => m.id === 'plumbus').done).toBe(false);
    expect(gameMarks('street').map((m) => m.id)).toEqual(['seedrush', 'errands', 'pond', 'posters']);
    expect(gameMarks('nowhere')).toEqual([]);
  });

  it('lists every game on the town map by where it is, in the map’s order', () => {
    const rows = legendOf(['seedrush', 'fly']);
    expect(rows.map((r) => r.area)).toEqual(['street', 'szechuan', 'house', 'garage', 'school', 'arcade']);
    expect(rows.flatMap((r) => r.games).length).toBe(MAP_GAMES.length);
    expect(rows[0].games.find((g) => g.id === 'seedrush').done).toBe(true);
    expect(rows[0].games.find((g) => g.id === 'chase')).toMatchObject({ done: true, kind: '3D' });
    for (const r of rows) expect(r.where).toBe(WHERE[r.area]);
  });

  it('keeps the scanner’s colours as plain colours', () => {
    for (const [k, v] of Object.entries(SCAN)) expect(v, k).toMatch(/^#[0-9a-f]{6}$|^rgba\(/);
  });
});
