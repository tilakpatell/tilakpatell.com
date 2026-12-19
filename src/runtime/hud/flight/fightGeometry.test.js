import { describe, expect, it } from 'vitest';
import { BRACKET_DEG, PLOT_TILT, contactStalk, dressPlotStrokes, hitConfirmStrokes, rightFlankStrokes, sightArcStrokes, threatChevronStrokes } from './fightGeometry.js';
import { PLOT, contactRadius, plotOf } from '../fight/plot.js';

describe('dressPlotStrokes (tilted elliptical combat radar + swept 15-degree side brackets)', () => {
  const whole = { engines: 1, wings: 1, guns: 1, shields: 1 };

  it('transforms circular radar into a tilted ellipse (never a square box) with platter fill, 50% range ring, bow caret, scanner cone and pixel-exact elevation stalks', () => {
    const contacts = [{ b: 0, r: 1, side: 'foe', up: 0.8, lock: true }];
    const base = plotOf({
      hull: 'destroyer',
      damage: whole,
      shields: 0.8,
      contacts,
      state: 'fight',
    });
    const dressed = dressPlotStrokes(base, { skin: 'destroyer', state: 'fight', contacts });
    const ellipses = dressed.filter((s) => s.ellipse);
    expect(ellipses).toHaveLength(2);
    // Outer ellipse has rx > ry at PLOT_TILT ratio and translucent dark backing fill
    const [cx, cy, rx, ry] = ellipses[0].ellipse;
    expect([cx, cy]).toEqual([0, 0]);
    expect(rx).toBe(PLOT.radar + 2);
    expect(ry / rx).toBeCloseTo(PLOT_TILT * (54 / 56), 2);
    expect(ellipses[0].fill).toMatch(/^rgb\(/);
    // 50% ring matches contactRadius(0.5) exactly
    expect(ellipses[1].ellipse).toEqual([0, 0, contactRadius(0.5), +(contactRadius(0.5) * PLOT_TILT).toFixed(2)]);

    // Contact Y is foreshortened by PLOT_TILT AND lifted by -stalk so blip meets stalk tip pixel-exact
    const stalk = contactStalk(0.8);
    const baseContactY = base.find((s) => s.tag === 'contact' && s.dot).dot[1];
    const dressedDot = dressed.find((s) => s.tag === 'contact' && s.dot).dot;
    const stalkStroke = dressed.find((s) => s.tag === 'contact-stalk');
    expect(dressedDot[1]).toBeCloseTo(baseContactY * PLOT_TILT - stalk, 2);
    expect(stalkStroke.runs[1][1]).toEqual([dressedDot[0], dressedDot[1]]);
    expect(dressed.find((s) => s.tag === 'contact-lock' && s.arc).arc[1]).toBeCloseTo(dressedDot[1], 2);
    expect(dressed.filter((s) => s.tag === 'radar-axis')).toHaveLength(0);
    expect(dressed.filter((s) => s.tag === 'radar-cone')).toHaveLength(1);
    expect(dressed.filter((s) => s.tag === 'radar-bow')).toHaveLength(1);
  });

  it('draws subtle swept 15-degree side accents styled to each ship skin and turns warn in critical', () => {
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

  it('adds tight side accents around cockpit hull/shields when seat is true', () => {
    const seatBase = plotOf({ hull: 'xwing', damage: whole, shields: 0.7, contacts: [], state: 'fight', seat: true });
    const dressed = dressPlotStrokes(seatBase, { skin: 'xwing', state: 'fight', seat: true });
    expect(dressed.filter((s) => s.ellipse)).toHaveLength(0);
    expect(dressed.filter((s) => s.tag === 'bracket')).toHaveLength(2);
  });
});

describe('rightFlankStrokes (frameless floating powers)', () => {
  it('draws no extra wing brackets or capacitor bars around the floating power rings', () => {
    expect(rightFlankStrokes({ state: 'calm' })).toEqual([]);
    expect(rightFlankStrokes({ skin: 'destroyer', state: 'fight', arms: { ammo: 4, max: 8 }, count: 2 })).toEqual([]);
  });
});

describe('sightArcStrokes (minimalist AAA dual-arc sight)', () => {
  it('draws nothing in calm or down', () => {
    expect(sightArcStrokes({ shields: 1, state: 'calm' })).toEqual([]);
    expect(sightArcStrokes({ shields: 0.2, state: 'down' })).toEqual([]);
  });

  it('draws a single smooth continuous left shield arc (accent -> amber -> warn, dashed at zero) with zero noisy outer ticks', () => {
    const fullAll = sightArcStrokes({ shields: 1, state: 'fight' });
    expect(fullAll.filter((s) => s.tag === 'sight-scale' || s.tag === 'sight-ticks' || s.tag === 'sight-bracket')).toHaveLength(0);
    const full = fullAll.filter((s) => s.tag === 'sight-shields');
    expect(full).toHaveLength(1);
    expect(full[0].role).toBe('accent');

    const mid = sightArcStrokes({ shields: 0.45, state: 'fight' }).filter((s) => s.tag === 'sight-shields');
    expect(mid[0].role).toBe('amber');

    const low = sightArcStrokes({ shields: 0.25, state: 'critical' });
    expect(low.filter((s) => s.tag === 'sight-shields')[0].role).toBe('warn');
    expect(low.some((s) => s.tag === 'sight-shields-track' && s.role === 'track')).toBe(true);

    const zero = sightArcStrokes({ shields: 0, state: 'critical' }).filter((s) => s.tag === 'sight-shields');
    expect(zero).toHaveLength(1);
    expect(zero[0]).toMatchObject({ role: 'warn', dash: [3, 3] });
  });

  it('draws a clean continuous right energy arc, ordnance pips when finite, reload arc and hairline lead connector', () => {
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
    expect(strokes.some((s) => s.tag === 'sight-energy' && s.role === 'amber')).toBe(true);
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
