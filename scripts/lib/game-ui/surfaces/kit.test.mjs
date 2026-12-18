import { describe, expect, it } from 'vitest';
import { budget } from './kit.mjs';

const fine = { panels: 0, sizes: 3, colours: 3, tabs: 7, legend: 3, onPicture: 0, leastHit: 44, sheetShare: null };

describe('the kit surface’s budget (§3.11)', () => {
  it('holds a cover to no panel, seven tabs and a legend of four', () => {
    expect(budget('settings', fine, false)).toEqual([]);
    expect(budget('ship', { ...fine, panels: 1, tabs: 8, legend: 5 }, false)).toEqual(['panels 1 > 0', 'tabs 8 > 7', 'legend 5 > 4']);
  });

  it('holds a sheet at a side to one panel and a third of the width', () => {
    expect(budget('sheet', { ...fine, panels: 1, sheetShare: 0.333 }, false)).toEqual([]);
    expect(budget('sheet', { ...fine, panels: 2, sheetShare: 0.36 }, false)).toEqual(['panels 2 > 1', 'sheet share 0.36 > 0.334']);
  });

  it('holds three sizes and four colour roles on every screen but the board of parts', () => {
    expect(budget('dialog', { ...fine, panels: 1, sizes: 4, colours: 5 }, false)).toEqual(['sizes 4 > 3', 'colour roles 5 > 4']);
    expect(budget('parts', { ...fine, sizes: 4, colours: 5, tabs: 4 }, false)).toEqual([]);
  });

  it('by touch: every hit 44 px or more, at most 8 controls on the picture, no legend', () => {
    expect(budget('settings', { ...fine, legend: 0 }, true)).toEqual([]);
    expect(budget('settings', { ...fine, leastHit: 40, onPicture: 9, legend: 2 }, true)).toEqual(['least hit 40 < 44', 'controls on the picture 9 > 8', 'legend by touch 2 > 0']);
  });
});
