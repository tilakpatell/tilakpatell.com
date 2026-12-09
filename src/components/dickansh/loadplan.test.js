import { describe, expect, it } from 'vitest';
import { PARTY_STAGES, STAGES, TIFFIN_STAGES, fromPrepare, kolamFills, place, rise, stageOf, tipsFor, worldAt } from './loadplan';

describe('the loading plan', () => {
  it('runs its stages up the bar from nothing, each starting further on', () => {
    for (const row of [STAGES, PARTY_STAGES, TIFFIN_STAGES]) {
      expect(row[0].at).toBe(0);
      for (let i = 1; i < row.length; i++) expect(row[i].at).toBeGreaterThan(row[i - 1].at);
      expect(row.at(-1).at).toBeLessThan(1);
      for (const s of row) expect(s.words).toMatch(/^[A-Z]/);
    }
  });

  it('places a stage’s share within its own stretch of the bar', () => {
    expect(place(STAGES, 'fetch', 0)).toBe(0);
    const gate = STAGES.findIndex((s) => s.id === 'gate');
    expect(place(STAGES, 'gate', 0)).toBe(STAGES[gate].at);
    expect(place(STAGES, 'gate', 1)).toBeCloseTo(STAGES[gate + 1].at);
    expect(place(STAGES, 'gate', 0.5)).toBeGreaterThan(STAGES[gate].at);
    expect(place(STAGES, 'gate', 0.5)).toBeLessThan(STAGES[gate + 1].at);
    // (the last stage runs to the end; out of range and unknown are held)
    expect(place(STAGES, STAGES.at(-1).id, 1)).toBe(1);
    expect(place(STAGES, 'gate', 7)).toBeCloseTo(STAGES[gate + 1].at);
    expect(place(STAGES, 'gate', -1)).toBe(STAGES[gate].at);
    expect(place(STAGES, 'gate', Number.NaN)).toBe(STAGES[gate].at);
    expect(place(STAGES, 'nowhere', 0.5)).toBe(0);
  });

  it('reads the hook’s prepare progress as a share of its own step', () => {
    expect(fromPrepare(0, 'pictures')).toBe(0);
    expect(fromPrepare(0.35, 'pictures')).toBeCloseTo(1);
    expect(fromPrepare(0.35, 'shaders')).toBeCloseTo(0);
    expect(fromPrepare(0.8, 'shaders')).toBeCloseTo(1);
    expect(fromPrepare(0.9, 'first draw')).toBeCloseTo(0.5);
    expect(fromPrepare(0.5, 'load')).toBe(0);
  });

  it('says where the world is from the hook and the scene’s own word', () => {
    expect(worldAt({ status: 'idle' })).toEqual({ step: 'fetch', value: 0 });
    expect(worldAt({ status: 'loading', boot: { step: 'gate', value: 0.5 } }).step).toBe('gate');
    expect(worldAt({ status: 'preparing', boot: { step: 'assets', value: 1 }, progress: { step: 'shaders', value: 0.575 } })).toEqual({ step: 'shaders', value: place(STAGES, 'shaders', 0.5) });
    // (preparing, before its first word: the stretch's start)
    expect(worldAt({ status: 'preparing', boot: { step: 'assets', value: 1 }, progress: { step: 'load', value: 0 } }).step).toBe('pictures');
    expect(worldAt({ status: 'ready' }).value).toBeGreaterThan(0.97);
    expect(worldAt({ status: 'on' }).value).toBe(1);
    // (creeping while the module comes, never past its stretch)
    const crept = worldAt({ status: 'loading', waited: 60000 });
    expect(crept.step).toBe('fetch');
    expect(crept.value).toBeLessThan(STAGES[1].at);
    expect(crept.value).toBeGreaterThan(worldAt({ status: 'loading', waited: 500 }).value);
  });

  it('never lets the bar go back', () => {
    expect(rise(0.4, 0.2)).toBe(0.4);
    expect(rise(0.4, 0.6)).toBe(0.6);
    expect(rise(0.4, Number.NaN)).toBe(0.4);
    expect(rise(0.4, 3)).toBe(1);
  });

  it('names the stage the bar is in', () => {
    expect(stageOf(STAGES, 0).id).toBe('fetch');
    expect(stageOf(STAGES, 0.99).id).toBe(STAGES.at(-1).id);
    expect(stageOf(STAGES, place(STAGES, 'shaders', 0.2)).id).toBe('shaders');
  });

  it('draws the kolam a stroke at a time as the bar fills', () => {
    expect(kolamFills(5, 0)).toEqual([0, 0, 0, 0, 0]);
    expect(kolamFills(5, 1)).toEqual([1, 1, 1, 1, 1]);
    expect(kolamFills(4, 0.375)).toEqual([1, 0.5, 0, 0]);
    const f = kolamFills(6, 0.61);
    for (let i = 1; i < f.length; i++) expect(f[i]).toBeLessThanOrEqual(f[i - 1]);
  });

  it('gives the tips in a mouse’s words or a finger’s', () => {
    const mouse = tipsFor(false);
    const touch = tipsFor(true);
    expect(mouse.length).toBe(touch.length);
    expect(mouse.length).toBeGreaterThanOrEqual(6);
    expect(mouse.join(' ')).toMatch(/Scroll/);
    expect(mouse.join(' ')).toMatch(/Esc/);
    expect(mouse.join(' ')).toMatch(/To do/);
    expect(touch.join(' ')).toMatch(/Pinch/);
    expect(touch.join(' ')).not.toMatch(/\bEsc\b|Scroll|Click|\bpress\b/);
  });
});
