import { afterEach, describe, expect, it, vi } from 'vitest';
import { edges, padFamily, readNavigationPad, readPad, setPagePadOwner, stirs } from './pad';

const pad = (o) => ({ connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: [], ...o });
const pads = (list) => vi.stubGlobal('navigator', { getGamepads: () => list });

afterEach(() => vi.unstubAllGlobals());

describe('the pad read each frame', () => {
  it('is the first connected pad with the standard mapping, before any other', () => {
    pads([null, pad({ mapping: '', axes: [0.9, 0, 0, 0] }), pad({ axes: [-0.9, 0, 0, 0] })]);
    expect(readPad().lx).toBeLessThan(0);
  });

  it('is the first connected pad when none has the standard mapping', () => {
    pads([pad({ connected: false }), pad({ mapping: '', axes: [0.9, 0, 0, 0] })]);
    expect(readPad().lx).toBeGreaterThan(0);
  });

  it('is null with no pad, an empty list, or the list refused', () => {
    pads([null, null]);
    expect(readPad()).toBeNull();
    pads(null);
    expect(readPad()).toBeNull();
    vi.stubGlobal('navigator', {
      getGamepads: () => {
        throw new Error('blocked');
      },
    });
    expect(readPad()).toBeNull();
  });

  it('is a new reading each time, so a world can keep the last one to find presses', () => {
    pads([pad({ buttons: [{ pressed: true }] })]);
    const a = readPad();
    const b = readPad();
    expect(b).not.toBe(a);
    expect(edges(b, a)).toEqual({});
  });

  it('reads the same physical controls on a standard PlayStation or Xbox pad', () => {
    const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
    for (const i of [0, 2, 6, 10, 11, 14]) buttons[i] = { pressed: true, value: 1 };
    for (const [id, family] of [['DualSense Wireless Controller', 'playstation'], ['Xbox Wireless Controller', 'xbox']]) {
      pads([pad({ id, index: 2, axes: [0.5, 0, 0, -0.5], buttons })]);
      expect(readPad()).toMatchObject({ family, mapping: 'standard', index: 2, a: true, x: true, lt: true, ltv: 1, l3: true, r3: true, left: true });
      expect(edges(readPad(), {})).toEqual({ a: true, x: true, lt: true, l3: true, r3: true, left: true });
    }
  });

  it('keeps gameplay neutral when browsing, including the press that returns to the world', () => {
    const device = pad({ id: 'Xbox One Controller', index: 0, buttons: [{ pressed: true }] });
    pads([device]);
    setPagePadOwner(true);
    expect(readPad()).toBeNull();
    expect(readNavigationPad().a).toBe(true);
    setPagePadOwner(false);
    expect(readPad()).toBeNull();
    device.buttons[0].pressed = false;
    expect(readPad().a).toBe(false);
    device.buttons[0].pressed = true;
    expect(readPad().a).toBe(true);
  });

  it('uses browser ids only as a hint for labels', () => {
    expect(padFamily('Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)')).toBe('playstation');
    expect(padFamily('045e-02ea-XInput Controller')).toBe('xbox');
    expect(padFamily('Wireless Controller')).toBe('generic');
  });

  it('keeps malformed axes and trigger values within their ranges', () => {
    const buttons = Array(8).fill(null);
    buttons[6] = { pressed: true };
    buttons[7] = { pressed: false, value: 2 };
    pads([pad({ axes: [NaN, Infinity, -2, 0.1], buttons })]);
    expect(readPad()).toMatchObject({ lx: 0, ly: 0, rx: -1, ry: 0, ltv: 1, rtv: 1 });
  });
});

describe('a pad’s first move', () => {
  const rest = { lx: 0, ly: 0, rx: 0, ry: 0, a: false, b: false, x: false, y: false };
  it('is a press or a push, and not a hold', () => {
    expect(stirs(null, {})).toBe(false);
    expect(stirs(rest, rest)).toBe(false);
    expect(stirs({ ...rest, x: true }, rest)).toBe(true);
    expect(stirs({ ...rest, a: true }, { ...rest, a: true })).toBe(false);
    expect(stirs({ ...rest, lx: 0.4 }, rest)).toBe(true);
    expect(stirs({ ...rest, ry: -0.3 }, rest)).toBe(true);
  });
});
