import { describe, expect, it } from 'vitest';
import { createEconomy } from '../economy';
import { EVENT_SHOCKS, eventShock } from './events';
import { createMarket } from './store';
import { boardOf, stationFor } from './trade';

// A row's badges and its prices at one t (boardOf's): the Market tab drew the prices from a board made when the
// market last changed and the badges from the moment of each render, so after a shock's end the badge could go
// while the Buy stayed dear (measured at the Core's exchange, the tab redrawn by its five-second tick), or the
// other way round. Now the row carries both.

const T = 5e9;
const station = stationFor({ id: 'E:4,2:w10003', cube: [4, 0, 2] });
const setup = () => {
  const economy = createEconomy();
  economy.credit(1000, 'test');
  return { economy, market: createMarket({ now: () => T }), crew: 'rv', room: 16, station };
};
// (an event's good this station sells: its row has a Buy for the shock to raise)
const pick = (() => {
  const sells = boardOf({ ...setup(), t: T }).filter((r) => r.buy !== null).map((r) => r.id);
  for (const [id, e] of Object.entries(EVENT_SHOCKS)) for (const g of e.goods) if (sells.includes(g)) return { id, good: g };
  return null;
})();

describe('a market row, its prices and its badges', () => {
  it('says a shock on its row exactly while its Buy is dearer, and neither once it’s over', () => {
    expect(pick).not.toBeNull();
    const s = setup();
    const plain = boardOf({ ...s, t: T }).find((r) => r.id === pick.good);
    expect(plain.dear).toBeNull();
    const shock = eventShock({ market: s.market, id: pick.id, stationId: station.stationId, t: T });
    const row = (t) => boardOf({ ...s, t }).find((r) => r.id === pick.good);
    const during = row(shock.until - 1);
    expect(during.dear).toEqual({ mul: EVENT_SHOCKS[pick.id].mul, until: shock.until });
    // (prices drift with the clock: over, the row is the unshocked board's at that same t)
    const after = row(shock.until);
    const bare = boardOf({ ...setup(), t: shock.until }).find((r) => r.id === pick.good);
    expect(after.dear).toBeNull();
    expect(after.buy).toBe(bare.buy);
    expect(after.sell).toBe(bare.sell);
    expect(during.buy).toBeGreaterThan(boardOf({ ...setup(), t: shock.until - 1 }).find((r) => r.id === pick.good).buy);
  });

  it('carries the shortage’s badge the same way, and none on a good with no Buy', () => {
    const s = setup();
    for (const r of boardOf({ ...s, t: T })) {
      expect(r).toHaveProperty('short');
      if (r.buy === null) expect(r.dear).toBeNull();
    }
  });
});
