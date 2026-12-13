import { describe, expect, it } from 'vitest';
import { createEconomy } from '../economy';
import { JOBS, ORDER, accept, deliverAt, lapse, offersAt, orderAt, ordersKnown, payOf, takeOrder } from './contracts';
import { GOODS } from './goods';
import { STATION_TYPES } from './stations';
import { createMarket } from './store';
import { placeMarket, priceAt } from './trade';

const T = 5e9;
const home = placeMarket('home');
const post = placeMarket('starwars');
const citadel = placeMarket('citadel');
const places = [home, post, citadel];
const rich = () => {
  const e = createEconomy();
  e.credit(100000, 'test');
  return e;
};

describe('a station’s delivery contracts', () => {
  it('offers a few loads of what it sells, the same all hour, never to itself', () => {
    const market = createMarket();
    const a = offersAt({ market, station: home, places, t: T });
    expect(a.length).toBe(JOBS.offers);
    expect(offersAt({ market, station: home, places, t: T + 1000 })).toEqual(a);
    for (const o of a) {
      expect(o.to).not.toBe('home');
      expect(o.n).toBeGreaterThanOrEqual(JOBS.n[0]);
      expect(o.n).toBeLessThanOrEqual(JOBS.n[1]);
      expect(o.pay).toBeGreaterThanOrEqual(JOBS.payMin);
      expect(o.deposit).toBeGreaterThan(0);
    }
    expect(offersAt({ market, station: home, places: [home], t: T })).toEqual([]);
  });

  it('never offers the same load to the same station twice in an hour', () => {
    const market = createMarket();
    let alike = 0;
    for (let h = 0; h < 400; h++) {
      const a = offersAt({ market, station: home, places, t: T + h * JOBS.hour });
      expect(a.length).toBeLessThanOrEqual(JOBS.offers);
      const keys = a.map((o) => `${o.to}|${o.good}`);
      expect(new Set(keys).size).toBe(keys.length);
      alike += JOBS.offers - a.length;
    }
    // (a repeat takes another good: the board is short only where a rare good was rolled)
    expect(alike).toBeLessThan(400 * JOBS.offers * 0.2);
  });

  it('pays more for further and for more dangerous', () => {
    expect(payOf(500, 6, 0)).toBeGreaterThan(payOf(500, 1, 0));
    expect(payOf(500, 3, 0.8)).toBeGreaterThan(payOf(500, 3, 0));
    expect(payOf(10, 1, 0)).toBe(JOBS.payMin);
  });

  it('takes the deposit, loads the goods, and pays it back with the pay on delivery in time', () => {
    const market = createMarket();
    const economy = rich();
    const offer = offersAt({ market, station: home, places, t: T })[0];
    const before = economy.credits;
    expect(accept({ market, economy, crew: 'rv', room: 16, offer, station: home, t: T })).toEqual({ ok: true });
    expect(economy.credits).toBe(before - offer.deposit);
    expect(market.hold('rv', 16).count(offer.good)).toBe(offer.n);
    expect(offersAt({ market, station: home, places, t: T }).some((o) => o.id === offer.id)).toBe(false); // (taken: off the board)
    // at the wrong station: nothing
    const wrong = places.find((p) => p.stationId !== offer.to);
    expect(deliverAt({ market, economy, crew: 'rv', room: 16, station: wrong, t: T + 1000 })).toEqual([]);
    const dest = places.find((p) => p.stationId === offer.to);
    const done = deliverAt({ market, economy, crew: 'rv', room: 16, station: dest, t: T + 60000 });
    expect(done).toHaveLength(1);
    expect(done[0].paid).toBe(offer.deposit + offer.pay);
    expect(economy.credits).toBe(before + offer.pay);
    expect(market.hold('rv', 16).count(offer.good)).toBe(0);
    expect(market.jobs()).toEqual([]);
  });

  it('refuses a load with no room, no credits, or too many on already', () => {
    const market = createMarket();
    const offers = offersAt({ market, station: home, places, t: T });
    expect(accept({ market, economy: rich(), crew: 'xwing', room: 1, offer: offers[0], station: home, t: T }).why).toBe('room');
    expect(accept({ market, economy: createEconomy(), crew: 'rv', room: 64, offer: offers[0], station: home, t: T }).why).toBe('credits');
    const economy = rich();
    for (const o of offers) accept({ market, economy, crew: 'rv', room: 64, offer: o, station: home, t: T });
    const more = offersAt({ market, station: post, places, t: T })[0];
    expect(accept({ market, economy, crew: 'rv', room: 64, offer: more, station: post, t: T }).why).toBe('most');
    expect(accept({ market, economy, crew: 'rv', room: 64, offer: offers[0], station: home, t: T }).why).toBe('taken');
  });

  it('drops a late job: the goods are yours at the deposit’s price, the pay’s lost', () => {
    const market = createMarket();
    const economy = rich();
    const offer = offersAt({ market, station: home, places, t: T })[0];
    accept({ market, economy, crew: 'rv', room: 16, offer, station: home, t: T });
    const late = T + offer.minutes * 60 * 1000 + 1;
    const dest = places.find((p) => p.stationId === offer.to);
    expect(deliverAt({ market, economy, crew: 'rv', room: 16, station: dest, t: late })).toEqual([]);
    expect(lapse(market, late).map((j) => j.id)).toEqual([offer.id]);
    expect(market.jobs()).toEqual([]);
    expect(market.hold('rv', 16).count(offer.good)).toBe(offer.n);
  });

  it('gives a pocket universe’s market its own clock', () => {
    const market = createMarket();
    const offers = [];
    for (let h = 0; h < 40 && !offers.some((o) => o.toPocket === 'curve'); h++) offers.push(...offersAt({ market, station: home, places, t: T + h * JOBS.hour }));
    const curve = offers.find((o) => o.toPocket === 'curve');
    expect(curve).toBeTruthy();
    expect(curve.minutes).toBe(JOBS.minutesBase + JOBS.minutesPocket);
    expect(citadel.pocket).toBe('curve');
    const back = offersAt({ market, station: citadel, places: [home], t: T })[0];
    expect(back).toMatchObject({ to: 'home', toPocket: 'main', minutes: JOBS.minutesBase + JOBS.minutesPocket });
  });
});

describe('a station’s order for what it needs', () => {
  const at = (type, id = `test:${type}`) => ({ stationId: id, label: `${type} post`, sector: [2, 0, 1], pocket: null, area: { id: 'core', kind: 'core', danger: 0, richness: 0, d: 2 }, type });
  // (the first hour from T a station posts an order in)
  const hourWith = (market, station) => {
    for (let h = 0; h < 48; h++) {
      const o = orderAt({ market, station, t: T + h * JOBS.hour });
      if (o) return { o, t: T + h * JOBS.hour };
    }
    return null;
  };

  it('asks now and then for a refined or made good it needs, a few of it, for its price here and a premium', () => {
    const market = createMarket();
    const station = at('military');
    const { o, t } = hourWith(market, station);
    expect(o).toMatchObject({ kind: 'order', from: station.stationId, to: station.stationId, deposit: 0, minutes: ORDER.minutes });
    expect(STATION_TYPES.military.needs).toContain(o.good);
    expect(['refined', 'made']).toContain(GOODS[o.good].family);
    expect(o.n).toBeGreaterThanOrEqual(ORDER.n[0]);
    expect(o.n).toBeLessThanOrEqual(ORDER.n[1]);
    expect(o.pay).toBe(Math.round(o.n * priceAt(market, station, o.good, { sector: station.sector, pocket: null }, t).sell * ORDER.premium));
    expect(orderAt({ market, station, t: t + 1000 })).toEqual(o);
    // (one an hour at most, and not every hour)
    const hours = Array.from({ length: 48 }, (_, h) => orderAt({ market, station, t: T + h * JOBS.hour }));
    expect(hours.filter(Boolean).length).toBeGreaterThan(0);
    expect(hours.filter(Boolean).length).toBeLessThan(48);
  });

  it('never comes from a station that needs no refined or made good', () => {
    const market = createMarket();
    for (let h = 0; h < 24; h++) expect(orderAt({ market, station: at('farming'), t: T + h * JOBS.hour })).toBe(null);
  });

  it('takes nothing to take on, and pays its price and premium once it’s brought', () => {
    const market = createMarket();
    const economy = rich();
    const station = at('military');
    const { o, t } = hourWith(market, station);
    expect(accept({ market, economy, crew: 'rv', room: 20, offer: o, station, t })).toEqual({ ok: true });
    expect(economy.credits).toBe(100000);
    expect(market.hold('rv', 20).count(o.good)).toBe(0);
    expect(market.jobs()).toEqual([expect.objectContaining({ id: o.id, kind: 'order', deposit: 0, pay: o.pay })]);
    expect(orderAt({ market, station, t })).toBe(null);
    expect(deliverAt({ market, economy, crew: 'rv', room: 20, station, t: t + 1000 })).toEqual([]);
    market.hold('rv', 20).add(o.good, o.n);
    const done = deliverAt({ market, economy, crew: 'rv', room: 20, station, t: t + 2000 });
    expect(done).toEqual([{ job: expect.objectContaining({ id: o.id }), paid: o.pay }]);
    expect(economy.credits).toBe(100000 + o.pay);
    expect(market.hold('rv', 20).count(o.good)).toBe(0);
  });

  it('keeps an order an order through a save', () => {
    const saved = {};
    const saves = { register() {}, get: (k, d) => saved[k] ?? d, set: (k, v) => (saved[k] = JSON.parse(JSON.stringify(v))) };
    const a = createMarket({ saves, later: (fn) => fn() });
    const station = at('military');
    const { o, t } = hourWith(a, station);
    accept({ market: a, economy: rich(), crew: 'rv', room: 20, offer: o, station, t });
    expect(createMarket({ saves }).jobs()[0]).toMatchObject({ id: o.id, kind: 'order' });
  });
});

describe('the orders at the stations you know, seen and taken from afar', () => {
  const at = (type, id, sector) => ({ stationId: id, label: `${id} post`, sector, pocket: null, area: { id: 'core', kind: 'core', danger: 0, richness: 0, d: 2 }, type });
  // (an hour in which every one of these stations posts an order)
  const stations = [at('military', 'm1', [8, 0, 0]), at('industry', 'i1', [2, 0, 1]), at('military', 'm2', [4, 0, -3])];
  const hourAll = (market) => {
    for (let h = 0; h < 400; h++) if (stations.every((s) => orderAt({ market, station: s, t: T + h * JOBS.hour }))) return T + h * JOBS.hour;
    return null;
  };

  it('lists this hour’s orders at the known stations and the hand-made markets, nearest first, none twice', () => {
    const market = createMarket();
    for (const s of stations) market.know(s, T);
    const t = hourAll(market);
    expect(t).not.toBe(null);
    const list = ordersKnown({ market, places: [stations[1]], from: { sector: [0, 0, 0], pocket: null }, t });
    expect(list.map((x) => x.station.stationId)).toEqual(['i1', 'm2', 'm1']);
    expect(list.map((x) => x.d)).toEqual([2, 4, 8]);
    for (const x of list) expect(x.order).toEqual(orderAt({ market, station: x.station, t }));
    // (from nowhere in particular: the best paid first)
    const pays = ordersKnown({ market, t }).map((x) => x.order.pay);
    expect(pays).toEqual([...pays].sort((a, b) => b - a));
  });

  it('takes an order as it was shown, from afar, and pays it on docking', () => {
    const market = createMarket();
    const economy = rich();
    for (const s of stations) market.know(s, T);
    const t = hourAll(market);
    const { station, order } = ordersKnown({ market, t })[0];
    expect(takeOrder({ market, economy, crew: 'rv', room: 20, station, offer: order, t: t + 60000 })).toEqual({ ok: true });
    expect(market.jobs()).toEqual([expect.objectContaining({ id: order.id, good: order.good, n: order.n, pay: order.pay })]);
    expect(ordersKnown({ market, t }).some((x) => x.order.id === order.id)).toBe(false);
    market.hold('rv', 20).add(order.good, order.n);
    expect(deliverAt({ market, economy, crew: 'rv', room: 20, station, t: t + 120000 })).toEqual([{ job: expect.objectContaining({ id: order.id }), paid: order.pay }]);
  });

  it('never takes a different order than the one shown: the hour turned, or it’s taken, it’s gone', () => {
    const market = createMarket();
    const economy = rich();
    for (const s of stations) market.know(s, T);
    const t = hourAll(market);
    const { station, order } = ordersKnown({ market, t })[0];
    // (seen at the hour's last second, taken at the next hour's first)
    const last = t - (t % JOBS.hour) + JOBS.hour - 1000;
    const seen = orderAt({ market, station, t: last });
    expect(takeOrder({ market, economy, crew: 'rv', room: 20, station, offer: seen, t: last + 2000 })).toEqual({ ok: false, why: 'gone' });
    expect(market.jobs()).toEqual([]);
    expect(takeOrder({ market, economy, crew: 'rv', room: 20, station, offer: order, t })).toEqual({ ok: true });
    expect(takeOrder({ market, economy, crew: 'rv', room: 20, station, offer: order, t })).toEqual({ ok: false, why: 'gone' });
    expect(takeOrder({ market, economy, crew: 'rv', room: 20, station, offer: { ...order, n: order.n + 1 }, t })).toEqual({ ok: false, why: 'gone' });
  });
});

