import { describe, expect, it } from 'vitest';
import { BRACKET_DEG, PLOT_TILT, dressPlotStrokes, hitConfirmStrokes, rightFlankStrokes, sightArcStrokes, threatChevronStrokes } from './fightGeometry.js';
import { plotOf } from '../fight/plot.js';

describe('dressPlotStrokes (tilted elliptical combat radar + swept 15-degree side brackets)', () => {
  const whole = { engines: 1, wings: 1, guns: 1, shields: 1 };

  it('transforms circular radar into a tilted ellipse (never a square box) with foreshortened contacts, scanner cone and elevation stalks', () => {
    const contacts = [{ b: 0, r: 1, side: 'foe', up: 0.8 }];
    const base = plotOf({
      hull: 'destroyer',
      damage: whole,
      shields: 0.8,
      contacts,
      state: 'fight',
    });
    const dressed = dressPlotStrokes(base, { skin: 'destroyer', state: 'fight', contacts });
    const ellipses = dressed.filter((s) => s.ellipse);
    expect(ellipses).toHaveLength(3);
    // Outer ellipse has rx > ry at PLOT_TILT ratio
    const [cx, cy, rx, ry] = ellipses[0].ellipse;
    expect([cx, cy]).toEqual([0, 0]);
    expect(ry / rx).toBeCloseTo(PLOT_TILT * (44 / 46), 2);
    expect(ry).toBeLessThan(rx);

    // Contact Y is foreshortened by PLOT_TILT while preserving X, and elevated contacts draw 3D stalks
    const baseContactY = base.find((s) => s.tag === 'contact').runs[0][0][1];
    const dressedContactY = dressed.find((s) => s.tag === 'contact').runs[0][0][1];
    expect(dressedContactY).toBeCloseTo(baseContactY * PLOT_TILT, 1);
    expect(dressed.filter((s) => s.tag === 'contact-stalk')).toHaveLength(1);
    expect(dressed.filter((s) => s.tag === 'radar-axis')).toHaveLength(1);
    expect(dressed.filter((s) => s.tag === 'radar-cone')).toHaveLength(1);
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

describe('rightFlankStrokes (15-degree outer wing bracket + weapon capacitor pips)', () => {
  it('draws a matching outer 15-degree bracket and weapon capacitor pips in combat', () => {
    expect(rightFlankStrokes({ state: 'calm' })).toEqual([]);
    const sd = rightFlankStrokes({ skin: 'destroyer', state: 'fight', arms: { ammo: 4, max: 8 }, count: 2 });
    expect(sd.filter((s) => s.tag === 'right-bracket')).toHaveLength(1);
    expect(sd.filter((s) => s.tag === 'right-bracket-edge')).toHaveLength(1);
    expect(sd.filter((s) => s.tag === 'weapon-pips').length).toBeGreaterThanOrEqual(1);
  });
});

describe('sightArcStrokes (AAA curved dual-arc cockpit sight)', () => {
  it('draws nothing in calm or down', () => {
    expect(sightArcStrokes({ shields: 1, state: 'calm' })).toEqual([]);
    expect(sightArcStrokes({ shields: 0.2, state: 'down' })).toEqual([]);
  });

  it('draws 4 luminous cyan-accent left shield arcs, amber below 55 %, warn under 35 %, and dashed warn at zero', () => {
    const full = sightArcStrokes({ shields: 1, state: 'fight' }).filter((s) => s.tag === 'sight-shields');
    expect(full).toHaveLength(4);
    expect(full.every((s) => s.role === 'accent')).toBe(true);

    const mid = sightArcStrokes({ shields: 0.45, state: 'fight' }).filter((s) => s.tag === 'sight-shields');
    expect(mid.some((s) => s.role === 'amber')).toBe(true);

    const low = sightArcStrokes({ shields: 0.25, state: 'critical' }).filter((s) => s.tag === 'sight-shields');
    expect(low.some((s) => s.role === 'warn')).toBe(true);
    expect(low.some((s) => s.role === 'track')).toBe(true);

    const zero = sightArcStrokes({ shields: 0, state: 'critical' }).filter((s) => s.tag === 'sight-shields');
    expect(zero).toHaveLength(1);
    expect(zero[0]).toMatchObject({ role: 'warn', dash: [3, 3] });
  });

  it('draws right amber energy/throttle arcs, aim-aperture brackets, ordnance pips, reload arc and hairline lead connector', () => {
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
    expect(strokes.filter((s) => s.tag === 'sight-bracket')).toHaveLength(2);
    expect(strokes.filter((s) => s.tag === 'sight-track').some((s) => s.role === 'amber')).toBe(true);
    const pips = strokes.filter((s) => s.tag === 'ordnance-pip');
    expect(pips).toHaveLength(6);
    expect(pips.filter((s) => s.role === 'ink')).toHaveLength(3);
    expect(strokes.filter((s) => s.tag === 'ordnance-reload')).toHaveLength(1);
    expect(strokes.filter((s) => s.tag === 'lead-line')).toHaveLength(1);
  });
});

describe('threatChevronStrokes (off-screen enemy threat chevrons)', () => {
  it('draws directional chevrons only for off-cone hostiles, sorted nearest first and deduplicated', () => {
    expect(threatChevronStrokes({ contacts: [{ b: 90, r: 0.4, side: 'foe' }], state: 'calm' })).toEqual([]);
    const out = threatChevronStrokes({
      contacts: [
        { b: 10, r: 0.2, side: 'foe' }, // inside forward cone: skipped
        { b: 120, r: 0.3, side: 'friend' }, // ally: skipped
        { b: 95, r: 0.4, side: 'foe' }, // close right flank -> warn
        { b: 105, r: 0.5, side: 'foe' }, // within 20 deg of 95 -> deduplicated
        { b: 220, r: 0.8, side: 'foe' }, // far rear-left -> amber
      ],
      state: 'fight',
    });
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ role: 'warn', tag: 'threat-chevron' });
    expect(out[1]).toMatchObject({ role: 'amber', tag: 'threat-chevron' });
  });
});

describe('hitConfirmStrokes (reticle hit, crit and kill ticks)', () => {
  it('returns distinct vector strokes for hit, crit and kill and none when idle or down', () => {
    expect(hitConfirmStrokes({ kind: null, state: 'fight' })).toEqual([]);
    expect(hitConfirmStrokes({ kind: 'kill', state: 'down' })).toEqual([]);
    expect(hitConfirmStrokes({ kind: 'hit', state: 'fight' })[0]).toMatchObject({ role: 'ink', tag: 'hit-confirm' });
    expect(hitConfirmStrokes({ kind: 'crit', state: 'fight' })[0].runs).toHaveLength(8);
    expect(hitConfirmStrokes({ kind: 'kill', state: 'fight' })).toHaveLength(2);
  });
});
