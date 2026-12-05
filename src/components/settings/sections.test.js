import { describe, expect, it } from 'vitest';
import { SECTIONS, pictureShown, sectionAt, startRow } from './sections.js';

describe('the settings panel’s sections', () => {
  it('come in the design’s order, General first, and keep the ids openSettings({ at }) knows', () => {
    expect(SECTIONS.map((s) => s.id)).toEqual(['general', 'graphics', 'picture', 'sound', 'controls', 'data', 'device']);
    for (const s of SECTIONS) expect(s.label, s.id).toMatch(/^[A-Z]/);
  });

  it('show the universe’s picture open where the universe is drawn, folded elsewhere', () => {
    expect(pictureShown('/universe')).toBe('open');
    expect(pictureShown('/')).toBe('open');
    expect(pictureShown('/universe/aws')).toBe('open');
    expect(pictureShown('/galaxy')).toBe('open');
    expect(pictureShown('/home')).toBe('folded');
    expect(pictureShown('/resume')).toBe('folded');
    expect(pictureShown('/worlds')).toBe('folded');
  });
});

describe('where the body is scrolled to', () => {
  const tops = [['general', 0], ['graphics', 400], ['sound', 900], ['device', 1200]];
  it('is the last section whose heading has reached the top', () => {
    expect(sectionAt(tops, { top: 0, height: 500, full: 1600 })).toBe('general');
    expect(sectionAt(tops, { top: 370, height: 500, full: 1600 })).toBe('general');
    expect(sectionAt(tops, { top: 384, height: 500, full: 1600 })).toBe('graphics');
    expect(sectionAt(tops, { top: 950, height: 500, full: 1600 })).toBe('sound');
  });
  it('is the last section at the very end, however short that section is', () => {
    expect(sectionAt(tops, { top: 1100, height: 500, full: 1600 })).toBe('device');
  });
  it('is nothing with no sections', () => {
    expect(sectionAt([], { top: 0, height: 500, full: 500 })).toBe(null);
  });
});

describe('“Open the site in”', () => {
  it('shows the kept pick', () => {
    expect(startRow({ start: 'home', phone: false })).toMatchObject({ shown: true, value: 'home' });
    expect(startRow({ start: 'universe', phone: false })).toMatchObject({ shown: true, value: 'universe' });
    expect(startRow({ start: 'universe', phone: false }).options).toEqual([['universe', 'Universe'], ['home', 'Classic site']]);
  });
  it('says the front door still asks when nothing is kept', () => {
    const row = startRow({ start: null, phone: false });
    expect(row.value).toBe(null);
    expect(row.hint).toMatch(/front door/);
  });
  it('is not offered on a phone, and says why', () => {
    const row = startRow({ start: 'universe', phone: true });
    expect(row.shown).toBe(false);
    expect(row.hint).toMatch(/bigger screen/);
  });
});
