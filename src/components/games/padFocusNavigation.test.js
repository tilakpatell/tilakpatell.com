import { describe, expect, it } from 'vitest';
import { createPadNavigationState, navDirection, nextFocus } from './padFocusNavigation';

const box = (x, y) => ({ left: x, right: x + 10, top: y, bottom: y + 10 });
describe('controller focus navigation', () => {
  it('finds a neighbour in the chosen direction, preferring the same row', () => {
    const boxes = [box(0, 0), box(50, 0), box(20, 60), box(0, 50)];
    expect(nextFocus(boxes, 0, 'right')).toBe(1);
    expect(nextFocus(boxes, 0, 'down')).toBe(3);
    expect(nextFocus(boxes, 0, 'up')).toBe(-1);
    expect(nextFocus(boxes, -1, 'down')).toBe(0);
    expect(nextFocus([], -1, 'down')).toBe(-1);
  });
  it('accepts D-pad and intentional stick movement without drift', () => {
    expect(navDirection({ lx: 0.5, ly: 0.1 })).toBeNull();
    expect(navDirection({ lx: -0.8, ly: 0.2 })).toBe('left');
    expect(navDirection({ up: true, lx: 1 })).toBe('up');
    expect(navDirection(null)).toBeNull();
  });
});

describe('controller UI ownership', () => {
  it('waits for held buttons and sticks to return to rest on entry, dialog change and focus loss', () => {
    const read = createPadNavigationState();
    const page = {}, dialog = {};
    const held = { index: 0, a: true, lx: 1, ry: 1 };
    expect(read(held, page, 0)).toMatchObject({ pressed: {}, move: false, scroll: 0 });
    expect(read(held, page, 50)).toMatchObject({ pressed: {}, move: false, scroll: 0 });
    read({ index: 0 }, page, 100);
    expect(read(held, page, 150)).toMatchObject({ pressed: { a: true }, direction: 'right', move: true, scroll: 1 });
    expect(read(held, dialog, 200)).toMatchObject({ pressed: {}, move: false, scroll: 0 });
    read(null, null, 250);
    expect(read(held, page, 300)).toMatchObject({ pressed: {}, move: false, scroll: 0 });
    read({ index: 0 }, page, 350);
    expect(read(held, page, 400)).toMatchObject({ pressed: { a: true }, direction: 'right', move: true, scroll: 1 });
  });

  it('repeats a deliberate direction on a timer, without repeating the confirm button', () => {
    const read = createPadNavigationState();
    const page = {};
    read({ index: 0 }, page, 0);
    expect(read({ index: 0, down: true, a: true }, page, 10)).toMatchObject({ pressed: { down: true, a: true }, move: true });
    expect(read({ index: 0, down: true, a: true }, page, 389)).toMatchObject({ pressed: {}, move: false });
    expect(read({ index: 0, down: true, a: true }, page, 390)).toMatchObject({ pressed: {}, move: true });
    expect(read({ index: 0, down: true, a: true }, page, 530)).toMatchObject({ pressed: {}, move: true });
  });
});
