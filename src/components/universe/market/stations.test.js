import { describe, expect, it } from 'vitest';
import { GOODS } from './goods';
import { PRICE, priceOf } from './prices';
import { STATION_TYPES } from './stations';

describe('what the stations need', () => {
  it('gives every made good a kind of station that wants it, so the works’ goods have somewhere to go', () => {
    const made = Object.values(GOODS).filter((g) => g.family === 'made').map((g) => g.id);
    for (const id of made) expect(Object.values(STATION_TYPES).some((t) => t.needs.includes(id)), id).toBe(true);
    expect(STATION_TYPES.military.needs).toContain('plating');
    expect(STATION_TYPES.industry.needs).toEqual(expect.arrayContaining(['coils', 'boards']));
    expect(STATION_TYPES.frontier.needs).toContain('patches');
  });

  it('needs only goods there are, and never one it makes but munitions (a military post’s both)', () => {
    for (const [type, t] of Object.entries(STATION_TYPES)) {
      for (const g of [...t.needs, ...t.makes]) expect(GOODS[g], `${type} ${g}`).toBeTruthy();
      expect(t.needs.filter((g) => t.makes.includes(g)), type).toEqual(type === 'military' ? ['munitions'] : []);
    }
  });

  it('pays its need for a made good it wants, at the Core’s flat price', () => {
    const at = (type) => priceOf({ stationId: 'x', type, area: { id: 'core' }, good: 'plating', t: 0 }).sell;
    expect(at('military')).toBe(Math.floor(GOODS.plating.base * PRICE.need));
    expect(at('farming')).toBe(GOODS.plating.base);
  });
});
