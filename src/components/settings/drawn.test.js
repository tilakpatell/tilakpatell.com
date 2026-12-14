import { describe, expect, it } from 'vitest';
import { autoHint, drawnLine, drawnNow, resolutionHint } from './drawn.js';

// (the owner, 2026-12-14: the panel said High and “2×” on a laptop whose
// picture the map had softened to half; the panel says what is drawn)
describe('what the Quality row says of Auto', () => {
  it('names the level alone where nothing holds it', () => {
    expect(autoHint({ auto: 'high', why: null })).toBe('Auto picks High on this machine.');
    expect(autoHint({ auto: 'ultra' })).toBe('Auto picks Ultra on this machine.');
  });

  it('says what holds it under the level the chip’s name earns', () => {
    expect(autoHint({ auto: 'low', why: 'measured' })).toMatch(/^Auto picks Low on this machine: .*timed its frames.*again in a month.*never held down\.$/);
    expect(autoHint({ auto: 'mid', why: 'measured' })).toContain('Auto picks Medium on this machine');
    expect(autoHint({ auto: 'high', why: 'struggled' })).toMatch(/Auto picks High.*struggled.*never held down/);
    expect(autoHint({ auto: 'low', why: 'tier' })).toMatch(/Auto picks Low.*graphics chip.*never held down/);
  });
});

describe('what the Render resolution row says', () => {
  it('says what 100% is and where the level stops, in pixels drawn for one of the display’s', () => {
    expect(resolutionHint({ level: 'high', ceiling: 2 })).toBe('How many pixels are drawn for each of your display’s: 100% is one for one. High stops at 2 for one; Preset default may add a few to smooth edges.');
    expect(resolutionHint({ level: 'mid', ceiling: 1.5 })).toContain('Medium stops at 1.5 for one');
    // (Low draws one for one at most: the slider past 100% changes nothing, and it says so)
    expect(resolutionHint({ level: 'low', ceiling: 1 })).toBe('How many pixels are drawn for each of your display’s: 100% is one for one. Low stops there, so more than 100% changes nothing.');
  });
});

describe('what a world is drawing now', () => {
  const quality = (level = 0, extra = {}) => ({ level, internal: 1, detail: 'high', ...extra });
  const renderer = (ratio) => ({ getPixelRatio: () => ratio });

  it('is nothing with no world up', () => {
    expect(drawnNow(null)).toBe(null);
    expect(drawnNow({ current: null, quality: quality() })).toBe(null);
  });

  it('is what the world says it draws, where it softens through its own passes', () => {
    const rt = { current: { world: { drawnRatio: () => 0.625 }, module: { id: 'universe', sharpness: 'own' } }, gfx: { renderer: renderer(1) }, quality: quality(4) };
    expect(drawnNow(rt, { dpr: 1 })).toEqual({ ratio: 0.625, percent: 63, step: 4, built: 'high', world: 'universe' });
  });

  it('is the canvas’s own ratio otherwise, under the chain’s internal scale for a world that keeps its canvas', () => {
    expect(drawnNow({ current: { world: {}, module: { id: 'hoth' } }, gfx: { renderer: renderer(1.7) }, quality: quality(1) }, { dpr: 2 })).toMatchObject({ ratio: 1.7, percent: 85, step: 1 });
    expect(drawnNow({ current: { world: {}, module: { id: 'naboo', sharpness: 'own' } }, gfx: { renderer: renderer(2) }, quality: quality(2, { internal: 0.67 }) }, { dpr: 2 })).toMatchObject({ ratio: 1.34, percent: 67, step: 2 });
  });

  it('is nothing where neither says', () => {
    expect(drawnNow({ current: { world: {}, module: { id: 'x' } }, gfx: {}, quality: quality() }, { dpr: 1 })).toBe(null);
    expect(drawnNow({ current: { world: { drawnRatio: () => Number.NaN }, module: { id: 'x' } }, gfx: {}, quality: quality() }, { dpr: 1 })).toBe(null);
  });

  it('says it in the slider’s own percentages, and when it was lowered', () => {
    expect(drawnLine({ percent: 125, step: 0 })).toBe('Drawing at 125% now.');
    expect(drawnLine({ percent: 63, step: 4 })).toBe('Drawing at 63% now: lowered to keep the frames coming.');
    expect(drawnLine(null)).toBe(null);
  });
});
