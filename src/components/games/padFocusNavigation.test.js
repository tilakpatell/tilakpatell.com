import { describe, expect, it } from 'vitest';
import { navDirection, nextFocus } from './padFocusNavigation';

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
