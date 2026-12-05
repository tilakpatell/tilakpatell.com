import { describe, expect, it } from 'vitest';
import { BOOT, BOOT_ROW, loadShare, settled, shaderShare } from './boot';

describe('the Road’s boot', () => {
  it('fills the load’s share as the parts come in', () => {
    expect(loadShare(0, 4)).toBe(BOOT.load[0]);
    expect(loadShare(2, 4)).toBeCloseTo((BOOT.load[0] + BOOT.load[1]) / 2);
    expect(loadShare(4, 4)).toBe(BOOT.load[1]);
    // (nothing to wait for is done)
    expect(loadShare(0, 0)).toBe(BOOT.load[1]);
  });

  it('fills the shaders’ share as what was held lands, and never runs back past its start', () => {
    expect(shaderShare(10, 10)).toBe(BOOT.shaders[0]);
    expect(shaderShare(0, 10)).toBe(BOOT.shaders[1]);
    expect(shaderShare(0, 0)).toBe(BOOT.shaders[1]);
    expect(shaderShare(20, 10)).toBe(BOOT.shaders[0]);
    expect(shaderShare(NaN, 10)).toBe(BOOT.shaders[0]);
  });

  it('runs the bar on from the load to the shaders without a step back', () => {
    expect(BOOT.load[1]).toBeLessThanOrEqual(BOOT.shaders[0]);
    expect(BOOT.shaders[1]).toBeLessThan(1);
  });

  it('lights the veil’s row where each part of the bar begins', () => {
    expect(BOOT_ROW.map((r) => r.at)).toEqual([BOOT.load[0], BOOT.shaders[0], BOOT.shaders[1]]);
  });

  it('flags a promise once it has settled, either way', async () => {
    const ok = settled(Promise.resolve(1));
    const bad = settled(Promise.reject(new Error('no figure')));
    const never = settled(new Promise(() => {}));
    expect(ok()).toBe(false);
    await new Promise((r) => setTimeout(r, 0));
    expect(ok()).toBe(true);
    expect(bad()).toBe(true);
    expect(never()).toBe(false);
  });
});
