import { describe, expect, it } from 'vitest';
import { FAMILIES, GOODS } from './goods';
import { FAMILY_LOOK, SHAPES, lookOf, storyOf } from './looks';

describe('how the goods look', () => {
  it('gives every good a shape there is, a colour and its family’s name', () => {
    for (const id of Object.keys(GOODS)) {
      const l = lookOf(id);
      expect(SHAPES, id).toContain(l.shape);
      expect(l.colour, id).toMatch(/^#[0-9a-f]{6}$/i);
      expect(l.familyName, id).toBe(FAMILY_LOOK[GOODS[id].family].name);
    }
    for (const f of FAMILIES) expect(FAMILY_LOOK[f], f).toBeTruthy();
  });

  it('gives each franchise’s goods a look of its own: coaxium in a vial, beskar an ingot, milk a jug, death sticks a stick', () => {
    expect(lookOf('coaxium').shape).toBe('vial');
    expect(lookOf('beskar').shape).toBe('bar');
    expect(lookOf('bluemilk').shape).toBe('jug');
    expect(lookOf('deathsticks')).toMatchObject({ shape: 'stick', grade: 'Contraband' });
    expect(lookOf('timecrystals')).toMatchObject({ shape: 'crystal', grade: 'Contraband' });
    expect(lookOf('isotope322').shape).toBe('gem');
    expect(lookOf('fleebjuice').shape).toBe('drop');
    // (no two goods of one area drawn alike: the same shape in the same colour)
    const seen = new Set();
    for (const id of Object.keys(GOODS).filter((g) => !g.endsWith('-pure'))) {
      const l = lookOf(id);
      const key = `${l.shape}${l.colour}`;
      expect(seen.has(key), id).toBe(false);
      seen.add(key);
    }
  });

  it('draws a pure grade as its rare, and says so', () => {
    expect(lookOf('kyber').grade).toBe(null);
    expect(lookOf('exotic')).toMatchObject({ grade: 'Rare' });
    expect(lookOf('exotic-pure')).toMatchObject({ grade: 'Pure', shape: lookOf('exotic').shape, colour: lookOf('exotic').colour });
    expect(lookOf('contraband').grade).toBe('Contraband');
    expect(lookOf('nothing')).toBe(null);
  });

  it('tells a lot’s story: how far out, and where', () => {
    const areaName = () => 'The Quiet';
    expect(storyOf({ good: 'voidcrystal-pure', n: 1, from: { sector: [31, -4, 2], pocket: null } }, { areaName })).toBe('Found 31 sectors out, in The Quiet');
    expect(storyOf({ good: 'iron', n: 1, from: { sector: [1, 0, 0], pocket: null } }, { areaName })).toBe('Mined 1 sector out, in The Quiet');
    expect(storyOf({ good: 'alloys', n: 1, from: { sector: [0, 0, 0], pocket: null } })).toBe('Refined at the Core');
    expect(storyOf({ good: 'kyber', n: 1, from: { sector: [0, 0, 0], pocket: 'starwars' } })).toBe('Got in the Star Wars galaxy');
    expect(storyOf({ good: 'nothing', n: 1, from: null })).toBe(null);
  });
});
