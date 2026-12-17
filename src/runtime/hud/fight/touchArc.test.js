// A tablet's arc as numbers (the design's second amendment; the brief 7800633965): one thumb's arc about the lower
// right corner, the same verb at the same place in every fight, clear of the stick's zone and the plot. No browser.
import { describe, expect, it } from 'vitest';
import { PLACES, LAYOUTS, touchArcOf } from './touchArc.js';

const SIZES = [
  [1180, 820],
  [820, 1180],
];
const safe = { top: 24, right: 20, bottom: 20, left: 20 };
const all = () =>
  Object.keys(LAYOUTS).flatMap((fight) =>
    SIZES.map(([w, h]) => [fight, w, h, touchArcOf(fight, { width: w, height: h, scale: 1, safe })]),
  );

describe('a tablet’s arc', () => {
  it('has a place for each verb, and the duel’s hold at 64 on the bottom row', () => {
    expect(Object.keys(PLACES)).toEqual(['rest', 'corner', 'above', 'beside', 'arc1', 'arc2', 'arc3', 'edge', 'hold']);
    expect(PLACES.rest.d).toBe(76);
    expect(PLACES.corner.d).toBe(64);
    expect(PLACES.hold.d).toBe(64);
    for (const k of ['above', 'beside', 'arc1', 'arc2', 'arc3', 'edge']) expect(PLACES[k].d).toBe(52);
  });

  it('lays out flight, the helm and the duel', () => {
    expect(Object.keys(LAYOUTS)).toEqual(['flight', 'helm', 'duel']);
    expect(LAYOUTS.duel).toMatchObject({
      rest: 'strike',
      corner: 'dodge',
      hold: 'guard',
      above: 'lock',
      beside: 'form',
      arc1: 'force',
    });
    expect(LAYOUTS.flight).toMatchObject({
      rest: 'fire',
      corner: 'boost',
      above: 'target',
      beside: 'line',
      edge: 'nose',
    });
  });

  it('holds at most eight, six in the duel', () => {
    for (const [fight, , , a] of all()) expect(a.controls.length).toBeLessThanOrEqual(fight === 'duel' ? 6 : 8);
  });

  it('draws none under 44 px', () => {
    for (const [, , , a] of all()) for (const c of a.controls) expect(c.d).toBeGreaterThanOrEqual(44);
    for (const c of touchArcOf('flight', { width: 1180, height: 820, scale: 0.5, safe }).controls)
      expect(c.d).toBeGreaterThanOrEqual(44);
  });

  it('keeps every control inside the safe area', () => {
    for (const [, w, h, a] of all()) {
      for (const c of a.controls) {
        expect(c.x - c.d / 2).toBeGreaterThanOrEqual(safe.left);
        expect(c.x + c.d / 2).toBeLessThanOrEqual(w - safe.right);
        expect(c.y - c.d / 2).toBeGreaterThanOrEqual(safe.top);
        expect(c.y + c.d / 2).toBeLessThanOrEqual(h - safe.bottom);
      }
    }
  });

  it('lets no two controls overlap', () => {
    for (const [fight, w, h, a] of all()) {
      for (const p of a.controls)
        for (const q of a.controls)
          if (p !== q)
            expect(Math.hypot(p.x - q.x, p.y - q.y), `${fight} ${w}x${h} ${p.verb} ${q.verb}`).toBeGreaterThanOrEqual(
              (p.d + q.d) / 2,
            );
    }
  });

  it('keeps the stick’s zone to the left two fifths below 64%, and every control off it and off the plot', () => {
    for (const [, w, h, a] of all()) {
      expect(a.stick).toEqual({ x0: safe.left, y0: h * 0.64, x1: w * 0.4, y1: h - safe.bottom });
      expect(a.plot[1]).toBeCloseTo(h * 0.58, 6);
      expect(a.plot[1]).toBeLessThan(a.stick.y0);
      for (const c of a.controls) {
        expect(c.x - c.d / 2 > a.stick.x1 || c.y + c.d / 2 < a.stick.y0).toBe(true);
        expect(Math.hypot(c.x - a.plot[0], c.y - a.plot[1])).toBeGreaterThan(c.d / 2 + a.plotR);
      }
    }
  });

  it('puts the same verb at the same place in every fight', () => {
    const places = {};
    for (const fight of Object.keys(LAYOUTS)) {
      for (const [place, verb] of Object.entries(LAYOUTS[fight])) {
        const grammar =
          {
            fire: 'weapon',
            strike: 'weapon',
            broadside: 'weapon',
            boost: 'burst',
            dodge: 'burst',
            target: 'next',
            lock: 'next',
            line: 'cycle',
            form: 'cycle',
            part: 'cycle',
            nose: 'rocker',
            engines: 'rocker',
          }[verb] ?? (place.startsWith('arc') ? 'power' : place === 'hold' ? 'hold' : verb);
        places[grammar] ??= place.startsWith('arc') ? 'arc' : place;
        expect(place.startsWith('arc') ? 'arc' : place, `${fight}: ${verb}`).toBe(places[grammar]);
      }
    }
  });

  it('grows with the HUD’s scale', () => {
    const one = touchArcOf('flight', { width: 1180, height: 820, scale: 1, safe });
    const two = touchArcOf('flight', { width: 2360, height: 1640, scale: 2, safe });
    expect(two.controls[0].d).toBe(one.controls[0].d * 2);
  });
});
