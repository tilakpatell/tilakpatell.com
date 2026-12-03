import { describe, expect, it } from 'vitest';
import { PURE_FROM, RARE_FROM } from './areas';
import { CACHE, DEAL, cacheYield, dealAt } from './events';
import { createMarket } from './store';
import { stationFor } from './trade';

const reef = { id: 'reef', kind: 'region', danger: 0.3, richness: 0.2 }; // (its rare: silk)
const T = 5e9;

describe('a treasure cache', () => {
  it('holds components always, data cores often, the same for the same cache', () => {
    const y = cacheYield({ id: 'c1', area: reef, d: 2 });
    expect(y[0].good).toBe('components');
    expect(cacheYield({ id: 'c1', area: reef, d: 2 })).toEqual(y);
    expect(y.some((g) => g.good === 'silk')).toBe(false); // (no rare this near)
  });

  it('holds the area’s rare about half the time far out, its pure grade further', () => {
    const many = (d) => Array.from({ length: 200 }, (_, i) => cacheYield({ id: `c${i}`, area: reef, d })).flat();
    const rares = many(RARE_FROM).filter((g) => g.good === 'silk').length;
    expect(rares / 200).toBeGreaterThan(CACHE.rare - 0.15);
    expect(rares / 200).toBeLessThan(CACHE.rare + 0.15);
    expect(many(PURE_FROM).some((g) => g.good === 'silk-pure')).toBe(true);
  });
});

describe('a trader’s deal', () => {
  const station = stationFor({ id: 'E:3,1:st0', cube: [3, 0, 1] });

  it('makes the station pay well for what you carry most of, for a while', () => {
    const market = createMarket();
    market.hold('rv', 16).add('alloys', 2, { sector: [0, 0, 0], pocket: null });
    market.hold('rv', 16).add('spice', 5, { sector: [0, 0, 0], pocket: null });
    const deal = dealAt({ market, crew: 'rv', room: 16, station, t: T });
    expect(deal).toEqual({ good: 'spice', mul: DEAL.mul, until: T + DEAL.minutes * 60000 });
    expect(market.shockOf(station.stationId, 'spice', T + 1000)).toBe(DEAL.mul);
    expect(market.shockOf(station.stationId, 'spice', deal.until + 1)).toBe(1);
  });

  it('with an empty hold, wants one of the goods the station needs', () => {
    const market = createMarket();
    const deal = dealAt({ market, crew: 'rv', room: 16, station, t: T });
    expect(deal).toBeTruthy();
    expect(market.shockOf(station.stationId, deal.good, T)).toBe(DEAL.mul);
    expect(dealAt({ market: null, crew: 'rv', room: 16, station, t: T })).toBe(null);
  });
});
