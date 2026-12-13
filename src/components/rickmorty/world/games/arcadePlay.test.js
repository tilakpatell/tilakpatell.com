import { describe, expect, it } from 'vitest';
import { heldMove, keyFor, padInput } from './arcadePlay';

describe('the canvas cabinets’ keys and controllers', () => {
  it('pauses, plays on and leaves as Plumbus Smash does, on both cabinets', () => {
    for (const game of ['cabinet1', 'cabinet3']) {
      expect(keyFor(game, 'play', 'Escape')).toBe('pause');
      expect(keyFor(game, 'paused', 'Escape')).toBe('leave');
      expect(keyFor(game, 'intro', 'Escape')).toBe('leave');
      expect(keyFor(game, 'play', 'p')).toBe('pause');
      expect(keyFor(game, 'paused', 'P')).toBe('play');
      expect(keyFor(game, 'won', 'Escape', true)).toBe('hold');
      expect(keyFor(game, 'lost', 'Escape')).toBe('leave');
      // (a key held down is no second press)
      expect(keyFor(game, 'play', 'Escape', false, true)).toBe('hold');
    }
  });

  it('serves Morty’s head on Space, Up, W or Enter, and only while playing', () => {
    for (const k of [' ', 'ArrowUp', 'w', 'Enter']) expect(keyFor('cabinet1', 'play', k)).toEqual({ launch: true });
    expect(keyFor('cabinet1', 'intro', ' ')).toBeNull();
    expect(keyFor('cabinet1', 'play', 'q')).toBeNull();
  });

  it('zaps a portal by its key, and nothing else', () => {
    expect(keyFor('cabinet3', 'play', '7')).toEqual({ zap: 0 });
    expect(keyFor('cabinet3', 'play', 'c')).toEqual({ zap: 8 });
    expect(keyFor('cabinet3', 'play', 'ArrowLeft')).toBeNull();
    expect(keyFor('cabinet3', 'paused', '5')).toBeNull();
    expect(keyFor('nope', 'play', '5')).toBeNull();
  });

  it('moves the cruiser by the keys held, and both together cancel', () => {
    expect(heldMove(new Set())).toBe(0);
    expect(heldMove(new Set(['ArrowLeft']))).toBe(-1);
    expect(heldMove(new Set(['d']))).toBe(1);
    expect(heldMove(new Set(['a', 'ArrowRight']))).toBe(0);
  });

  it('reads a controller for each game', () => {
    expect(padInput('cabinet1', null)).toEqual({ input: {}, cursor: 4 });
    expect(padInput('cabinet1', { lx: -0.5, left: false, right: false }, {})).toEqual({ input: { move: -0.5 }, cursor: 4 });
    expect(padInput('cabinet1', { lx: 0.3, left: false, right: true }, { a: true })).toEqual({ input: { move: 1, launch: true }, cursor: 4 });
    expect(padInput('cabinet3', {}, { up: true }, 4)).toEqual({ input: {}, cursor: 1 });
    expect(padInput('cabinet3', {}, { right: true, a: true }, 4)).toEqual({ input: { zap: 5 }, cursor: 5 });
    expect(padInput('nope', {}, { a: true }, 2)).toEqual({ input: {}, cursor: 2 });
  });
});
