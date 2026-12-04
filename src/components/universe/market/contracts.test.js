import { describe, expect, it } from 'vitest';
import { createEconomy } from '../economy';
import { JOBS, accept, deliverAt, lapse, offersAt, payOf } from './contracts';
import { createMarket } from './store';
import { placeMarket } from './trade';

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
