import { describe, expect, it } from 'vitest';
import { posix, win32 } from 'node:path';
import { DIAGNOSTIC, LANES, NATIVE, dirOf, isSettled, mayStart, owner, verdict, parseFrames, parseSize, plan, WATER_VIEWS, waterPlan, settleExpression, settleLimitMs, sizeLabel, usable } from './judge-run.mjs';

// what the browser would do with the expression: evaluate it with nothing in scope but `window`
const inPage = (expression, judge) => new Function('window', `return (${expression});`)({ judge });

describe('the judge’s run', () => {
  it('parseSize: reads WxH, and the default is the diagnostic size', () => {
    expect(parseSize('512x288')).toEqual({ width: 512, height: 288 });
    expect(parseSize('3840x2160')).toEqual({ width: 3840, height: 2160 });
    expect(parseSize('3840X2160')).toEqual({ width: 3840, height: 2160 });
    expect(parseSize(undefined)).toEqual(DIAGNOSTIC);
    expect(DIAGNOSTIC).toEqual({ width: 512, height: 288 });
    expect(NATIVE).toEqual({ width: 3840, height: 2160 });
  });

  it('parseSize: refuses what is not two whole numbers of pixels a canvas can be', () => {
    for (const bad of ['', '512', '512x', 'x288', '512x288x3', '512.5x288', '-512x288', '0x288', '512x0', '4k', '512 x 288', '99999x288', '8x8']) {
      expect(() => parseSize(bad), bad).toThrow(/--size/);
    }
  });

  it('parseFrames: a whole number of frames, at least one', () => {
    expect(parseFrames('3')).toBe(3);
    expect(parseFrames(undefined)).toBe(3);
    for (const bad of ['0', '-1', '2.5', 'three', '']) expect(() => parseFrames(bad), bad).toThrow(/--frames/);
  });

  it('isSettled: only once the asked frames have been drawn since the camera was placed', () => {
    expect(isSettled({ frames: 10, terrain: true }, 10, false, 3)).toBe(false);
    expect(isSettled({ frames: 12, terrain: true }, 10, false, 3)).toBe(false);
    expect(isSettled({ frames: 13, terrain: true }, 10, false, 3)).toBe(true);
    expect(isSettled({ frames: 40, terrain: true }, 10, false, 3)).toBe(true);
  });

  it('isSettled: over the ground it waits for the terrain too, however many frames have passed', () => {
    expect(isSettled({ frames: 99, terrain: false }, 10, true, 3)).toBe(false);
    expect(isSettled({ frames: 99, terrain: true }, 10, true, 3)).toBe(true);
    expect(isSettled({ frames: 99, terrain: false }, 10, false, 3)).toBe(true); // from orbit the tiles are not waited for
    expect(isSettled({ frames: 11, terrain: true }, 10, true, 3)).toBe(false);
  });

  it('isSettled: a page that is not up, or a frame count that is not a number, is never settled', () => {
    expect(isSettled(undefined, 0, false, 3)).toBe(false);
    expect(isSettled({ frames: 50, terrain: true }, 10, false, NaN)).toBe(false);
    expect(isSettled({ frames: 50, terrain: true }, 10, false, undefined)).toBe(false);
  });

  // the fault of 2026-12-15: the wait named the driver's FRAMES inside the page, where it does not exist;
  // it threw, the wait was taken as over, and every shot was captured unsettled
  it('settleExpression: carries its frame count into the page, and needs nothing from the driver’s scope', () => {
    const e = settleExpression(10, true, 3);
    expect(e).not.toMatch(/FRAMES/);
    expect(inPage(e, { frames: 12, terrain: true })).toBe(false);
    expect(inPage(e, { frames: 13, terrain: false })).toBe(false);
    expect(inPage(e, { frames: 13, terrain: true })).toBe(true);
    expect(inPage(settleExpression(10, false, 5), { frames: 14, terrain: false })).toBe(false);
    expect(inPage(settleExpression(10, false, 5), { frames: 15, terrain: false })).toBe(true);
    expect(inPage(settleExpression(0, false, 1), undefined)).toBe(false);
  });

  it('settleExpression: refuses a frame count the page could never reach', () => {
    expect(() => settleExpression(10, true, NaN)).toThrow(/frames/);
    expect(() => settleExpression(10, true, 0)).toThrow(/frames/);
    expect(() => settleExpression(NaN, true, 3)).toThrow(/start/);
  });

  it('settleLimitMs: three minutes at the diagnostic size, longer in step with the pixels, never under', () => {
    expect(settleLimitMs(DIAGNOSTIC)).toBe(180000);
    expect(settleLimitMs({ width: 256, height: 144 })).toBe(180000);
    expect(settleLimitMs({ width: 1024, height: 576 })).toBe(720000);
    expect(settleLimitMs(NATIVE)).toBe(180000 * 56.25);
  });

  it('sizeLabel: only 3840 x 2160 or more is called native 4K; anything smaller is a diagnostic', () => {
    expect(sizeLabel(NATIVE)).toBe('native 4K, 3840 x 2160');
    expect(sizeLabel(DIAGNOSTIC)).toBe('diagnostic size, 512 x 288 (a measurement, not a proof frame)');
    expect(sizeLabel({ width: 1920, height: 1080 })).toMatch(/^diagnostic size, 1920 x 1080/);
    expect(sizeLabel([512, 288])).toMatch(/^diagnostic size, 512 x 288/);
    expect(sizeLabel(null)).toMatch(/^diagnostic size, 512 x 288/); // a record from before sizes were written
  });

  it('plan: a solid world gets 16 Ultra shots, 4 Low at noon and the shimmer triple, in that order', () => {
    const p = plan(false);
    expect(p).toHaveLength(23);
    expect(p.filter((s) => s.quality === 'ultra' && !s.name)).toHaveLength(16);
    expect(p.filter((s) => s.quality === 'low').map((s) => `${s.view}-${s.time}`)).toEqual(['orbit-noon', 'high-noon', 'low-noon', 'foot-noon']);
    const triple = p.slice(-3);
    expect(triple.map((s) => s.name)).toEqual(['shimmer-a', 'shimmer-still', 'shimmer-moved']);
    for (const s of triple) expect(s).toMatchObject({ quality: 'ultra', view: 'low', time: 'noon' });
    // the still recapture keeps shimmer-a's camera (it is not placed again); only the third turns
    expect(triple[0].again).toBeUndefined();
    expect(triple[0].heading).toBeUndefined();
    expect(triple[1].again).toBe(true);
    expect(triple[1].heading).toBeUndefined();
    expect(triple[2].again).toBeUndefined();
    expect(triple[2].heading).toBeGreaterThan(0);
  });

  it('plan: a giant has no ground, so orbit and high alone and no shimmer', () => {
    const p = plan(true);
    expect(p).toHaveLength(10);
    expect(new Set(p.map((s) => s.view))).toEqual(new Set(['orbit', 'high']));
    expect(p.some((s) => s.name)).toBe(false);
  });

  it('waterPlan: the sea from orbit, at 1 km, at 20 m and on the beach, at noon on Ultra and Low, and dusk on Ultra from the sea and the beach', () => {
    const p = waterPlan();
    expect(WATER_VIEWS).toEqual(['orbit', 'coast-1km', 'sea-20m', 'beach']);
    expect(p.filter((s) => s.time === 'noon').map((s) => `${s.quality}-${s.view}`)).toEqual([
      ...WATER_VIEWS.map((v) => `ultra-${v}`),
      ...WATER_VIEWS.map((v) => `low-${v}`),
    ]);
    expect(p.filter((s) => s.time === 'dusk').map((s) => `${s.quality}-${s.view}`)).toEqual(['ultra-sea-20m', 'ultra-beach']);
    expect(new Set(p.map((s) => `${s.quality}-${s.view}-${s.time}`)).size).toBe(p.length);
  });

  it('dirOf: a relative folder is under the root, an absolute one is kept as given (never doubled, as on the desktop’s Windows runner)', () => {
    expect(dirOf('/repo', 'lab/x', posix)).toBe('/repo/lab/x');
    expect(dirOf('/repo', '/elsewhere/runs/before', posix)).toBe('/elsewhere/runs/before');
    expect(dirOf('C:\\work\\subject', 'C:\\work\\subject\\lab\\runs', win32)).toBe('C:\\work\\subject\\lab\\runs');
    expect(dirOf('C:\\work\\subject', 'lab\\runs', win32)).toBe('C:\\work\\subject\\lab\\runs');
  });

  it('usable: a shot that was not captured, or was captured before it settled, is not measured', () => {
    expect(usable({ ok: true, settled: true })).toBe(true);
    expect(usable({ ok: true })).toBe(true); // a record from before the settle was written
    expect(usable({ ok: true, settled: false })).toBe(false);
    expect(usable({ ok: false, settled: true })).toBe(false);
  });

  it('owner: every fault goes to one of the six lanes', () => {
    for (const measure of ['colour', 'aerial', 'holes', 'silhouette', 'scale', 'shimmer', 'clipping', 'banding', 'repetition', 'straight', 'low-vs-ultra'])
      for (const view of ['orbit', 'high', 'low', 'foot'])
        for (const type of ['temperate', 'forest', 'jungle', 'grassland', 'desert', 'tundra', 'ice', 'ocean', 'mountain', 'volcanic', 'barren', 'gas giant'])
          for (const air of [true, false]) expect(Object.keys(LANES), `${measure} ${view} ${type}`).toContain(owner(measure, view, type, air));
  });

  it('owner: washed-out colour through kilometres of air is the air’s; on foot it is the ground’s or its cover’s', () => {
    expect(owner('colour', 'high', 'forest')).toBe('clouds-air');
    expect(owner('colour', 'low', 'ice')).toBe('clouds-air');
    expect(owner('colour', 'orbit', 'desert')).toBe('clouds-air');
    expect(owner('colour', 'foot', 'forest')).toBe('cover');
    expect(owner('colour', 'foot', 'desert')).toBe('ground');
    expect(owner('colour', 'low', 'barren', false)).toBe('ground'); // no air to blame
    expect(owner('colour', 'high', 'ocean')).toBe('sea');
    expect(owner('colour', 'foot', 'volcanic')).toBe('lava');
    expect(owner('colour', 'orbit', 'gas giant')).toBe('clouds-air');
  });

  it('owner: silhouettes, scale and a forest’s shimmer are the cover’s; holes and bare ground’s shimmer the ground’s', () => {
    expect(owner('silhouette', 'foot', 'forest')).toBe('cover');
    expect(owner('scale', 'foot', 'forest')).toBe('cover');
    expect(owner('shimmer', 'low', 'jungle')).toBe('cover');
    expect(owner('shimmer', 'low', 'desert')).toBe('ground');
    expect(owner('holes', 'low', 'forest')).toBe('ground');
    expect(owner('aerial', 'low', 'desert')).toBe('clouds-air');
    expect(owner('low-vs-ultra', 'foot', 'forest')).toBe('cover');
    expect(owner('low-vs-ultra', 'high', 'forest')).toBe('clouds-air');
  });

  it('verdict: the switch may flip only when every world was measured whole and nothing is high', () => {
    const worlds = ['a', 'b', 'c'];
    const all = worlds.map((id) => ({ id, planned: 23, usable: 23 }));
    expect(verdict(worlds, all, [{ severity: 'medium' }])).toMatchObject({ complete: true, high: 0, switchMayFlip: true, notMeasured: [], part: [] });
    const high = verdict(worlds, all, [{ severity: 'high' }, { severity: 'medium' }]);
    expect(high).toMatchObject({ complete: true, high: 1, switchMayFlip: false });
    expect(high.why).toBe('1 high fault');
    const partial = verdict(worlds, all.slice(0, 2), []);
    expect(partial).toMatchObject({ complete: false, switchMayFlip: false, measured: ['a', 'b'], notMeasured: ['c'] });
    expect(partial.why).toMatch(/partial: 2 of 3/);
    // a world with a shot missing or unsettled is not measured whole
    const short = verdict(worlds, [...all.slice(0, 2), { id: 'c', planned: 23, usable: 22 }], []);
    expect(short).toMatchObject({ complete: false, switchMayFlip: false, part: ['c'] });
    expect(verdict([], [], [])).toMatchObject({ complete: false, switchMayFlip: false });
  });
  it('starts no world past its minutes, and no budget is no limit', () => {
    expect(mayStart(0, 35 * 60000, 36)).toBe(true);
    expect(mayStart(0, 36 * 60000, 36)).toBe(false);
    expect(mayStart(0, 10 ** 9, undefined)).toBe(true);
    expect(mayStart(0, 10 ** 9, '0')).toBe(true);
    expect(() => mayStart(0, 0, 'soon')).toThrow(/--minutes/);
  });
});
