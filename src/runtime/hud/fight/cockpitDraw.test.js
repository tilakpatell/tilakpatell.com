// The cockpits' screens (the design, §4.9; the brief 7800633965): the kit's plot and powers painted in one tint for a
// screen's phosphor, fitted to the screen's shape, legible at 256 px. Tested with a context that records its calls.
import { describe, expect, it } from 'vitest';
import { drawPlot, drawPowers, tintLook, fitOf } from './cockpitDraw.js';

const recorder = () => {
  const calls = [];
  const set = new Set();
  const ctx = new Proxy(
    {},
    {
      get: (_, k) => (k === 'calls' ? calls : (...a) => calls.push([k, ...a])),
      set: (_, k, v) => (set.add(k), calls.push([`=${String(k)}`, v]), true),
    },
  );
  return { ctx, calls, set };
};
const plotState = {
  hull: 'falcon',
  damage: { engines: 0.4, wings: 1, guns: 1, shields: 1 },
  shields: 0.5,
  contacts: [{ b: 30, r: 0.5, side: 'foe' }],
  state: 'fight',
};

describe('one tint', () => {
  it('gives every role the screen’s tint, the casing its dark, and keeps state by brightness', () => {
    const l = tintLook('#8cff6a', 1);
    for (const r of ['ink', 'full', 'accent', 'friend']) expect(l[r]).toBe('#8cff6a');
    expect(l.warn).toBe('#8cff6a');
    expect(l.faint).toMatch(/^rgb\(140 255 106 \/ 0\.3\d*\)$/);
    expect(l.casing).toBe('rgb(0 0 0 / 0.85)');
  });
});

describe('fitted to a screen', () => {
  it('scales the plot so its radar fills the shorter side, centred, legible at 256 px', () => {
    const f = fitOf(256, 207, 48);
    expect(f.at).toEqual([128, 103.5]);
    expect(f.u).toBeCloseTo(207 / 2 / 48, 6);
    // (the line at 256 px across: at least three pixels)
    expect(1.5 * f.u).toBeGreaterThanOrEqual(3);
  });
});

describe('drawPlot and drawPowers', () => {
  it('clears the screen, then paints the plot in the tint alone, with no word, font, shadow or filter', () => {
    const { ctx, calls, set } = recorder();
    drawPlot(ctx, 256, 207, plotState, '#8cff6a');
    expect(calls[0]).toEqual(['=fillStyle', 'rgb(0 0 0 / 1)']);
    expect(calls[1]).toEqual(['fillRect', 0, 0, 256, 207]);
    const styles = new Set(calls.filter((c) => c[0] === '=strokeStyle').map((c) => c[1]));
    for (const s of styles)
      expect(s === 'rgb(0 0 0 / 0.85)' || s.startsWith('#8cff6a') || s.startsWith('rgb(140 255 106')).toBe(true);
    for (const k of set) expect(['font', 'filter', 'shadowBlur', 'shadowColor']).not.toContain(k);
    expect(calls.some((c) => c[0] === 'fillText')).toBe(false);
  });

  it('paints within the screen', () => {
    const { ctx, calls } = recorder();
    drawPlot(ctx, 256, 207, plotState, '#ffb347');
    for (const c of calls.filter((x) => x[0] === 'moveTo' || x[0] === 'lineTo')) {
      expect(c[1]).toBeGreaterThanOrEqual(-1);
      expect(c[1]).toBeLessThanOrEqual(257);
      expect(c[2]).toBeGreaterThanOrEqual(-1);
      expect(c[2]).toBeLessThanOrEqual(208);
    }
  });

  it('paints the powers in a row fitted to the screen’s width', () => {
    const { ctx, calls } = recorder();
    drawPowers(
      ctx,
      256,
      96,
      {
        list: [
          { id: 'a', glyph: 'p-salvo', state: 'ready', charge: 1 },
          { id: 'b', glyph: 'p-focus', state: 'cool', charge: 0.4 },
          { id: 'c', glyph: 'p-quad', state: 'on', charge: 1 },
        ],
      },
      '#7fb2ff',
    );
    const arcs = calls.filter((c) => c[0] === 'arc');
    expect(arcs.length).toBeGreaterThan(0);
    for (const a of arcs) {
      expect(a[1] - a[3]).toBeGreaterThanOrEqual(-1);
      expect(a[1] + a[3]).toBeLessThanOrEqual(257);
    }
  });

  it('paints nothing but the clear when the fight is down', () => {
    const { ctx, calls } = recorder();
    drawPlot(ctx, 256, 207, { ...plotState, state: 'down' }, '#8cff6a');
    expect(calls.filter((c) => c[0] === 'stroke').length).toBe(0);
  });
});
