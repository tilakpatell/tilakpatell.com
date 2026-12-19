import { describe, expect, it } from 'vitest';
import { CURSOR_AIM, cursorSteer } from './cursorAim';

describe('cursorSteer', () => {
  it('leaves the viewport centre deadzone completely inert', () => {
    const w = 1000;
    const h = 800;
    expect(cursorSteer(500, 400, w, h)).toEqual({ turn: 0, climb: 0, roll: 0, active: false });
    // exactly on the 6.5% radial deadzone edge (0.065 * 800 = 52 px)
    expect(cursorSteer(500 + 52, 400, w, h)).toEqual({ turn: 0, climb: 0, roll: 0, active: false });
    expect(cursorSteer(500, 400 - 50, w, h)).toEqual({ turn: 0, climb: 0, roll: 0, active: false });
  });

  it('applies the 1.65 power curve from deadzone to outer 40% radius and clamps beyond', () => {
    const s = 1000;
    const dead = s * CURSOR_AIM.deadzone;
    const outer = s * CURSOR_AIM.outer;
    const mid = dead + (outer - dead) * 0.5;
    const res = cursorSteer(500 + mid, 500, s, s);
    expect(res.active).toBe(true);
    expect(res.turn).toBeCloseTo(0.5 ** 1.65, 6);
    expect(res.climb).toBeCloseTo(0, 6);
    expect(res.roll).toBeCloseTo(res.turn * 0.42, 6);

    const edge = cursorSteer(500 + outer + 200, 500, s, s);
    expect(edge.turn).toBeCloseTo(1, 6);
    expect(edge.roll).toBeCloseTo(0.42, 6);
  });

  it('maps up to positive climb unless inverted, and banks right when turning right', () => {
    const up = cursorSteer(500, 200, 1000, 1000);
    expect(up.active).toBe(true);
    expect(up.climb).toBeGreaterThan(0);
    expect(up.turn).toBeCloseTo(0, 6);

    const inv = cursorSteer(500, 200, 1000, 1000, { invert: true });
    expect(inv.climb).toBeCloseTo(-up.climb, 6);

    const left = cursorSteer(200, 500, 1000, 1000);
    expect(left.turn).toBeLessThan(0);
    expect(left.roll).toBeCloseTo(left.turn * 0.42, 6);
  });

  it('handles zero dimensions and non-finite inputs safely', () => {
    expect(cursorSteer(10, 10, 0, 800)).toEqual({ turn: 0, climb: 0, roll: 0, active: false });
    expect(cursorSteer(NaN, 10, 800, 800)).toEqual({ turn: 0, climb: 0, roll: 0, active: false });
    expect(cursorSteer(100, 100, 800, 800, { cx: NaN, cy: 400 })).toEqual({ turn: 0, climb: 0, roll: 0, active: false });
  });

  it('centres the deadzone and steering response on an explicit optical centre (cx, cy)', () => {
    // Open rect shifted down by a 68 px top bar and narrowed by a 300 px side panel
    const w = 900;
    const h = 732;
    const cx = w * 0.5;
    const cy = 68 + h * 0.5;
    expect(cursorSteer(cx, cy, w, h, { cx, cy })).toEqual({ turn: 0, climb: 0, roll: 0, active: false });
    expect(cursorSteer(cx, cy - 120, w, h, { cx, cy }).climb).toBeGreaterThan(0);
    expect(cursorSteer(cx, cy + 120, w, h, { cx, cy }).climb).toBeLessThan(0);
  });
});
