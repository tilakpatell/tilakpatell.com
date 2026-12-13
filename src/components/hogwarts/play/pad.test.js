import { describe, expect, it } from 'vitest';
import { createHogwartsPad, hogwartsPad } from './pad';

const snapshot = (pad, tapped = {}) => ({ pad, tapped, keys: new Set(), pressed: new Set(), pointer: { down: false, drag: null }, action: () => false });

describe('Hogwarts controller input', () => {
  it('moves and looks with the sticks, preserving analog values and frame time', () => {
    const s = hogwartsPad(snapshot({ lx: 0.5, ly: -0.75, rx: 0.4, ry: -0.2 }), 0.016);
    expect(s.stick).toEqual({ x: 0.5, y: -0.75 });
    expect(s.input.pointer.drag.dx).toBeCloseTo(4);
    expect(s.input.pointer.drag.dy).toBeCloseTo(-2);
  });

  it('turns one press into the existing actions and keeps holds until release', () => {
    const now = { a: true, lt: true, rt: true, y: true, x: true, down: true, l3: true };
    const s = hogwartsPad(snapshot(now, { a: true, rt: true, l3: true, rb: true }), 0.016);
    expect(s.input.pressed).toEqual(new Set(['KeyE', 'KeyF', 'KeyV']));
    expect(s.input.keys.has('KeyF')).toBe(true);
    expect(s.input.action('act')).toBe(true);
    expect(s.input.action('run')).toBe(true);
    expect(s.input.action('rise')).toBe(true);
    expect(s.input.action('sink')).toBe(true);
    expect(s.next).toBe(true);
    expect(hogwartsPad(snapshot(now), 0.016).input.pressed.size).toBe(0);
    expect(hogwartsPad(snapshot({}), 0.016).input.keys.has('KeyF')).toBe(false);
  });

  it('leaves the world untouched when a dialog owns the controller', () => {
    const original = snapshot({ a: true, lx: 1 }, { a: true, rb: true });
    const s = hogwartsPad(original, 0.016, true);
    expect(s.input).not.toBe(original);
    expect(s.stick).toBe(null);
    expect(s.next).toBe(false);
    expect(s.input.pressed.size).toBe(0);
  });

  it('waits for buttons and sticks to return to rest after a dialog', () => {
    const sample = createHogwartsPad();
    const held = snapshot({ a: true, rt: true, lx: 0.8, rx: 0.5 }, { a: true, rt: true });
    sample(held, 0.016, true);
    let s = sample(held, 0.016);
    expect(s.input.pressed.size).toBe(0);
    expect(s.input.action('act')).toBe(false);
    expect(s.stick).toEqual({ x: 0, y: 0 });
    expect(s.input.pointer.drag).toBe(null);
    sample(snapshot({ a: false, rt: false, lx: 0, ly: 0, rx: 0, ry: 0 }), 0.016);
    s = sample(held, 0.016);
    expect(s.input.pressed.has('KeyE')).toBe(true);
    expect(s.input.action('act')).toBe(true);
    expect(s.stick.x).toBe(0.8);
    expect(s.input.pointer.drag.dx).toBeGreaterThan(0);
  });

  it('preserves keyboard actions and pointer drags when a controller is connected', () => {
    const original = snapshot({ rx: 0.5 });
    original.keys.add('KeyW');
    original.pressed.add('KeyW');
    original.action = (name) => name === 'forward';
    original.pointer.drag = { dx: 5, dy: 2 };
    const s = hogwartsPad(original, 0.016);
    expect(s.input.action('forward')).toBe(true);
    expect(s.input.pressed.has('KeyW')).toBe(true);
    expect(s.input.pointer.drag).toEqual({ dx: 10, dy: 2 });
    expect(original.pointer.drag).toEqual({ dx: 5, dy: 2 });
  });
});
