import { describe, expect, it } from 'vitest';
import { createEconomy } from '../economy';
import { createMarket } from '../market/store';
import { placeMarket } from '../market/trade';
import { deliverHere, dumpOne, haggleHour, onDock, takeOffer } from './marketPress';

// A press in the dock's Market tab at the moment it's pressed, not the tab's: the tab draws at its `now`, up to 5 s
// old (MarketTab.jsx), and its presses were handed that moment. Each press here is fed the tab's old moment as
// MarketTab hands it (args.t) and a clock reading the press's own; what it does must be the clock's.

const PRESS = 5e9;
const TAB = PRESS - 5000; // (the tab's moment: drawn 5 s before the press)
const station = placeMarket('home');
const world = () => {
  const economy = createEconomy();
  economy.credit(5000, 'test');
  const market = createMarket({ now: () => PRESS });
  return { economy, market, crew: 'rv', room: 16, station, t: TAB, now: () => PRESS };
};
const job = (a, until) => a.market.addJob({ id: 'j1', kind: 'order', from: 'home', to: station.stationId, toLabel: 'home', good: 'alloys', n: 1, deposit: 0, pay: 50, until });

describe('a press in the dock’s Market tab, at its own moment', () => {
  it('refuses a delivery tried 2 s past its deadline, though the tab’s moment was before it', () => {
    const a = world();
    job(a, PRESS - 2000); // (due 3 s after the tab was drawn, 2 s before the press)
    a.market.hold('rv', 16).add('alloys', 1, { sector: [0, 0, 0], pocket: null });
    const credits = a.economy.credits;
    expect(deliverHere(a)).toEqual([]);
    expect(a.economy.credits).toBe(credits);
    expect(a.market.hold('rv', 16).count('alloys')).toBe(1);
  });

  it('delivers one pressed before its deadline', () => {
    const a = world();
    job(a, PRESS + 2000);
    a.market.hold('rv', 16).add('alloys', 1, { sector: [0, 0, 0], pocket: null });
    expect(deliverHere(a).map((d) => d.paid)).toEqual([50]);
  });

  it('takes an order with its time counted from the press', () => {
    const a = world();
    const offer = { id: 'o1', kind: 'order', from: 'home', to: station.stationId, toLabel: 'home', good: 'alloys', n: 1, deposit: 0, pay: 50, minutes: 60 };
    expect(takeOffer({ ...a, offer })).toEqual({ ok: true });
    expect(a.market.jobs()[0].until).toBe(PRESS + 60 * 60000);
  });

  it('on docking, lets go of a job gone late since the tab’s moment and delivers none of it', () => {
    const a = world();
    job(a, PRESS - 2000);
    a.market.hold('rv', 16).add('alloys', 1, { sector: [0, 0, 0], pocket: null });
    const r = onDock(a);
    expect(r.late.map((j) => j.id)).toEqual(['j1']);
    expect(r.done).toEqual([]);
    expect(a.market.jobs()).toEqual([]);
  });

  it('works a haggle in the press’s hour, the tab drawn in the hour before', () => {
    const H = 3600 * 1000;
    const press = 1400 * H + 1000; // (a second into an hour)
    expect(haggleHour(() => press, press - 5000)).toBe(1400);
  });

  it('dumps a unit, as before: there’s no time in it', () => {
    const a = world();
    a.market.hold('rv', 16).add('scrap', 2, { sector: [0, 0, 0], pocket: null });
    expect(dumpOne({ ...a, good: 'scrap', n: 1 })).toBe(1);
    expect(a.market.hold('rv', 16).count('scrap')).toBe(1);
  });
});
