import { describe, expect, it } from 'vitest';
import { createEarthPadGate } from './pad';

describe('Earth controller ownership', () => {
  it('keeps a held boost and stick out of flight after a dialog until released', () => {
    const gate = createEarthPadGate();
    const held = { pad: { a: true, lx: 0.8, rt: true }, tapped: { a: true, rt: true } };
    expect(gate(held, true).pad).toBeNull();
    expect(gate(held, false)).toMatchObject({ pad: { a: false, lx: 0, rt: false }, tapped: {} });
    gate({ pad: { a: false, lx: 0, rt: false }, tapped: {} }, false);
    expect(gate(held, false)).toMatchObject(held);
  });

  it('latches a partly pulled trigger, and clears on disconnect', () => {
    const gate = createEarthPadGate();
    gate({ pad: { rtv: 0.6 }, tapped: {} }, true);
    expect(gate({ pad: { rtv: 0.6 }, tapped: {} }, false).pad.rtv).toBe(0);
    gate({ pad: null, tapped: {} }, false);
    expect(gate({ pad: { rtv: 0.6 }, tapped: {} }, false).pad.rtv).toBe(0.6);
  });
});
