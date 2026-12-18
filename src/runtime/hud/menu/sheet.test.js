import { describe, expect, it } from 'vitest';
import { SHEET_W, openSheet, sheetWidth, sideOf } from './sheet.js';

describe('a sheet at a side (§5, A24)', () => {
  it('lets a newer sheet replace the one up', () => {
    expect(openSheet(null, 'todo')).toBe('todo');
    expect(openSheet('todo', 'guide')).toBe('guide');
    expect(openSheet('guide', null)).toBe(null);
  });

  it('stands at the right unless the thing it is about is there', () => {
    expect(sideOf()).toBe('right');
    expect(sideOf({ about: 0.8 })).toBe('left');
    expect(sideOf({ about: 0.3 })).toBe('right');
  });

  it('is up to 560 u wide, and never more than a third of the screen, which wins over its 420 u', () => {
    expect(SHEET_W).toEqual({ min: 420, max: 560 });
    expect(sheetWidth(1920)).toBe(560);
    expect(sheetWidth(1180)).toBe(393);
    expect(sheetWidth(1920, 1.25)).toBe(512);
    expect(sheetWidth(1500)).toBe(500);
  });
});
