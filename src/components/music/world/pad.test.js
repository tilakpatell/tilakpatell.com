import { describe, expect, it } from 'vitest';
import { courtyardPad } from './pad';

const pad = { lx: 0.5, ly: -1, rx: 0.25, ry: -0.5 };
const ready = { focused: true, covered: false, open: false, near: 'sitar' };
describe('music courtyard controller', () => {
  it('takes analogue sticks and a single contextual action', () => {
    expect(courtyardPad(pad, { x: true }, ready)).toEqual({ move: { x: 0.5, y: -1 }, lookX: 0.25, lookY: -0.5, action: 'instrument' });
    expect(courtyardPad(pad, { x: true }, { ...ready, near: null }).action).toBeNull();
    expect(courtyardPad(pad, { start: true }, ready).action).toBe('menu');
    expect(courtyardPad(pad, { b: true }, ready).action).toBe('leave');
  });
  it('stands aside without focus or behind a panel or dialog', () => {
    expect(courtyardPad(pad, { x: true }, { ...ready, focused: false })).toBeNull();
    expect(courtyardPad(pad, { x: true }, { ...ready, covered: true })).toBeNull();
    expect(courtyardPad(pad, { x: true }, { ...ready, open: true })).toBeNull();
    expect(courtyardPad(null, {}, ready)).toBeNull();
  });
});
