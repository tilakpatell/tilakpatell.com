import { describe, expect, it } from 'vitest';
import { BRACKET_DEG, PLOT_TILT, dressPlotStrokes, sightArcStrokes } from './fightGeometry.js';
import { plotOf } from '../fight/plot.js';

describe('dressPlotStrokes (tilted elliptical combat radar + swept 15-degree side brackets)', () => {
  const whole = { engines: 1, wings: 1, guns: 1, shields: 1 };

  it('transforms circular radar into a tilted ellipse (never a square box) with foreshortened contacts', () => {
    const base = plotOf({
      hull: 'destroyer',
      damage: whole,
      shields: 0.8,
      contacts: [{ b: 0, r: 1, side: 'foe' }],
      state: 'fight',
    });
    const dressed = dressPlotStrokes(base, { skin: 'destroyer', state: 'fight' });
    const ellipses = dressed.filter((s) => s.ellipse);
    expect(ellipses).toHaveLength(2);
    // Outer ellipse has rx > ry at PLOT_TILT ratio
    const [cx, cy, rx, ry] = ellipses[0].ellipse;
    expect([cx, cy]).toEqual([0, 0]);
    expect(ry / rx).toBeCloseTo(PLOT_TILT * (44 / 46), 2);
    expect(ry).toBeLessThan(rx);

    // Contact Y is foreshortened by PLOT_TILT while preserving X
    const baseContactY = base.find((s) => s.tag === 'contact').runs[0][0][1];
    const dressedContactY = dressed.find((s) => s.tag === 'contact').runs[0][0][1];
    expect(dressedContactY).toBeCloseTo(baseContactY * PLOT_TILT, 1);
  });

  it('draws swept 15-degree side brackets styled to each ship skin and turns warn in critical', () => {
    const base = plotOf({ hull: 'destroyer', damage: whole, shields: 0.8, contacts: [], state: 'fight' });
    const sd = dressPlotStrokes(base, { skin: 'destroyer', state: 'fight' });
    const brackets = sd.filter((s) => s.tag === 'bracket');
    expect(brackets).toHaveLength(2);
    // Verify 15-degree sweep slope from bracket apex (index 2) to upper tip (index 1)
    const right = brackets[1].run;
    const dx = Math.abs(right[2][0] - right[1][0]);
    const dy = Math.abs(right[2][1] - right[1][1]);
    expect(Math.atan2(dx, dy) * (180 / Math.PI)).toBeCloseTo(BRACKET_DEG, 1);

    // Imperial Star Destroyer adds doubled-edge second hairlines
    expect(sd.filter((s) => s.tag === 'bracket-edge')).toHaveLength(2);
    // Falcon adds upper/lower stencil shoulders (2 per side = 4)
    expect(dressPlotStrokes(base, { skin: 'falcon', state: 'fight' }).filter((s) => s.tag === 'bracket-edge')).toHaveLength(4);
    // Critical state elevates bracket role to warn
    expect(dressPlotStrokes(base, { skin: 'xwing', state: 'critical' }).filter((s) => s.tag === 'bracket').every((s) => s.role === 'warn')).toBe(true);
  });

  it('adds tight side brackets around cockpit hull/shields when seat is true', () => {
    const seatBase = plotOf({ hull: 'xwing', damage: whole, shields: 0.7, contacts: [], state: 'fight', seat: true });
    const dressed = dressPlotStrokes(seatBase, { skin: 'xwing', state: 'fight', seat: true });
    expect(dressed.filter((s) => s.ellipse)).toHaveLength(0);
    expect(dressed.filter((s) => s.tag === 'bracket')).toHaveLength(2);
  });
});

describe('sightArcStrokes (segmented vector sight arcs)', () => {
  it('draws nothing in calm or down', () => {
    expect(sightArcStrokes({ shields: 1, state: 'calm' })).toEqual([]);
    expect(sightArcStrokes({ shields: 0.2, state: 'down' })).toEqual([]);
  });

  it('draws 4 segmented left shield arcs, warn under 35 %, and dashed warn at zero', () => {
    const full = sightArcStrokes({ shields: 1, state: 'fight' }).filter((s) => s.tag === 'sight-shields');
    expect(full).toHaveLength(4);
    expect(full.every((s) => s.role === 'ink')).toBe(true);

    const low = sightArcStrokes({ shields: 0.25, state: 'critical' }).filter((s) => s.tag === 'sight-shields');
    expect(low.some((s) => s.role === 'warn')).toBe(true);
    expect(low.some((s) => s.role === 'track')).toBe(true);

    const zero = sightArcStrokes({ shields: 0, state: 'critical' }).filter((s) => s.tag === 'sight-shields');
    expect(zero).toHaveLength(1);
    expect(zero[0]).toMatchObject({ role: 'warn', dash: [3, 3] });
  });

  it('draws heavy ordnance pips, reload arc and hairline lead connector when separated by > 24 u', () => {
    const strokes = sightArcStrokes({
      shields: 0.8,
      throttleActive: false,
      arms: { ammo: 3, max: 6, filling: 0.5 },
      reticle: { on: true, x: 500, y: 500 },
      lock: { on: true, x: 520, y: 500, r: 24 },
      lead: { on: true, x: 620, y: 500 },
      u: 1,
      state: 'fight',
    });
    expect(strokes.filter((s) => s.tag === 'sight-track')).toHaveLength(4);
    const pips = strokes.filter((s) => s.tag === 'ordnance-pip');
    expect(pips).toHaveLength(6);
    expect(pips.filter((s) => s.role === 'ink')).toHaveLength(3);
    expect(strokes.filter((s) => s.tag === 'ordnance-reload')).toHaveLength(1);
    expect(strokes.filter((s) => s.tag === 'lead-line')).toHaveLength(1);
  });
});
