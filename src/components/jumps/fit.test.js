import { describe, expect, it } from 'vitest';
import { fitJump, refit } from './fit';

describe('a jump’s canvas, fitted to the window', () => {
  it('draws in the window’s CSS pixels, its backing surface at the device’s ratio', () => {
    expect(fitJump({ width: 1280, height: 800, ratio: 1 })).toEqual({ W: 1280, H: 800, aspect: 1.6, dpr: 1, w: 1280, h: 800 });
    expect(fitJump({ width: 1280, height: 800, ratio: 2, cap: 1.5 })).toEqual({ W: 1280, H: 800, aspect: 1.6, dpr: 1.5, w: 1920, h: 1200 });
  });

  it('is bounded by its cap, and never drawn at nothing', () => {
    const wide = fitJump({ width: 3840, height: 1600, ratio: 2, cap: Math.min(1, 960 / 3840) });
    expect(wide.dpr).toBe(0.25);
    expect([wide.w, wide.h]).toEqual([960, 400]);
    expect(fitJump({ width: 0, height: 0 })).toMatchObject({ W: 1, H: 1, w: 1, h: 1, aspect: 1 });
    expect(fitJump({ width: 800, height: 600, ratio: 0 }).dpr).toBe(1);
  });

  it('is fitted again for a new size, and not for the same one', () => {
    const was = fitJump({ width: 1280, height: 800, ratio: 2, cap: 1.5 });
    expect(refit(null, was)).toBe(true);
    expect(refit(was, fitJump({ width: 1280, height: 800, ratio: 2, cap: 1.5 }))).toBe(false);
    expect(refit(was, fitJump({ width: 1024, height: 800, ratio: 2, cap: 1.5 }))).toBe(true);
    expect(refit(was, fitJump({ width: 1280, height: 800, ratio: 1, cap: 1.5 }))).toBe(true);
  });
});
