import { describe, expect, it } from 'vitest';
import { createFlightPadGate, flightPadUi } from './padGate';

describe('flight controller ownership', () => {
  it('opens and closes the right panel without taking input from another dialog', () => {
    expect(flightPadUi('pad-menu', {})).toBe('openMenu');
    expect(flightPadUi('pad-menu', { menu: true })).toBe('closeMenu');
    expect(flightPadUi('pad-map', {})).toBe('openMap');
    expect(flightPadUi('pad-map', { map: true })).toBe('closeMap');
    expect(flightPadUi('pad-menu', { map: true })).toBeNull();
    expect(flightPadUi('pad-map', { other: true })).toBeNull();
  });
  it('withholds gameplay under a panel and until its held buttons are released', () => {
    const gate = createFlightPadGate();
    const sample = (pad, tapped = {}) => ({ pad, tapped, keys: new Set() });
    expect(gate(sample({ x: true, rtv: 1, rt: true, lx: 0.7 }), true).pad).toBeNull();
    const held = gate(sample({ x: true, rtv: 1, rt: true, lx: 0.7 }, { x: true }), false);
    expect(held.pad).toMatchObject({ x: false, rt: false, rtv: 0, lx: 0 });
    expect(held.tapped.x).toBeFalsy();
    gate(sample({ x: false, rt: false, lx: 0 }), false);
    expect(gate(sample({ x: true, rt: true, rtv: 1, lx: 0.7 }, { x: true }), false)).toMatchObject({ pad: { x: true, rt: true, rtv: 1, lx: 0.7 }, tapped: { x: true } });
  });
});
