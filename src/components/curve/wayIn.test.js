import { describe, expect, it } from 'vitest';
import { OLD_POCKET } from './places';
import { LAID } from '../universe/layout';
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
    const o = OLD_POCKET;
    const ship = { x: o[0], y: o[1], z: o[2] }; // (out by the Citadel)
    expect(wayIn({ ship, then: MOONS[0].id })).toBe(`/curve?at=${MOONS[0].id}`);
  });

  it('opens on the place nearest where the ship came out, for a trip to nowhere the Curve has', () => {
    const w = LAID[MOONS[1].id];
    expect(at(wayIn({ ship: { x: w[0], y: w[1], z: w[2] + 5 }, then: 'starwars' }))).toBe(MOONS[1].id);
    const o = OLD_POCKET;
    expect(at(wayIn({ ship: { x: o[0], y: o[1] + 10, z: o[2] } }))).toBe('citadel');
  });

  it('opens by the Citadel with no ship to go by', () => {
    expect(wayIn()).toBe('/curve?at=citadel');
    expect(wayIn({ ship: null, then: null })).toBe('/curve?at=citadel');
  });

  it('takes a ship saved in the old pocket to the Curve, by the place nearest, and no other', () => {
    const w = LAID[MOONS[2].id];
    expect(fromSave({ x: w[0], y: w[1], z: w[2] + 5 })).toBe(`/curve?at=${MOONS[2].id}`);
    expect(fromSave({ x: 0, y: 0, z: 0 })).toBe(null);
    expect(fromSave(null)).toBe(null);
  });

  it('takes a link to one of the old pocket’s places to it in the Curve, and no other', () => {
    expect(fromPick(MOONS[0].id)).toBe(`/curve?at=${MOONS[0].id}`);
    expect(fromPick('citadel')).toBe('/curve?at=citadel');
    // (the pocket's own sun and its portal home: by the Citadel)
    expect(fromPick('curvesun')).toBe('/curve?at=citadel');
    expect(fromPick('rmportal-back')).toBe('/curve?at=citadel');
    // (the portal there on the main map, and the rest of the map, stay on the map)
    expect(fromPick('rmportal')).toBe(null);
    expect(fromPick('rickmorty')).toBe(null);
    expect(fromPick('marvel')).toBe(null);
    expect(fromPick('nowhere')).toBe(null);
    expect(fromPick(null)).toBe(null);
  });
});
