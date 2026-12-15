import { describe, expect, it } from 'vitest';
import { BLADE_SLOT, CARRY, carried, colourOf, melee } from './carry';
import { WEAPONS, armOf } from './hand';

describe('who carries what on foot', () => {
  it('names a weapon of the one table for every character, each one real', () => {
    for (const [id, row] of Object.entries(CARRY)) {
      expect(armOf(row.weapon), id).toBeTruthy();
      expect(row.colour, id).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
  it('gives the green portal to Rick alone', () => {
    expect(Object.entries(CARRY).filter(([, r]) => r.weapon === 'portal').map(([id]) => id)).toEqual(['rick']);
    expect(carried('morty')).toBe('laser');
  });
  it('arms Luke with his blade, a slot for the owner’s, and Artoo with his arc: both swung, not shot', () => {
    expect(carried('luke')).toBe('saber');
    expect(CARRY.luke.blade).toEqual({ colour: 'green', hilt: 'luke' });
    expect(BLADE_SLOT.model).toBeNull();
    expect(melee('saber')).toBe(true);
    expect(melee('arc')).toBe(true);
    expect(armOf('arc').body).toBe(true);
    expect(WEAPONS.saber).toBeUndefined(); // (not a gun: the galaxy's gun table keeps guns alone)
    expect(melee('blaster')).toBe(false);
  });
  it('has nothing for one it does not know', () => {
    expect(carried('nobody')).toBeNull();
    expect(colourOf('nobody')).toBeNull();
  });
});
