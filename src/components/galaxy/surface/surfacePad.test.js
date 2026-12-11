import { describe, expect, it } from 'vitest';
import { createSurfacePadGate, surfacePad } from './surfacePad';

describe('surface controller', () => {
  it('maps the sticks and contextual action to movement and talk/use', () => {
    expect(surfacePad({ lx: 0.6, ly: -0.5, rx: 0.4, ry: -0.3, x: true }, null)).toMatchObject({ x: 0.6, y: 0.5, lookX: 0.4, lookY: -0.3, act: true });
    expect(surfacePad({ x: true }, { x: true }).act).toBe(false);
  });
  it('sends holds and releases separately and clears on disconnect', () => {
    expect(surfacePad({ rt: true, lt: true, rb: true, l3: true }, null)).toMatchObject({ fire: true, block: true, powerHeld: true, run: true, fireDown: true });
    expect(surfacePad(null, { rt: true, down: true })).toMatchObject({ fire: false, fireUp: true, emoteUp: true, x: 0, y: 0 });
  });
  it('requires sticks and buttons used in a panel to return to rest', () => {
    const gate = createSurfacePadGate();
    const held = { lx: 0.7, ry: -0.5, rt: true, x: true };
    expect(gate(held, true)).toBeNull();
    expect(gate(held, false)).toMatchObject({ lx: 0, ry: 0, rt: false, x: false });
    gate({ lx: 0, ry: 0, rt: false, x: false }, false);
    expect(gate(held, false)).toMatchObject(held);
    gate(held, true);
    expect(gate(null, false)).toBeNull();
    expect(gate(held, false)).toMatchObject(held);
  });
});
