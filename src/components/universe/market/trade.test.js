import { describe, expect, it } from 'vitest';
import { createEconomy } from '../economy';
import { createMarket } from './store';
import { MARKET } from '../words';
import { boardOf, buyGood, GALAXY_PORT_TYPES, galaxyPort, HOME, jettison, KIND_SALE, kindSale, PLACE_MARKETS, placeMarket, placeMarkets, priceAt, priceMoved, quoteKind, sellGood, sellKind, shortAt, stationFor } from './trade';
import { SHORTAGE, shortOf } from './shortage';
import { bestKnown } from './wanted';
import { GOODS } from './goods';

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
    expect(placeMarkets().map((m) => m.stationId)).toEqual(Object.keys(PLACE_MARKETS));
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
    // (one of the atlas's other worlds: its port by its id, its kind seeded, the same each time)
    expect(galaxyPort({ id: 'w-L13-1', name: 'Ghorman' })).toMatchObject({ stationId: 'sw:w-L13-1', label: 'Ghorman’s port', type: galaxyPort('w-L13-1').type });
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

describe('a family’s sale quoted ahead', () => {
  const load = (s) => {
    const hold = s.market.hold('rv', 16);
    hold.add('iron', 3, { sector: [9, 0, 0] });
    hold.add('titanium', 2, { sector: [3, 0, 1] });
    hold.add('iron', 2, { sector: [1, 0, 0] });
    hold.add('ice', 4, { sector: [6, -1, 3] });
    hold.add('alloys', 3, { sector: [3, 0, 1] });
    return hold;
  };
  // (a station that drifts, traded at a little before, one good shocked)
  const busy = (s) => {
    s.market.note(station.stationId, 'iron', 5, s.t - 4 * 60 * 1000);
    s.market.note(station.stationId, 'ice', -3, s.t - 9 * 60 * 1000);
    s.market.shock(station.stationId, 'titanium', 1.3, s.t + 3.6e6);
  };

  it('quotes to the credit what the sale pays, at the Core and at a station that drifts', () => {
    for (const at of [HOME, station]) {
      for (const family of ['raw', 'refined']) {
        const a = setup(0);
        const b = setup(0);
        load(a);
        load(b);
        if (at === station) busy(a), busy(b);
        const q = quoteKind({ ...a, station: at, family });
        const r = sellKind({ ...b, station: at, family });
        expect(q, `${at.stationId} ${family}`).toEqual({ n: r.n, got: r.got, kept: r.kept });
        expect(q.got).toBeGreaterThan(0);
      }
    }
  });

  it('sells nothing, notes nothing and pays nothing to quote', () => {
    const s = setup(50);
    load(s);
    busy(s);
    let told = 0;
    s.market.on(() => told++);
    const lots = JSON.stringify(s.market.hold('rv', 16).lots);
    const yours = ['iron', 'titanium', 'ice'].map((g) => s.market.yours(station.stationId, g, s.t));
    const q = quoteKind({ ...s, station, family: 'raw' });
    expect(q.n).toBe(11);
    expect(JSON.stringify(s.market.hold('rv', 16).lots)).toBe(lots);
    expect(['iron', 'titanium', 'ice'].map((g) => s.market.yours(station.stationId, g, s.t))).toEqual(yours);
    expect(s.economy.credits).toBe(50);
    expect(told).toBe(0);
  });

  it('says the quote on the chip, and the sale after, in the same credits', () => {
    const a = setup(0);
    const b = setup(0);
    load(a);
    load(b);
    const q = quoteKind({ ...a, station: HOME, family: 'raw' });
    const r = sellKind({ ...b, station: HOME, family: 'raw' });
    expect(MARKET.sellKind('Raw', q.n, q.got)).toBe(`Sell all raw · 11 · ${q.got.toLocaleString('en-GB')} ¢`);
    expect(MARKET.soldKind(r.n, r.got, r.kept)).toBe(`Sold 11 units for ${q.got.toLocaleString('en-GB')} ¢.`);
  });

  it('sells at the press’s price, and says the price moved where it’s drifted since the chip was drawn', () => {
    // (the chip drawn at a station whose prices drift, the press an hour and a half later: the price has moved)
    expect(station.area.id).not.toBe('core');
    const drawn = setup(0);
    const pressed = { ...setup(0), t: drawn.t + 90 * 60 * 1000 };
    load(drawn);
    load(pressed);
    const q = quoteKind({ ...drawn, station, family: 'raw' });
    const r = sellKind({ ...pressed, station, family: 'raw' });
    expect(r.n).toBe(q.n);
    const atPress = { ...setup(0), t: pressed.t };
    load(atPress);
    expect(r.got).toBe(quoteKind({ ...atPress, station, family: 'raw' }).got); // (what the press's moment quotes)
    expect(r.got).not.toBe(q.got);
    expect(priceMoved(q.got, r.got)).toBe(true);
    expect(MARKET.soldKind(r.n, r.got, r.kept, priceMoved(q.got, r.got))).toBe(`Sold ${r.n} units for ${r.got.toLocaleString('en-GB')} ¢; the price moved.`);
    // (pressed at the moment it was drawn: the chip's figure, to the credit, and nothing said)
    const same = setup(0);
    load(same);
    const now = sellKind({ ...same, station, family: 'raw' });
    expect(now.got).toBe(q.got);
    expect(priceMoved(q.got, now.got)).toBe(false);
    expect(MARKET.soldKind(now.n, now.got, now.kept, false)).not.toContain('moved');
    // (and never for a figure that wasn't quoted)
    expect(priceMoved(undefined, 40)).toBe(false);
  });

  it('shows the Buy figure as the station’s own price, not a hauled lot’s, so the button says what a press pays', () => {
    // (one contraband held from 5 sectors off, in the same pocket: it sells for more for the haul, but is bought at
    // this station's own price, buyGood's; the button read 91 and a press paid 68 before)
    const far = stationFor({ id: 'E:-6,-6:w10000', cube: [-6, 0, -6] });
    const s = setup(1000);
    s.market.hold('rv', 16).add('contraband', 1, { sector: [-1, 0, -6], pocket: null });
    const row = boardOf({ ...s, station: far }).find((x) => x.id === 'contraband');
    expect(row?.buy).toBeTruthy(); // (the station sells it)
    expect(row.sell).toBeGreaterThan(priceAt(s.market, far, 'contraband', { sector: far.sector, pocket: null }, s.t).sell); // (the haul's premium on selling)
    const paid = buyGood({ ...s, station: far, good: 'contraband', n: 1 }).paid;
    expect(row.buy).toBe(paid);
    expect(priceMoved(row.buy, paid)).toBe(false);
    // (and canBuy follows the true figure: credits enough for it, though not for the hauled lot's)
    const tight = setup(paid);
    tight.market.hold('rv', 16).add('contraband', 1, { sector: [-1, 0, -6], pocket: null });
    expect(boardOf({ ...tight, station: far }).find((x) => x.id === 'contraband').canBuy).toBe(true);
    const short = setup(paid - 1);
    short.market.hold('rv', 16).add('contraband', 1, { sector: [-1, 0, -6], pocket: null });
    expect(boardOf({ ...short, station: far }).find((x) => x.id === 'contraband').canBuy).toBe(false);
  });

  it('buys at the press’s price too, and says the price moved where it’s drifted since the button was drawn', () => {
    // (the row drawn at a station whose prices drift, the press an hour and a half later)
    const drawn = setup(1000);
    const row = boardOf({ ...drawn, station }).find((x) => x.buy);
    expect(row).toBeTruthy();
    const pressed = { ...drawn, t: drawn.t + 90 * 60 * 1000 };
    const b = buyGood({ ...pressed, station, good: row.id, n: 1 });
    expect(b.ok).toBe(true);
    expect(b.paid).toBe(boardOf({ ...setup(1000), t: pressed.t, station }).find((x) => x.id === row.id).buy); // (the press's moment's price)
    expect(b.paid).not.toBe(row.buy);
    expect(MARKET.bought(GOODS[row.id].name, b.paid, priceMoved(row.buy, b.paid))).toBe(`Bought one ${GOODS[row.id].name.toLowerCase()} for ${b.paid.toLocaleString('en-GB')} ¢; the price moved.`);
    // (pressed at the moment it was drawn: the button's figure, and nothing said)
    const same = setup(1000);
    const now = buyGood({ ...same, station, good: row.id, n: 1 });
    expect(now.paid).toBe(row.buy);
    expect(MARKET.bought(GOODS[row.id].name, now.paid, priceMoved(row.buy, now.paid))).not.toContain('moved');
  });

  it('says a single unit’s sale moved off its button’s price the same way', () => {
    const drawn = setup(0);
    drawn.market.hold('rv', 16).add('iron', 1, { sector: [4, 0, 2] });
    const quote = boardOf({ ...drawn, station }).find((x) => x.id === 'iron').sell;
    const pressed = { ...drawn, t: drawn.t + 90 * 60 * 1000 };
    const s = sellGood({ ...pressed, station, good: 'iron', n: 1 });
    expect(s.got).not.toBe(quote);
    expect(MARKET.sold(s.n, 'Iron ore', s.got, priceMoved(quote, s.got))).toBe(`Sold 1 iron ore for ${s.got.toLocaleString('en-GB')} ¢; the price moved.`);
  });

  it('leaves out what a delivery taken on needs, as the sale does', () => {
    const a = setup(0);
    const b = setup(0);
    load(a);
    load(b);
    for (const s of [a, b]) s.market.addJob({ id: 'j1', kind: 'delivery', good: 'iron', n: 4, to: 'x', toLabel: 'X', deposit: 0, pay: 10, until: s.t + 3.6e6 });
    const q = quoteKind({ ...a, station: HOME, family: 'raw' });
    const r = sellKind({ ...b, station: HOME, family: 'raw' });
    expect(q).toEqual({ n: 7, got: r.got, kept: 4 });
    expect(quoteKind({ ...a, station: HOME, family: 'rare' })).toEqual({ n: 0, got: 0, kept: 0 });
    expect(quoteKind({ ...a, market: null, station: HOME, family: 'raw' })).toEqual({ n: 0, got: 0, kept: 0 });
  });
});

describe('at a stall, haggled (haggle.js)', () => {
  const stations = ['E:4,2:w10003', 'E:0,3:w10219', 'E:-7,5:w20011', 'E:12,-3:w30107'].map((id, i) => stationFor({ id, cube: [[4, 0, 2], [0, 0, 3], [-7, 0, 5], [12, 0, -3]][i] }));
  it('shows a row at its vendor’s prices, and buys and sells the row’s first unit at them', () => {
    const s = setup(100000);
    const deal = { kind: 'stall', level: 6, k: 2 };
    const row = boardOf({ ...s, station, deals: () => deal })[0];
    const plain = boardOf({ ...s, station }).find((r) => r.id === row.id);
    expect(row.quote.buy.buy).toBe(plain.buy);
    // (before a counter, the vendor's ask is over the board's, and their bid under it)
    const asked = boardOf({ ...s, station, deals: () => ({ ...deal, k: 0 }) }).find((r) => r.id === row.id);
    expect(asked.buy).toBeGreaterThan(plain.buy);
    expect(asked.sell).toBeLessThan(plain.sell);
    expect(buyGood({ ...s, station, good: row.id, n: 1, deal }).paid).toBe(row.buy);
    const again = boardOf({ ...s, station, deals: () => deal }).find((r) => r.id === row.id);
    expect(sellGood({ ...s, station, good: row.id, n: 1, deal }).got).toBe(again.sell);
  });

  it('never pays a round trip at the one station, a unit or a hold, any vendor at their best for you or the board', () => {
    for (const st of stations)
      for (const kind of ['stall', 'junk', 'pawn', 'clerk'])
        for (const n of [1, 5, 16]) {
          const goods = boardOf({ ...setup(), station: st }).filter((r) => r.buy !== null).map((r) => r.id);
          for (const good of goods) {
            const best = { kind, level: 9, k: 3 };
            for (const [inn, out] of [[best, best], [null, best], [best, null]]) {
              const s = setup(1e7);
              const b = buyGood({ ...s, station: st, good, n, deal: inn });
              const r = sellGood({ ...s, station: st, good, n: b.n, deal: out });
              expect(r.got).toBeLessThanOrEqual(b.paid);
            }
          }
        }
  });
});

describe('a far fight’s shortage in the price', () => {
  // (a system that fights, and a moment its station is short: found by the rules, not chosen)
  const fighter = (() => {
    for (let i = 0; i < 400; i++) {
      const sys = { id: `trade-short-${i}`, hazard: 'pirates' };
      for (let t = 0; t < 900 * 4 * 1000; t += 15000) if (shortOf(sys, 1.7e12 + t)) return { sys, t: 1.7e12 + t };
    }
    return null;
  })();

  it('sells and buys a war good at the shortage’s multiplier while it’s short, and nothing else', () => {
    expect(fighter).toBeTruthy();
    const plain = createMarket();
    const short = createMarket();
    short.setSystems((id) => (id === station.stationId ? fighter.sys : null));
    const at = (m, good) => priceAt(m, station, good, { sector: station.sector, pocket: null }, fighter.t);
    const base = at(plain, 'cells');
    const got = at(short, 'cells');
    expect(got.sell).toBeGreaterThan(base.sell);
    expect(got.sell / base.sell).toBeCloseTo(SHORTAGE.mul, 1);
    expect(at(short, 'iron')).toEqual(at(plain, 'iron'));
    expect(shortAt(short, station, 'cells', fighter.t)).toMatchObject({ mul: SHORTAGE.mul });
    expect(shortAt(short, station, 'iron', fighter.t)).toBe(null);
    expect(shortAt(plain, station, 'cells', fighter.t)).toBe(null);
  });

  it('ends as the fight goes out: short a moment before, and neither the price nor the nearest you know counts it after', () => {
    const m = createMarket();
    m.setSystems(() => fighter.sys);
    const { until } = shortOf(fighter.sys, fighter.t);
    expect(shortAt(m, station, 'cells', until - 1)).toMatchObject({ mul: SHORTAGE.mul, until });
    expect(shortAt(m, station, 'cells', until)).toBe(null);
    const known = [{ ...station, label: 'Short one' }];
    const live = (t) => (st) => shortAt(m, st, 'cells', t);
    expect(bestKnown('cells', known, { sector: station.sector, pocket: null }, { liveOf: live(until - 1) })?.short).toMatchObject({ until });
    const after = bestKnown('cells', known, { sector: station.sector, pocket: null }, { liveOf: live(until) });
    expect(after?.short).toBeUndefined();
  });

  it('takes the larger of a hail’s shock and the shortage, never their product', () => {
    const m = createMarket();
    m.setSystems(() => fighter.sys);
    const at = () => priceAt(m, station, 'cells', { sector: station.sector, pocket: null }, fighter.t).sell;
    const short = at();
    m.shock(station.stationId, 'cells', 1.1, fighter.t + 600000);
    expect(at()).toBe(short); // (the smaller shock: the shortage holds)
    m.shock(station.stationId, 'cells', 1.6, fighter.t + 600000);
    const shocked = at();
    const plain = createMarket();
    plain.shock(station.stationId, 'cells', 1.6, fighter.t + 600000);
    expect(shocked).toBe(priceAt(plain, station, 'cells', { sector: station.sector, pocket: null }, fighter.t).sell);
  });
});
