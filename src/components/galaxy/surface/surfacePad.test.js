import { describe, expect, it } from 'vitest';
import { createSurfacePadGate, surfacePad } from './surfacePad';

describe('surface controller', () => {
  it('opens all social choices on Y only when a talk target owns the prompt', () => {
    expect(surfacePad({ y: true }, null, { social: true })).toMatchObject({ social: true, swap: false, act: false, fire: false, block: false });
    expect(surfacePad({ y: true }, { y: true }, { social: true }).social).toBe(false);
    expect(surfacePad({ y: true }, null)).toMatchObject({ social: false, swap: true });
    expect(surfacePad({ x: true }, null, { social: true })).toMatchObject({ act: true, social: false });
    // A simultaneous combat input stays visible to the scene's attack gate.
    expect(surfacePad({ y: true, rt: true }, null, { social: true })).toMatchObject({ social: true, fire: true, swap: false });
  });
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
  it('quarantines a confirm observed on close before the next world frame', () => {
    const gate = createSurfacePadGate();
    gate({ y: true }, true); // opening frame
    gate({ y: false, a: true, rt: true }, true); // dialog callback, between frames
    const usable = gate({ y: false, a: true, rt: true }, false);
    expect(surfacePad(usable, null)).toMatchObject({ jump: false, fire: false, fireDown: false });
    gate({ a: false, rt: false }, false);
    expect(surfacePad(gate({ a: true }, false), null).jump).toBe(true);
  });
});
