import { describe, expect, it } from 'vitest';
import { LEAVE_HOLD, createGunnerHands, gunnerPad, layKeys } from './gunnerHands';

const pad = (over = {}) => ({ axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), ...over });
const press = (p, i, value = 1) => {
  p.buttons[i] = { pressed: value > 0.5, value };
  return p;
};

describe('the laying keys', () => {
  it('are the arrows and W A S D, each pair as one stick', () => {
    expect(layKeys(new Set())).toEqual({ turn: 0, climb: 0 });
    expect(layKeys(new Set(['arrowright']))).toEqual({ turn: 1, climb: 0 });
    expect(layKeys(new Set(['a']))).toEqual({ turn: -1, climb: 0 });
    expect(layKeys(new Set(['w', 'arrowup']))).toEqual({ turn: 0, climb: 1 });
    expect(layKeys(new Set(['s', 'w']))).toEqual({ turn: 0, climb: 0 });
  });
});

describe('the pad at the guns', () => {
  it('aims with the right stick through padShape.js’s dead zone', () => {
    expect(gunnerPad(pad({ axes: [0, 0, 0.1, -0.15] }), null).aim).toEqual({ x: 0, y: 0 });
    const on = gunnerPad(pad({ axes: [0, 0, 1, -1] }), null).aim;
    expect(on.x).toBeCloseTo(1, 9);
    expect(on.y).toBeCloseTo(-1, 9);
  });

  it('fires on RT and holds the sight on LT past their threshold', () => {
    const p = press(press(pad(), 7, 0.8), 6, 0.9);
    expect(gunnerPad(p, null)).toMatchObject({ fire: true, zoom: true });
    expect(gunnerPad(press(pad(), 7, 0.3), null).fire).toBe(false);
  });

  it('picks on RB, swaps on Y and backs out on Start, each on its press', () => {
    const before = pad();
    const now = press(press(press(pad(), 5), 3), 9);
    expect(gunnerPad(now, before)).toMatchObject({ pick: true, swap: true, out: true });
    expect(gunnerPad(now, now)).toMatchObject({ pick: false, swap: false, out: false });
  });

  it('never leaves on B (it was read while held, so a B carried in left at once)', () => {
    const r = gunnerPad(press(pad(), 1), pad());
    expect(r.out).toBe(false);
    expect(r.leave).toBe(false);
  });

  it('reads X held, for the hold to leave', () => {
    expect(gunnerPad(press(pad(), 2), null).leave).toBe(true);
    expect(gunnerPad(null, null)).toEqual({ aim: { x: 0, y: 0 }, fire: false, zoom: false, pick: false, swap: false, out: false, leave: false });
  });
});

describe('the hold to leave', () => {
  it('leaves once, after LEAVE_HOLD seconds held, and starts again when let go', () => {
    const h = createGunnerHands();
    expect(h.leaving(true, LEAVE_HOLD / 2)).toBe(false);
    expect(h.leaving(true, LEAVE_HOLD / 2 + 0.01)).toBe(true);
    expect(h.leaving(true, 1)).toBe(false);
    expect(h.leaving(false, 0.1)).toBe(false);
    expect(h.leaving(true, LEAVE_HOLD - 0.01)).toBe(false);
    expect(h.leaving(true, 0.02)).toBe(true);
  });

  it('eases the laying keys in, as the nose’s fine aim does', () => {
    const h = createGunnerHands();
    const first = h.lay(new Set(['arrowright']), 1 / 60);
    expect(first.turn).toBeGreaterThan(0);
    expect(first.turn).toBeLessThan(0.5);
    let late = first;
    for (let i = 0; i < 60; i++) late = h.lay(new Set(['arrowright']), 1 / 60);
    expect(late.turn).toBeCloseTo(1, 6);
    expect(h.lay(new Set(), 1 / 60)).toEqual({ turn: 0, climb: 0 });
  });
});
