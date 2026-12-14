import { describe, expect, it } from 'vitest';
import { PURE_FROM, RARE_FROM } from './areas';
import { CACHE, DEAL, EVENT_SHOCKS, cacheYield, dealAt, eventShock } from './events';
import { GOODS } from './goods';
import { createMarket } from './store';
import { dearAt, priceAt, shortAt, stationFor } from './trade';
import { bestKnown, paysMore } from './wanted';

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

describe('an event’s shock at the nearest station', () => {
  const station = stationFor({ id: 'E:3,1:st0', cube: [3, 0, 1] });
  const from = { sector: station.sector, pocket: null };

  it('makes each of its goods dearer there for its minutes, and nothing else', () => {
    for (const [id, e] of Object.entries(EVENT_SHOCKS)) {
      const market = createMarket();
      const s = eventShock({ market, id, stationId: station.stationId, t: T });
      expect(s).toEqual({ mul: e.mul, until: T + e.minutes * 60000, goods: e.goods, what: e.what });
      expect(e.goods.length).toBeGreaterThan(0);
      for (const g of e.goods) {
        expect(Object.hasOwn(GOODS, g)).toBe(true);
        expect(market.dearOf(station.stationId, g, T + 1000)).toBe(e.mul);
        expect(market.dearOf(station.stationId, g, s.until)).toBe(1);
        expect(market.shockOf(station.stationId, g, T + 1000)).toBe(1); // (not a hail's deal: it pays no more)
      }
      const other = Object.keys(GOODS).find((g) => !e.goods.includes(g));
      expect(market.dearOf(station.stationId, other, T + 1000)).toBe(1);
    }
  });

  it('is what was asked: war goods for a battle, ore and ice for meteors, a convoy’s goods for an escort lost', () => {
    expect(EVENT_SHOCKS.battle).toMatchObject({ mul: 1.4, minutes: 15 });
    expect(EVENT_SHOCKS.battle.goods).toContain('munitions');
    expect(EVENT_SHOCKS.escortLost).toMatchObject({ mul: 1.4, minutes: 15 });
    expect(EVENT_SHOCKS.escortLost.goods).toEqual(expect.arrayContaining(['food', 'machinery', 'plating']));
    expect(EVENT_SHOCKS.stormfront).toMatchObject({ mul: 1.3, minutes: 10, goods: ['cells', 'coils', 'boards', 'electronics'] });
    expect(EVENT_SHOCKS.meteors).toMatchObject({ mul: 1.3, minutes: 10, goods: ['iron', 'titanium', 'ice'] });
  });

  it('shocks nothing for an event that isn’t one, or with no station', () => {
    const market = createMarket();
    expect(eventShock({ market, id: 'eclipse', stationId: station.stationId, t: T })).toBeNull();
    expect(eventShock({ market, id: 'toString', stationId: station.stationId, t: T })).toBeNull();
    expect(eventShock({ market, id: 'battle', stationId: null, t: T })).toBeNull();
    expect(market.dearOf(station.stationId, 'munitions', T)).toBe(1);
  });

  it('charges dearer and pays the same: the Sell price is the unshocked one, the Buy up by the shock', () => {
    const plain = priceAt(createMarket(), station, 'iron', from, T + 1000);
    const market = createMarket({ now: () => T });
    eventShock({ market, id: 'meteors', stationId: station.stationId, t: T });
    const shocked = priceAt(market, station, 'iron', from, T + 1000);
    expect(shocked.sell).toBe(plain.sell);
    expect(shocked.buy).toBeGreaterThan(plain.buy);
    expect(shocked.buy / plain.buy).toBeCloseTo(EVENT_SHOCKS.meteors.mul, 1);
  });

  it('says the end the station holds, not the one it asked: a shorter shock over a longer one returns the longer’s', () => {
    const shared = EVENT_SHOCKS.stormfront.goods.find((g) => EVENT_SHOCKS.battle.goods.includes(g));
    expect(shared).toBeTruthy();
    const market = createMarket({ now: () => T });
    const long = eventShock({ market, id: 'battle', stationId: station.stationId, t: T });
    const short = eventShock({ market, id: 'stormfront', stationId: station.stationId, t: T + 60000 });
    expect(long.until).toBe(T + EVENT_SHOCKS.battle.minutes * 60000);
    // (its own would end at T + 11 min; the battle's, on the good they share, at T + 15)
    expect(short.until).toBe(long.until);
    expect(short.mul).toBe(EVENT_SHOCKS.battle.mul);
    expect(market.dearAt(station.stationId, shared, T + 60000).until).toBe(short.until);
    // (and alone, what it asked)
    const fresh = eventShock({ market: createMarket({ now: () => T }), id: 'stormfront', stationId: station.stationId, t: T });
    expect(fresh).toMatchObject({ mul: EVENT_SHOCKS.stormfront.mul, until: T + EVENT_SHOCKS.stormfront.minutes * 60000 });
  });

  it('extends a shock still on rather than stacking it, and the price and the badge follow', () => {
    const market = createMarket({ now: () => T });
    eventShock({ market, id: 'meteors', stationId: station.stationId, t: T });
    const once = priceAt(market, station, 'iron', from, T + 1000).buy;
    const again = eventShock({ market, id: 'meteors', stationId: station.stationId, t: T + 5 * 60000 });
    expect(priceAt(market, station, 'iron', from, T + 1000).buy).toBe(once); // (×1.3 still, not ×1.69)
    expect(dearAt(market, station, 'iron', T + 11 * 60000)).toEqual({ mul: EVENT_SHOCKS.meteors.mul, until: again.until });
    expect(dearAt(market, station, 'iron', again.until)).toBeNull();
  });

  it('is no shortage: the badge for hauling there and the nearest station you know that pays more both pass it by', () => {
    const market = createMarket({ now: () => T });
    eventShock({ market, id: 'battle', stationId: station.stationId, t: T });
    expect(shortAt(market, station, 'munitions', T + 1000)).toBeNull();
    const far = stationFor({ id: 'E:9,9:st0', cube: [9, 0, 9] });
    const pick = (m) => bestKnown('munitions', [station, far], from, { liveOf: (st) => shortAt(m, st, 'munitions', T + 1000) });
    expect(pick(market)).toEqual(pick(createMarket()));
    expect(paysMore('munitions', station)).toBe(paysMore('munitions', { ...station }));
  });
});
