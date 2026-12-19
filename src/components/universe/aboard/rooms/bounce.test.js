import { describe, expect, it } from 'vitest';
import { BOUNCE, bounceOf } from './bounce';

describe('a lamp’s bounce off its floor', () => {
  const lamp = { at: [1, 2.2, -3], colour: [1, 0.8, 0.6], power: 2, reach: 3 };

  it('stands just over the floor under its lamp', () => {
    const b = bounceOf(lamp, { floor: 0, albedo: [0.4, 0.4, 0.4] });
    expect(b.at[0]).toBe(1);
    expect(b.at[2]).toBe(-3);
    expect(b.at[1]).toBeCloseTo(BOUNCE.lift);
    expect(b.at[1]).toBeLessThan(lamp.at[1]);
  });

  it('is never stronger than its lamp, and dimmer off a darker floor', () => {
    const pale = bounceOf(lamp, { albedo: [0.6, 0.6, 0.6] });
    const dark = bounceOf(lamp, { albedo: [0.1, 0.1, 0.1] });
    expect(pale.power).toBeLessThan(lamp.power);
    expect(dark.power).toBeLessThan(pale.power);
    expect(pale.reach).toBeLessThan(lamp.reach);
  });

  it('takes the floor’s colour: a warm carpet sends back warmer than the lamp', () => {
    const b = bounceOf({ ...lamp, colour: [1, 1, 1] }, { albedo: [0.4, 0.25, 0.15] });
    expect(Math.max(...b.colour)).toBeCloseTo(1);
    expect(b.colour[0]).toBeGreaterThan(b.colour[1]);
    expect(b.colour[1]).toBeGreaterThan(b.colour[2]);
  });

  it('stays under a low lamp', () => {
    const b = bounceOf({ ...lamp, at: [0, 0.3, 0] }, { floor: 0, albedo: [0.3, 0.3, 0.3] });
    expect(b.at[1]).toBeLessThanOrEqual(0.15);
  });
});
