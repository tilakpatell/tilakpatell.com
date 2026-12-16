import { expect, it } from 'vitest';
import { varietyOf } from './variety';
import { coloursOf, familyOf, profileOf, weatherOf } from './worldProfile';
import { lookup } from '../../astra/expedition.js';
it('keeps the greenhouse cloud deck above a surface the flight cannot reach', () => {
  const body = lookup('u1:mw:2049:0');
  expect(body.k).toBe(5);
  expect(familyOf(body)).toBe('gas');
  expect(profileOf(body)).toMatchObject({ k: 5, seed: body.seed, pressure: body.pressure, radiusKm: body.r });
});

it('takes the same sky, palette and weather from the map row and the physical world', () => {
  const { planets } = lookup('u1:mw:42');
  for (const o of planets) {
    const row = { address: o.id, astra: profileOf(o), type: familyOf(o), seed: '123', moons: o.moons.length, rings: o.rings };
    const { sky, palette, weather } = varietyOf(row);
    expect({ sky, palette }).toEqual(coloursOf(o));
    expect(weather).toEqual(weatherOf(o));
  }
});
