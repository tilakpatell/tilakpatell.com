import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createEconomy } from '../economy';
import { EVENT_SHOCKS, eventShock } from '../market/events';
import { createMarket } from '../market/store';
import { boardOf, stationFor } from '../market/trade';

// The dock's Market tab drawn as React draws it first, with no DOM (renderToStaticMarkup, as NavMap.test.jsx), its
// economy handed in: everything it shows read at one moment. Its rows' prices were read when the market last changed
// and their badges when drawn, so with the clock across a shock's end between the two, a row's Buy and its “Dearer
// here” disagreed (measured at the Core's exchange, 2026-12-14). Here the clock steps a millisecond each time it's
// read, from just before the shock's end: read once, the row is the shock's in both; read twice, not.

const T = 5e9;
const station = stationFor({ id: 'E:4,2:w10003', cube: [4, 0, 2] });
const world = vi.hoisted(() => ({ economy: null, market: null }));
vi.mock('../EconomyProvider', () => ({ useEconomy: () => ({ economy: world.economy, market: world.market, version: 0 }) }));
vi.mock('../menu/useWantsNear', () => ({ useWantsNear: () => null }));

const MarketTab = (await import('./MarketTab')).default;

afterEach(() => vi.restoreAllMocks());

describe('the dock’s Market tab, at one moment', () => {
  it('draws a row’s Buy and its badge from the same moment, the clock crossing a shock’s end as it’s drawn', () => {
    world.economy = createEconomy();
    world.economy.credit(1000, 'test');
    world.market = createMarket({ now: () => T });
    const sells = boardOf({ market: world.market, economy: world.economy, station, crew: 'rv', room: 16, t: T }).filter((r) => r.buy !== null).map((r) => r.id);
    const [id, e] = Object.entries(EVENT_SHOCKS).find(([, x]) => x.goods.some((g) => sells.includes(g)));
    const good = e.goods.find((g) => sells.includes(g));
    const shock = eventShock({ market: world.market, id, stationId: station.stationId, t: T });
    const shocked = boardOf({ market: world.market, economy: world.economy, station, crew: 'rv', room: 16, t: shock.until - 1 }).find((r) => r.id === good).buy;
    let clock = shock.until - 1;
    vi.spyOn(Date, 'now').mockImplementation(() => clock++);
    const html = renderToStaticMarkup(<MarketTab station={station} crew="rv" />);
    const row = html.match(new RegExp(`<li[^>]*data-good="${good}"[\\s\\S]*?</li>`))?.[0] ?? '';
    expect(row).not.toBe('');
    // (read at the moment before the end, once: the badge and the dearer Buy together)
    expect(row).toContain('data-dear');
    expect(row).toContain(`data-price="${shocked}"`);
  });
});
