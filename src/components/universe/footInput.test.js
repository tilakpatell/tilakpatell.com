import { describe, expect, it } from 'vitest';
import { padPresses } from './controls';
import { FOOT_PRESSES, footInputOf } from './footInput';

const still = { lx: 0, ly: 0, rx: 0, ry: 0, a: false, b: false, x: false, y: false, lt: false, rt: false, ltv: 0, rtv: 0 };

describe('footInputOf', () => {
  it('reads nothing as standing still', () => {
    expect(footInputOf()).toEqual({ move: 0, turn: 0, strafe: 0, run: false, jump: false });
  });

  it('walks, turns and sidesteps by the keys', () => {
    expect(footInputOf({ keys: { up: true, right: true, strafeL: true, boost: true, jump: true } })).toEqual({ move: 1, turn: 1, strafe: -1, run: true, jump: true });
    expect(footInputOf({ keys: { down: true, left: true } })).toMatchObject({ move: -1, turn: -1 });
  });

  it('walks by the touch stick, pushed up, full at its reach', () => {
    const at = footInputOf({ stick: { on: true, dx: 30, dy: -60 }, stickMax: 60, run: true, jump: true });
    expect(at).toEqual({ move: 1, turn: 0.5, strafe: 0, run: true, jump: true });
    expect(footInputOf({ stick: { on: false, dx: 30, dy: -60 }, stickMax: 60 }).move).toBe(0);
  });

  it('walks by a controller: the left stick forward and sideways, the right stick turning', () => {
    expect(footInputOf({ pad: { ...still, ly: -0.8, lx: 0.5, rx: -0.25 } })).toEqual({ move: 0.8, turn: -0.25, strafe: 0.5, run: false, jump: false });
  });

  it('runs on the left trigger and jumps on A', () => {
    expect(footInputOf({ pad: { ...still, ltv: 0.6, a: true } })).toMatchObject({ run: true, jump: true });
    expect(footInputOf({ pad: { ...still, lt: true } }).run).toBe(true);
    expect(footInputOf({ pad: { ...still, ltv: 0.1 } }).run).toBe(false);
  });

  it('never goes past full with the keys and a stick together', () => {
    const both = footInputOf({ keys: { up: true, right: true }, pad: { ...still, ly: -1, rx: 1 } });
    expect(both.move).toBe(1);
    expect(both.turn).toBe(1);
  });
});

describe('FOOT_PRESSES', () => {
  it('gives X to what E does and Y to the view, on the press only', () => {
    const out = [];
    expect(padPresses({ ...still, x: true }, still, out, FOOT_PRESSES)).toEqual(['out']);
    expect(padPresses({ ...still, y: true }, { ...still, y: true }, out, FOOT_PRESSES)).toEqual([]);
    expect(padPresses({ ...still, y: true, a: true }, still, out, FOOT_PRESSES)).toEqual(['swap']);
  });

  it('gives B to the list of things to do, on the press only', () => {
    const out = [];
    expect(padPresses({ ...still, b: true }, still, out, FOOT_PRESSES)).toEqual(['todo']);
    expect(padPresses({ ...still, b: true }, { ...still, b: true }, out, FOOT_PRESSES)).toEqual([]);
  });
});
