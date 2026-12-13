import { describe, expect, it } from 'vitest';
import { POSITIONS, SECTORS } from '../universe/layout';
import { MOONS } from '../universe/universes';
import { fromPick, fromSave, intoCurve, wayIn } from './wayIn';

const at = (address) => new URLSearchParams(address.split('?')[1]).get('at');

describe('the way into the Curve from the map', () => {
  it('leaves for the Curve on a crossing into its old pocket, and on no other', () => {
    expect(intoCurve('rickmorty')).toBe(true);
    expect(intoCurve('home')).toBe(false);
    expect(intoCurve(undefined)).toBe(false);
  });

  it('opens on the place a trip through the portal was going on to', () => {
    const o = SECTORS.rickmorty.origin;
    const ship = { x: o[0], y: o[1], z: o[2] }; // (out by the Citadel)
    expect(wayIn({ ship, then: MOONS[0].id })).toBe(`/curve?at=${MOONS[0].id}`);
  });

  it('opens on the place nearest where the ship came out, for a trip to nowhere the Curve has', () => {
    const w = POSITIONS[MOONS[1].id];
    expect(at(wayIn({ ship: { x: w[0], y: w[1], z: w[2] + 5 }, then: 'starwars' }))).toBe(MOONS[1].id);
    const o = SECTORS.rickmorty.origin;
    expect(at(wayIn({ ship: { x: o[0], y: o[1] + 10, z: o[2] } }))).toBe('citadel');
  });

  it('opens by the Citadel with no ship to go by', () => {
    expect(wayIn()).toBe('/curve?at=citadel');
    expect(wayIn({ ship: null, then: null })).toBe('/curve?at=citadel');
  });

  it('takes a ship saved in the old pocket to the Curve, by the place nearest, and no other', () => {
    const w = POSITIONS[MOONS[2].id];
    expect(fromSave({ x: w[0], y: w[1], z: w[2] + 5 }, 'rickmorty')).toBe(`/curve?at=${MOONS[2].id}`);
    expect(fromSave({ x: 0, y: 0, z: 0 }, 'main')).toBe(null);
    expect(fromSave(null, 'rickmorty')).toBe(null);
  });

  it('takes a link to one of the old pocket’s places to it in the Curve, and no other', () => {
    expect(fromPick(MOONS[0].id, 'rickmorty')).toBe(`/curve?at=${MOONS[0].id}`);
    expect(fromPick('marvel', 'main')).toBe(null);
    expect(fromPick('nowhere', 'rickmorty')).toBe(null);
  });
});
