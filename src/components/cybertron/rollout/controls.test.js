import { describe, expect, it } from 'vitest';
import { readControls } from './controls';

const pad = (over = {}) => ({ lx: 0, ly: 0, a: false, b: false, x: false, y: false, rb: false, rt: false, start: false, left: false, right: false, ...over });

describe('Roll out’s hands', () => {
  it('asks for nothing when nothing is pressed, whatever is showing', () => {
    for (const phase of ['loading', 'ready', 'running', 'paused', 'won', 'lost']) {
      const c = readControls({ phase, pad: pad() });
      expect(Object.values(c).some(Boolean)).toBe(false);
    }
    expect(Object.values(readControls()).some(Boolean)).toBe(false);
  });

  it('steers by the keys, a stick or a d-pad, the keys first', () => {
    expect(readControls({ phase: 'running', keys: { right: true } }).steer).toBe(1);
    expect(readControls({ phase: 'running', keys: { left: true } }).steer).toBe(-1);
    expect(readControls({ phase: 'running', keys: { left: true, right: true } }).steer).toBe(0);
    expect(readControls({ phase: 'running', pad: pad({ lx: -0.4 }) }).steer).toBe(-0.4);
    expect(readControls({ phase: 'running', pad: pad({ right: true }) }).steer).toBe(1);
    expect(readControls({ phase: 'running', keys: { left: true }, pad: pad({ lx: 1 }) }).steer).toBe(-1);
  });

  it('leaves the steering to a finger while it drags', () => {
    expect(readControls({ phase: 'running', keys: { right: true }, pad: pad({ lx: 1 }), dragging: true }).steer).toBe(0);
  });

  it('boosts as a vehicle with the key, A or the right trigger held; as a robot A jumps once', () => {
    expect(readControls({ phase: 'running', mode: 'vehicle', keys: { boost: true } }).boost).toBe(true);
    expect(readControls({ phase: 'running', mode: 'vehicle', pad: pad({ a: true }) }).boost).toBe(true);
    expect(readControls({ phase: 'running', mode: 'vehicle', pad: pad({ rt: true }) }).boost).toBe(true);
    const held = readControls({ phase: 'running', mode: 'robot', pad: pad({ a: true }) });
    expect(held).toMatchObject({ boost: false, jump: false });
    expect(readControls({ phase: 'running', mode: 'robot', pad: pad({ a: true }), pressed: { a: true } }).jump).toBe(true);
    expect(readControls({ phase: 'running', mode: 'vehicle', pad: pad({ a: true }), pressed: { a: true } }).jump).toBe(false);
  });

  it('transforms on X, B, Y or RB, once a press', () => {
    for (const b of ['x', 'b', 'y', 'rb']) {
      expect(readControls({ phase: 'running', pad: pad({ [b]: true }), pressed: { [b]: true } }).transform).toBe(true);
      expect(readControls({ phase: 'running', pad: pad({ [b]: true }) }).transform).toBe(false);
    }
  });

  it('pauses on Start, and a paused run comes back on Start or A', () => {
    expect(readControls({ phase: 'running', pad: pad({ start: true }), pressed: { start: true } }).pause).toBe(true);
    expect(readControls({ phase: 'paused', pad: pad({ start: true }), pressed: { start: true } })).toMatchObject({ resume: true, pause: false });
    expect(readControls({ phase: 'paused', pad: pad({ a: true }), pressed: { a: true } }).resume).toBe(true);
    // (held from before the pause: not a press)
    expect(readControls({ phase: 'paused', pad: pad({ start: true }) }).resume).toBe(false);
    // and nothing drives a paused run
    expect(readControls({ phase: 'paused', keys: { right: true, boost: true }, pad: pad({ lx: 1, x: true }), pressed: { x: true } })).toMatchObject({ steer: 0, boost: false, transform: false });
  });

  it('rolls out from the garage and the end card on A or Start', () => {
    for (const phase of ['ready', 'won', 'lost']) {
      expect(readControls({ phase, pad: pad({ a: true }), pressed: { a: true } }).start).toBe(true);
      expect(readControls({ phase, pad: pad({ start: true }), pressed: { start: true } }).start).toBe(true);
      expect(readControls({ phase, pad: pad({ x: true }), pressed: { x: true } }).start).toBe(false);
    }
    expect(readControls({ phase: 'loading', pad: pad({ a: true }), pressed: { a: true } }).start).toBe(false);
  });
});
