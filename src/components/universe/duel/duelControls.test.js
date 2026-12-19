import { describe, expect, it } from 'vitest';
import { HEAVY, HOLD_HEAVY, createStrike, duelControls } from './duelControls';

describe('your hands in a duel', () => {
  it('reads a tap as a light strike and a held press as a heavy one', () => {
    const s = createStrike();
    s.down(1);
    expect(s.up(1 + HEAVY / 2)).toBe('light');
    s.down(2);
    s.down(2.1); // (a second press while held changes nothing)
    expect(s.up(2 + HEAVY + 0.01)).toBe('heavy');
    expect(s.up(3)).toBeNull();
  });
  it('gives the one button’s heavy strike the moment the hold reaches it, once, and nothing as it lifts', () => {
    const s = createStrike();
    s.down(0);
    expect(s.held(HOLD_HEAVY / 2)).toBeNull();
    expect(s.held(HOLD_HEAVY)).toBe('heavy');
    expect(s.held(HOLD_HEAVY + 0.1)).toBeNull();
    expect(s.up(HOLD_HEAVY + 0.3)).toBeNull();
    // (and a fresh press starts over)
    s.down(5);
    expect(s.up(5.05)).toBe('light');
    expect(HOLD_HEAVY).toBeLessThan(0.3);
  });
  it('walks where the camera looks, never faster than full, and passes the rest through', () => {
    const fwd = duelControls({ move: 1, yaw: Math.PI / 2 });
    expect(fwd.wx).toBeCloseTo(1, 9);
    expect(fwd.wz).toBeCloseTo(0, 9);
    // (right, looking along +z, is −x: three's axes, as the fight is drawn)
    const right = duelControls({ strafe: 1 });
    expect(right.wx).toBeCloseTo(-1, 9);
    expect(right.wz).toBeCloseTo(0, 9);
    const diag = duelControls({ move: 1, strafe: 1 });
    expect(Math.hypot(diag.wx, diag.wz)).toBeCloseTo(1, 9);
    const c = duelControls({ strike: 'heavy', block: true, special: true, dodge: true, form: 3, run: 1 });
    expect(c).toMatchObject({ light: false, heavy: true, block: true, special: true, dodge: true, form: 3, run: true });
    expect(duelControls({ form: 9 }).form).toBe(-1);
  });
  it('carries the Force’s pull, slow and hold and the finisher, none of them unless pressed', () => {
    expect(duelControls({})).toMatchObject({ pull: false, slow: false, hold: false, finish: false });
    expect(duelControls({ pull: 1, slow: true, hold: true, finish: true })).toMatchObject({ pull: true, slow: true, hold: true, finish: true });
  });
});
