import { describe, expect, it } from 'vitest';
import { createEconomy } from '../economy';
import { createMarket } from './store';
import { boardOf, buyGood, GALAXY_PORT_TYPES, galaxyPort, HOME, jettison, KIND_SALE, kindSale, PLACE_MARKETS, placeMarket, priceAt, sellGood, sellKind, stationFor } from './trade';

const setup = (credits = 1000) => {
  const economy = createEconomy();
  if (credits) economy.credit(credits, 'test');
  const market = createMarket();
  return { economy, market, crew: 'rv', room: 16, t: 1.7e12 };
};
const station = stationFor({ id: 'E:4,2:w10003', cube: [4, 0, 2] });

describe('trading at a station', () => {
  it('reads a generated station’s trade from its place', () => {
    expect(station).toMatchObject({ stationId: 'E:4,2:w10003', sector: [4, 0, 2] });
    expect(stationFor({ id: 'E:4,2:w10003', cube: [4, 0, 2] })).toEqual(station);
  });

  it('lists what it sells, with a price to buy and to sell', () => {
    const s = setup();
    const board = boardOf({ ...s, station });
    expect(board.length).toBeGreaterThan(3);
    for (const row of board) expect(row.buy).toBeGreaterThan(row.sell);
    expect(board.every((r) => r.have === 0 && !r.canSell)).toBe(true);
  });

  it('buys into the hold and sells back for less', () => {
    const s = setup();
    const good = boardOf({ ...s, station })[0].id;
    const b = buyGood({ ...s, station, good, n: 3 });
    expect(b).toMatchObject({ ok: true, n: 3 });
    expect(s.economy.credits).toBe(1000 - b.paid);
    expect(s.market.hold('rv', 16).count(good)).toBe(3);
    const r = sellGood({ ...s, station, good, n: 3 });
    expect(r).toMatchObject({ ok: true, n: 3 });
    expect(r.got).toBeLessThan(b.paid);
    expect(s.economy.credits).toBe(1000 - b.paid + r.got);
    expect(s.market.hold('rv', 16).count(good)).toBe(0);
  });

  it('sells each unit for a little less than the last', () => {
    const s = setup(5000);
    buyGood({ ...s, station: HOME, good: 'food', n: 10 });
    const first = sellGood({ ...s, station: HOME, good: 'food', n: 1, t: s.t + 3.6e6 * 24 }).got;
    const many = sellGood({ ...s, station: HOME, good: 'food', n: 9, t: s.t + 3.6e6 * 24 }).got;
    expect(many).toBeLessThan(first * 9);
  });

  it('refuses with no wallet, nothing to sell, no room or no credits', () => {
    const s = setup(0);
    expect(buyGood({ ...s, economy: null, station: HOME, good: 'food' })).toMatchObject({ ok: false, why: 'shop' });
    expect(sellGood({ ...s, station: HOME, good: 'food' })).toMatchObject({ ok: false, why: 'none' });
    expect(buyGood({ ...s, station: HOME, good: 'food' })).toMatchObject({ ok: false, why: 'credits' });
    expect(buyGood({ ...s, station: HOME, good: 'spice' })).toMatchObject({ ok: false, why: 'unsold' });
    const r = setup(100000);
    expect(buyGood({ ...r, room: 2, station: HOME, good: 'food', n: 5 })).toMatchObject({ ok: true, n: 2 });
    expect(buyGood({ ...r, room: 2, station: HOME, good: 'food', n: 1 })).toMatchObject({ ok: false, why: 'room' });
    expect(jettison({ ...r, room: 2, good: 'food', n: 9 })).toBe(2);
    expect(r.economy.credits).toBeGreaterThan(0);
  });
});

describe('the markets at hand-made places', () => {
  it('keeps one at Home, the two portals and the Citadel, and none elsewhere', () => {
    expect(Object.keys(PLACE_MARKETS)).toEqual(['home', 'starwars', 'rmportal', 'citadel']);
    expect(placeMarket('home')).toMatchObject({ stationId: 'home', label: 'The Core’s exchange', area: { id: 'core' }, type: 'industry', sector: [0, 0, 0] });
    expect(placeMarket('starwars')).toMatchObject({ area: { id: 'maelstrom' }, type: 'frontier' });
    expect(placeMarket('citadel')).toMatchObject({ area: { id: 'curve' }, pocket: 'curve' });
    expect(placeMarket('resume')).toBe(null);
    expect(placeMarket(undefined)).toBe(null);
  });

  it('sells the Star Wars galaxy’s goods cheap at the Maelstrom’s gate', () => {
    const s = setup();
    const board = boardOf({ ...s, station: placeMarket('starwars') });
    const spice = board.find((r) => r.id === 'spice');
    expect(spice).toBeTruthy();
    expect(spice.buy).toBeLessThan(150);
  });
});

describe('the Star Wars galaxy’s ports', () => {
  it('keeps a port at each system, in the galaxy’s pocket, its kind the planet’s', () => {
    expect(galaxyPort({ id: 'tatooine', name: 'Tatooine' })).toMatchObject({ stationId: 'sw:tatooine', label: 'Tatooine’s port', pocket: 'starwars', type: 'frontier', area: { id: 'starwars', kind: 'pocket' } });
    expect(galaxyPort({ id: 'w-I13-3', name: 'Jakku' })).toMatchObject({ stationId: 'sw:w-I13-3', type: 'frontier' });
    expect(galaxyPort('bespin').type).toBe(GALAXY_PORT_TYPES.bespin);
    expect(galaxyPort({ id: 'vardos', name: 'Vardos' }).type).toBe(galaxyPort('vardos').type); // (a seeded kind, the same each time)
    expect(galaxyPort(null)).toBe(null);
  });

  it('sells the galaxy’s goods cheap, and they fetch the haul’s most out in the universe', () => {
    const market = createMarket();
    const port = galaxyPort({ id: 'kessel', name: 'Kessel' });
    const T = 5e9;
    const here = { sector: [0, 0, 0], pocket: 'starwars' };
    const there = priceAt(market, placeMarket('home'), 'spice', here, T).sell;
    expect(there).toBeGreaterThan(priceAt(market, port, 'spice', here, T).buy);
  });
});

describe('selling all of a kind', () => {
  const load = (s) => {
    const hold = s.market.hold('rv', 16);
    hold.add('iron', 4, { sector: [9, 0, 0] });
    hold.add('titanium', 2, { sector: [3, 0, 1] });
    hold.add('iron', 2, { sector: [1, 0, 0] });
    hold.add('alloys', 3, { sector: [3, 0, 1] });
    hold.add('kyber', 1, { sector: [9, 0, 0] });
    return hold;
  };

  it('pays just what selling each unit by itself would, and leaves the other families', () => {
    const a = setup(0);
    const b = setup(0);
    load(a);
    const hb = load(b);
    const r = sellKind({ ...a, station: HOME, family: 'raw' });
    // (the same goods sold a unit at a time, in the hold's order, on a twin market)
    let one = 0;
    for (const g of ['iron', 'titanium']) while (hb.count(g) > 0) one += sellGood({ ...b, station: HOME, good: g, n: 1 }).got;
    expect(r).toMatchObject({ ok: true, n: 8, kept: 0 });
    expect(r.got).toBe(one);
    expect(a.economy.credits).toBe(b.economy.credits);
    expect(r.sold.map((g) => [g.good, g.n])).toEqual([
      ['iron', 6],
      ['titanium', 2],
    ]);
    const left = a.market.hold('rv', 16);
    expect([left.count('iron'), left.count('titanium'), left.count('alloys'), left.count('kyber')]).toEqual([0, 0, 3, 1]);
  });

  it('keeps aboard what a delivery taken on needs', () => {
    const s = setup(0);
    load(s);
    s.market.addJob({ id: 'j1', kind: 'delivery', good: 'iron', n: 4, to: 'x', toLabel: 'X', deposit: 0, pay: 10, until: s.t + 3.6e6 });
    expect(kindSale({ ...s, family: 'raw' })).toEqual([
      { good: 'iron', n: 2, kept: 4 },
      { good: 'titanium', n: 2, kept: 0 },
    ]);
    const r = sellKind({ ...s, station: HOME, family: 'raw' });
    expect(r).toMatchObject({ ok: true, n: 4, kept: 4 });
    expect(s.market.hold('rv', 16).count('iron')).toBe(4);
  });

  it('sells only the bulk families, and says why when there is nothing to sell', () => {
    const s = setup(0);
    load(s);
    expect(KIND_SALE).toEqual(['raw', 'salvage', 'refined', 'trade']);
    expect(kindSale({ ...s, family: 'rare' })).toEqual([]);
    expect(sellKind({ ...s, station: HOME, family: 'rare' })).toMatchObject({ ok: false, why: 'none' });
    expect(sellKind({ ...s, station: HOME, family: 'salvage' })).toMatchObject({ ok: false, why: 'none' });
    expect(sellKind({ ...s, economy: null, station: HOME, family: 'raw' })).toMatchObject({ ok: false, why: 'shop' });
    s.market.addJob({ id: 'j2', kind: 'delivery', good: 'alloys', n: 5, to: 'x', toLabel: 'X', deposit: 0, pay: 10, until: s.t + 3.6e6 });
    expect(sellKind({ ...s, station: HOME, family: 'refined' })).toMatchObject({ ok: false, why: 'kept', kept: 3 });
    expect(s.market.hold('rv', 16).count('alloys')).toBe(3);
    expect(s.economy.credits).toBe(0);
  });
});
