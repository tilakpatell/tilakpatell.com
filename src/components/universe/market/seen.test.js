import { describe, expect, it } from 'vitest';
import { createSaves } from '../../../runtime/saves';
import { spaceId } from '../../../lib/space/address.js';
import { STATION_BASE } from '../../expanse/shared/gen';
import { offersAt, orderAt, ordersKnown } from './contracts';
import { eventShock } from './events';
import { createMarket, MARKET_KEY, SEEN_KEEP } from './store';
import { dearAt, priceAt, shortAt, stationFor } from './trade';
import { STATION_TYPES } from './stations';
import { bestKnown } from './wanted';
import { CARGO_TAB, MARKET } from '../words';

const memory = (init = {}) => {
  const m = new Map(Object.entries(init).map(([k, v]) => [k, JSON.stringify(v)]));
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const open = (local, t = 1000) => createMarket({ saves: createSaves({ local, session: memory() }), now: () => t, later: (fn) => (fn(), 1), cancel: () => {} });
const idAt = (cube, i) => spaceId(cube, { wonder: STATION_BASE + i });
const T = 5e9;

describe('a station the scan charted', () => {
  it('is known as charted, its kind and area worked out from its id as stationFor does', () => {
    const m = createMarket({ now: () => T });
    const id = idAt([4, 0, 2], 3);
    m.see([{ id, label: 'Selumenclix Station' }]);
    const [k] = m.known();
    const made = stationFor({ id, cube: [4, 0, 2] });
    expect(k).toMatchObject({ stationId: id, label: 'Selumenclix Station', sector: [4, 0, 2], type: made.type, seen: true });
    expect(k.area.id).toBe(made.area.id);
  });

  it('is one row a station: a re-scan moves it on, never adds a second', () => {
    let t = T;
    const m = createMarket({ now: () => t });
    const a = idAt([1, 0, 0], 0);
    const b = idAt([2, 0, 0], 1);
    m.see([{ id: a, label: 'A' }, { id: b, label: 'B' }]);
    t += 1000;
    m.see([{ id: a, label: 'A' }]);
    m.see({ id: a, label: 'A' });
    const ids = m.known().map((s) => s.stationId);
    expect(ids).toEqual([a, b]); // (a, scanned again, the newer of the two; still once)
  });

  it('turns into a docked row when you dock there, one row, and a docked one is never charted again', () => {
    const m = createMarket({ now: () => T });
    const id = idAt([1, 0, 0], 0);
    m.see([{ id, label: 'A' }]);
    m.know({ ...stationFor({ id, cube: [1, 0, 0] }), label: 'A' });
    expect(m.known().filter((s) => s.stationId === id)).toHaveLength(1);
    expect(m.known()[0].seen).toBeUndefined();
    m.see([{ id, label: 'A' }]);
    expect(m.known().filter((s) => s.stationId === id)).toHaveLength(1);
    expect(m.known()[0].seen).toBeUndefined();
  });

  it('keeps SEEN_KEEP at most, the oldest charted let go, a docked one never pushed out by them', () => {
    let t = T;
    const m = createMarket({ now: () => t });
    m.know({ ...stationFor({ id: idAt([0, 0, 1], 0), cube: [0, 0, 1] }), label: 'Docked' });
    for (let i = 0; i < SEEN_KEEP + 5; i++) {
      t += 1000;
      m.see([{ id: idAt([i + 1, 0, 0], 0), label: `S${i}` }]);
    }
    const known = m.known();
    expect(known.filter((s) => s.seen)).toHaveLength(SEEN_KEEP);
    expect(known.some((s) => s.label === 'S0')).toBe(false);
    expect(known.some((s) => s.label === `S${SEEN_KEEP + 4}`)).toBe(true);
    expect(known[0].label).toBe('Docked');
  });

  it('is saved as its id, name and time alone, read back whole, and an older save without it loads', () => {
    const local = memory();
    const a = open(local, T);
    const id = idAt([4, 0, 2], 3);
    a.see([{ id, label: 'Selumenclix Station' }]);
    a.changed();
    expect(JSON.parse(local.m.get(MARKET_KEY)).data.seen).toEqual([[id, 'Selumenclix Station', T]]);
    const b = open(local, T + 1);
    expect(b.known()).toEqual(a.known());
    const old = open(memory({ [MARKET_KEY]: { v: 1, data: { yours: {}, known: {} } } }), T);
    expect(old.known()).toEqual([]);
    const junk = open(memory({ [MARKET_KEY]: { v: 1, data: { seen: [['not an id', 'x', 1], [id, 'y', 'z'], 7] } } }), T);
    expect(junk.known()).toEqual([]);
  });

  it('keeps tp-market small with SEEN_KEEP charted', () => {
    const local = memory();
    const m = open(local, T);
    m.see(Array.from({ length: SEEN_KEEP }, (_, i) => ({ id: idAt([30 + i, -4, 12], 17), label: 'Thalassavarenix Station' })));
    m.changed();
    const bytes = local.m.get(MARKET_KEY).length;
    expect(bytes).toBeLessThan(8 * 1024);
    // (the rows whole, as a docked station's are kept, would be more than that)
    const whole = JSON.stringify(m.known().map((k) => ({ ...k, seen: undefined }))).length;
    expect(whole).toBeGreaterThan(8 * 1024);
  });

  it('shows its plain price: no shock, shortage or dearer, where a docked one shows them', () => {
    const id = idAt([3, 0, 1], 0);
    const docked = stationFor({ id, cube: [3, 0, 1] });
    const seen = { ...docked, seen: true };
    const from = { sector: [3, 0, 1], pocket: null };
    const plain = priceAt(createMarket({ now: () => T }), docked, 'munitions', from, T + 1000);
    const m = createMarket({ now: () => T });
    m.shock(id, 'munitions', 1.4, T + 600000);
    eventShock({ market: m, id: 'battle', stationId: id, t: T });
    expect(priceAt(m, seen, 'munitions', from, T + 1000)).toEqual(plain);
    expect(priceAt(m, docked, 'munitions', from, T + 1000).sell).toBeGreaterThan(plain.sell);
    expect(dearAt(m, seen, 'munitions', T + 1000)).toBeNull();
    expect(dearAt(m, docked, 'munitions', T + 1000)).not.toBeNull();
    m.setSystems(() => ({ id: 'x', hazard: 'pirates' }));
    expect(shortAt(m, seen, 'munitions', T + 1000)).toBeNull();
  });

  it('is a way there for a good it pays more for, as a docked one is', () => {
    const m = createMarket({ now: () => T });
    const far = idAt([6, 0, 0], 2);
    m.see([{ id: far, label: 'Far Station' }]);
    const st = m.known()[0];
    const good = STATION_TYPES[st.type].needs[0];
    const way = bestKnown(good, m.known(), { sector: [0, 0, 0], pocket: null });
    expect(way.station).toMatchObject({ stationId: far, seen: true });
    expect(way.d).toBe(6);
  });

  it('is said as charted wherever it shows, and a docked one as it was', () => {
    expect(CARGO_TAB.wantedAt('Far Station', 6, null, true)).toBe('Nearest you know: Far Station (charted), 6 sectors off');
    expect(CARGO_TAB.wantedAt('Far Station', 6)).toBe('Nearest you know: Far Station, 6 sectors off');
    expect(CARGO_TAB.best({ sell: 40, label: 'Far Station', seen: true })).toMatch(/at Far Station \(charted\)$/);
    expect(MARKET.tip({ sell: 40, label: 'Far Station', d: 2, seen: true })).toMatch(/at Far Station \(charted\), 2 sectors off$/);
    expect(MARKET.tip({ sell: 40, label: 'Far Station', d: 2 })).toMatch(/at Far Station, 2 sectors off$/);
  });

  it('shows no order of its own till you dock there: a place you know of, not its live state', () => {
    // (a charted station with an order this hour, found by the rules)
    let t = T;
    let pick = null;
    for (let i = 0; i < 400 && !pick; i++) {
      const id = idAt([2 + (i % 7), 0, Math.floor(i / 7)], i % 13);
      const m = createMarket({ now: () => t });
      m.see([{ id, label: `S${i}` }]);
      if (orderAt({ market: m, station: m.known()[0], t })) pick = { id, label: `S${i}`, sector: m.known()[0].sector };
    }
    expect(pick).not.toBeNull();
    const m = createMarket({ now: () => t });
    m.see([pick]);
    expect(ordersKnown({ market: m, from: { sector: [0, 0, 0], pocket: null }, t })).toEqual([]);
    m.know({ ...stationFor({ id: pick.id, cube: pick.sector }), label: pick.label });
    const listed = ordersKnown({ market: m, from: { sector: [0, 0, 0], pocket: null }, t });
    expect(listed.map((x) => x.station.stationId)).toEqual([pick.id]);
  });

  it('may be a delivery’s destination, said charted on the offer and on the job, kept so through a reload', () => {
    const local = memory();
    const m = open(local, T);
    const far = idAt([5, 0, 0], 1);
    m.see([{ id: far, label: 'Far Station' }]);
    const here = stationFor({ id: 'home', cube: [0, 0, 0] });
    const offers = offersAt({ market: m, station: { ...here, label: 'Here' }, places: m.known(), t: T });
    expect(offers.length).toBeGreaterThan(0);
    expect(offers.every((o) => o.to === far && o.toSeen === true)).toBe(true);
    expect(MARKET.offer(offers[0], 'Iron')).toMatch(/to Far Station \(charted\), 5 sectors off$/);
    m.addJob({ id: offers[0].id, from: offers[0].from, to: far, toLabel: 'Far Station', toSeen: true, good: offers[0].good, n: 1, deposit: 0, pay: 10, until: T + 60000 });
    m.changed();
    const back = open(local, T + 1);
    expect(back.jobs()[0].toSeen).toBe(true);
    expect(MARKET.onJob(back.jobs()[0], 'Iron', 1)).toMatch(/to Far Station \(charted\)/);
  });
});
