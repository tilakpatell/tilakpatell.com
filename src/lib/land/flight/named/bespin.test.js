import { describe, expect, it } from 'vitest';
import { lookup } from '../../../../astra/expedition.js';
import { namedAstraSpecOf, namedWorldOf } from '../namedSpec.js';
import { planetSpecOf } from '../planetSpec.js';
import { WORLDS } from '../planetTables.js';
import { BESPIN } from './bespin.js';

const w = WORLDS.find((x) => x.id === 'bespin');

describe('Bespin, prepared for Astra', () => {
  it('rides a gas giant of a G star with two moons, in its own colour and day', () => {
    const base = lookup(BESPIN.base);
    expect(base.k).toBe(3);
    expect(base.star.spec.startsWith('G')).toBe(true);
    expect(base.moons.length).toBe(2);
    const o = namedWorldOf({ ...BESPIN, id: 'bespin-prepared' });
    expect(o.r).toBe(59000);
    expect(o.tint).toBe(0xe8b48a);
    expect(o.spin).toBe(0.5);
  });

  it('gives no Astra spec while a giant has no ground: the deck, Cloud City and the platform stay the owner’s', () => {
    expect(BESPIN.on).toBe(false);
    expect(BESPIN.needs.length).toBeGreaterThan(0);
    expect(namedAstraSpecOf(w, { row: BESPIN, force: true })).toBeNull();
    expect(planetSpecOf('bespin').pois.map((p) => p.id)).toEqual(['cloud-city', 'gas-platform']);
    expect(planetSpecOf('bespin').soft).toBe(true);
  });
});
