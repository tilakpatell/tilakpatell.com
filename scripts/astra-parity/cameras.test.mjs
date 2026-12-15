import { describe, expect, it } from 'vitest';
import { CAMERAS, MODES, presetOf } from './cameras.mjs';

describe('the cameras Astra is shot from', () => {
  it('are named once each, at an address, and say what to look at', () => {
    expect(new Set(CAMERAS.map((c) => c.name)).size).toBe(CAMERAS.length);
    for (const c of CAMERAS) {
      expect(c.address).toMatch(/^u1:mw:\d+:\d+$/);
      expect(c.what.length).toBeGreaterThan(20);
    }
    expect(CAMERAS.some((c) => c.ground)).toBe(true);
  });
  it('leave out the mode that follows the frame rate', () => {
    expect(MODES).not.toContain('Auto');
  });
  it('take the page’s own arrival where they give none', () => {
    const arrival = { a: -0.64, b: 0.265, h: 16763 };
    expect(presetOf(CAMERAS[0], 6626, arrival)).toEqual({ a: -0.64, b: 0.265, h: 16763, heading: 0, look: 0, free: false });
  });
  it('stand at a height in the body’s own radii, and turn from the day side for the night', () => {
    const arrival = { a: 1, b: 0.2, h: 9999 };
    const limb = presetOf({ alt: 0.12, lon: null, lat: 0.1 }, 6000, arrival);
    expect(limb).toMatchObject({ a: 1, b: 0.1, h: 720 });
    const night = presetOf({ alt: 1.2, lon: Math.PI, lat: 0.1, turn: true }, 6000, arrival);
    expect(night.a).toBeCloseTo(1 + Math.PI);
    expect(night.h).toBeCloseTo(7200);
  });
});
