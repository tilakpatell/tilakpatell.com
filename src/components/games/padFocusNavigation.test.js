import { describe, expect, it } from 'vitest';
import { createPadNavigationState, navDirection, nextFocus, restartAt, tabStep, backOf } from './padFocusNavigation';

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

describe('controller focus in a menu: rows, grids and tabs', () => {
  const r = (x, y, w = 80, h = 30) => ({ left: x, right: x + w, top: y, bottom: y + h });
  // a row of four tabs, and under them a list of three rows, the second with a chip at its right
  const tabs = [r(0, 0), r(90, 0), r(180, 0), r(270, 0)];
  const all = [...tabs, r(0, 60, 300), r(0, 100, 220), r(230, 100, 70), r(0, 140, 300)];
  it('goes along a row of tabs, and round it at its ends', () => {
    expect(nextFocus(tabs, 0, 'right')).toBe(1);
    expect(nextFocus(tabs, 3, 'right')).toBe(0);
    expect(nextFocus(tabs, 0, 'left')).toBe(3);
  });
  it('goes down from the tabs into the content, a row at a time, and up from its top to the tabs', () => {
    expect(nextFocus(all, 1, 'down')).toBe(4);
    expect(nextFocus(all, 4, 'down')).toBe(5);
    expect(nextFocus(all, 5, 'down')).toBe(7);
    expect(nextFocus(all, 4, 'up')).toBe(0);
  });
  it('goes down to the next row’s chip on its right rather than past it to one in its column further down', () => {
    const rows = [r(0, 0, 120), r(400, 40, 60), r(0, 80, 120)];
    expect(nextFocus(rows, 0, 'down')).toBe(1);
    expect(nextFocus(rows, 1, 'down')).toBe(2);
    expect(nextFocus(rows, 2, 'up')).toBe(1);
  });
  it('goes from a row’s end to a column wholly beside it before going round the row', () => {
    const page = [r(0, 0), r(90, 0), r(180, 0), r(400, 40)];
    expect(nextFocus(page, 2, 'right')).toBe(3);
    expect(nextFocus(page, 3, 'left')).toBe(2);
    expect(nextFocus(page, 0, 'left')).toBe(2);
  });
  it('goes across a row to the chip beside it, never off the row to one nearer, and round to its first', () => {
    expect(nextFocus(all, 5, 'right')).toBe(6);
    expect(nextFocus(all, 6, 'right')).toBe(5);
  });
  it('walks a grid of two columns by rows and columns, and keeps to a ragged last row’s column', () => {
    const grid = [r(0, 0), r(100, 0), r(0, 40), r(100, 40), r(0, 80), r(100, 80)];
    expect(nextFocus(grid, 0, 'down')).toBe(2);
    expect(nextFocus(grid, 2, 'right')).toBe(3);
    expect(nextFocus(grid, 5, 'up')).toBe(3);
    const ragged = [r(0, 0), r(100, 0), r(200, 0), r(100, 40)];
    expect(nextFocus(ragged, 2, 'down')).toBe(3);
    expect(nextFocus(ragged, 3, 'up')).toBe(1);
  });
  it('takes one alone in its row to a column beside it, never far up and over, and counts one past the fold going down', () => {
    expect(nextFocus([r(0, 0), r(200, 50)], 0, 'right')).toBe(1);
    expect(nextFocus([r(0, 400, 300), r(320, 0)], 0, 'right')).toBe(-1);
    expect(nextFocus([r(0, 200, 900), r(600, 0)], 0, 'right')).toBe(-1); // (a tab up over a full-width row)
    expect(nextFocus([r(0, 0, 300), r(0, 40, 300)], 0, 'left')).toBe(-1);
    expect(nextFocus([r(0, 0), r(0, 40), r(0, 2000)], 1, 'down')).toBe(2);
    expect(nextFocus(all, 7, 'down')).toBe(-1);
  });
});

describe('the bumpers on a tabbed dialog, and focus fallen out of one', () => {
  it('steps the selected tab along, round the ends, with RB on and LB back', () => {
    expect(tabStep(7, 0, 1)).toBe(1);
    expect(tabStep(7, 6, 1)).toBe(0);
    expect(tabStep(7, 0, -1)).toBe(6);
    expect(tabStep(7, -1, 1)).toBe(0);
    expect(tabStep(7, -1, -1)).toBe(6);
    expect(tabStep(1, 0, 1)).toBe(-1);
    expect(tabStep(4, 1, 0)).toBe(-1);
  });
  it('backs out with B by the way back drawn last, the innermost, else by Escape (none)', () => {
    expect(backOf(['page’s overview', 'record’s back'])).toBe('record’s back');
    expect(backOf(['page’s overview'])).toBe('page’s overview');
    expect(backOf([])).toBeNull();
    expect(backOf(null)).toBeNull();
  });
  it('starts again from the tab panel’s first control, else the selected tab, else the first', () => {
    expect(restartAt({ panelFirst: 7, selectedTab: 2, count: 12 })).toBe(7);
    expect(restartAt({ selectedTab: 2, count: 12 })).toBe(2);
    expect(restartAt({ count: 12 })).toBe(0);
    expect(restartAt({})).toBe(-1);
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
