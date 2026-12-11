import { describe, expect, it } from 'vitest';
import { courtyardPad, createMusicPadGate, musicAudioStatus } from './pad';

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

describe('music controller focus handoff', () => {
  it('keeps buttons and sticks held during a dialog or blur out of the courtyard until released', () => {
    const gate = createMusicPadGate();
    const held = { a: true, x: true, lx: 0.8, ry: -0.6 };
    expect(gate(held, true)).toBeNull();
    expect(gate(held, false)).toMatchObject({ a: false, x: false, lx: 0, ry: 0 });
    gate({ a: false, x: false, lx: 0, ry: 0 }, false);
    expect(gate(held, false)).toMatchObject(held);
    gate(held, true);
    expect(gate(null, false)).toBeNull();
    expect(gate(held, false)).toMatchObject(held);
  });
  it('requires release if the browser hides pads while unfocused', () => {
    const gate = createMusicPadGate();
    gate(null, true);
    expect(gate({ a: true, ly: -1 }, false)).toMatchObject({ a: false, ly: 0 });
    gate({ a: false, ly: 0 }, false);
    expect(gate({ a: true, ly: -1 }, false)).toMatchObject({ a: true, ly: -1 });
  });
});

describe('controller audio readiness', () => {
  it('never starts a controller note in an unavailable or suspended context', () => {
    expect(musicAudioStatus(null)).toBe('unavailable');
    expect(musicAudioStatus({ state: 'suspended' })).toBe('waiting');
    expect(musicAudioStatus({ state: 'interrupted' })).toBe('waiting');
    expect(musicAudioStatus({ state: 'running' })).toBe('ready');
  });
});
