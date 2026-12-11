import { describe, expect, it } from 'vitest';
import { createInsidePadGate } from './pad';

describe('the station controller gate', () => {
  it('holds a menu press and stick until they return to rest', () => {
    const gate = createInsidePadGate();
    const held = { pad: { a: true, rt: true, rtv: 1, lx: 0.5, ly: 0 }, tapped: { a: true, rt: true } };
    expect(gate(held, true)).toMatchObject({ pad: null, tapped: {} });
    expect(gate(held, false)).toMatchObject({ pad: { a: false, rt: false, rtv: 0, lx: 0 }, tapped: {} });
    gate({ pad: { a: false, rt: false, rtv: 0, lx: 0, ly: 0 }, tapped: {} }, false);
    expect(gate(held, false)).toMatchObject(held);
  });

  it('clears its held controls on disconnect', () => {
    const gate = createInsidePadGate();
    gate({ pad: { x: true }, tapped: { x: true } }, true);
    gate({ pad: null, tapped: {} }, false);
    expect(gate({ pad: { x: true }, tapped: { x: true } }, false)).toMatchObject({ pad: { x: true }, tapped: { x: true } });
  });
});
