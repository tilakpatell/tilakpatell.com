import { describe, expect, it } from 'vitest';
import { FALCON, DESTROYER, DENSITY, inShips, floorOf, volumeOf, holds, sheetSvg } from './size.mjs';

describe('inShips', () => {
  it('says a length in Falcons and in Star Destroyers, the hulls’ own rows', () => {
    expect(FALCON).toBe(34.75);
    expect(DESTROYER).toBe(1600);
    const s = inShips(1600);
    expect(s.falcons).toBeCloseTo(46.04, 2);
    expect(s.destroyers).toBe(1);
  });
});

describe('floorOf and volumeOf', () => {
  const rooms = [
    { id: 'bay', name: 'Hangar bay', w: 40, d: 28, h: 14 },
    { id: 'hall', name: 'Hall', w: 36, d: 20, h: 11, floors: [{ w: 36, d: 20, y: 0 }, { w: 5, d: 20, y: 4.4 }] },
  ];
  it('sums the floor a person can stand on, a deck of a room counted as its own floor', () => {
    const f = floorOf(rooms);
    expect(f.total).toBe(40 * 28 + 36 * 20 + 5 * 20);
    expect(f.largest).toEqual({ name: 'Hangar bay', area: 1120 });
  });
  it('sums the rooms’ volume, box by box', () => {
    expect(volumeOf(rooms)).toBe(40 * 28 * 14 + 36 * 20 * 11);
  });
});

describe('holds', () => {
  it('says how many people stand on a floor at a density, with its source', () => {
    expect(holds(1400, DENSITY.busy.m2)).toBe(1000);
    expect(DENSITY.busy.source).toMatch(/Fruin/);
    expect(DENSITY.free.m2).toBeGreaterThan(DENSITY.busy.m2);
  });
});

describe('sheetSvg', () => {
  const svg = sheetSvg({
    title: 'True size',
    panels: [
      { title: 'people to a hangar', max: 160, bars: [{ label: 'a person', metres: 1.8 }, { label: 'the Falcon', metres: 34.75 }] },
      { title: 'a hangar to a planet', max: 20000, bars: [{ label: 'a Star Destroyer', metres: 1600 }], outlines: [1000, 2500] },
    ],
  });
  it('draws one bar a thing, each labelled with its metres, linear in its panel', () => {
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toMatch(/a person — 1\.8 m/);
    expect(svg).toMatch(/the Falcon — 34\.75 m/);
    expect(svg).toMatch(/a Star Destroyer — 1,600 m/);
    const w = (label) => Number(svg.match(new RegExp(`data-thing="${label}" [^>]*width="([\\d.]+)"`))[1]);
    expect(w('the Falcon') / w('a person')).toBeCloseTo(34.75 / 1.8, 1);
  });
  it('draws the outlines to judge by, labelled', () => {
    expect(svg).toMatch(/1 km/);
    expect(svg).toMatch(/2\.5 km/);
  });
});
