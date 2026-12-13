import { describe, expect, it } from 'vitest';
import { STATION_BASE, UNIVERSE, fullSector, stationsOf } from '../../expanse/shared/gen';
import { FIGHTS_OUT, fightOf } from '../events/fightsOut';
import { SHORT_DUTY } from '../ships/pacing';
import { SHORTAGE, SHORT_NEAR, minutesLeft, shortMul, shortNews, shortOf, stationSystems, systemIdOf } from './shortage';

const DAY = 86400 * 1000; // (the market's clock, ms; the fights' shared clock is its seconds)
const STEP = 30 * 1000;
const T0 = 1.8e12;
// (the stations within a few rings of the Core and their own systems, as the generator makes them)
const stations = (() => {
  const out = [];
  for (let x = -4; x <= 4; x++)
    for (let z = -4; z <= 4; z++) {
      const sec = fullSector(UNIVERSE, x, 0, z, { things: false });
      for (const st of stationsOf(sec) ?? []) {
        const sys = sec.systems.find((s) => s.id === st.system);
        if (sys) out.push({ st, sys });
      }
    }
  return out;
})();
const fights = (sys) => Array.from({ length: FIGHTS_OUT.every / 10 }, (_, k) => fightOf(sys, k * 10)).some(Boolean);
const shareShort = (sys) => {
  let n = 0;
  for (let t = T0; t < T0 + DAY; t += STEP) if (shortOf(sys, t)) n++;
  return n / (DAY / STEP);
};

describe('a station short of war goods while its system fights', () => {
  it('is short a fifth of the day or so where its system fights, never where it doesn’t', () => {
    const fighting = stations.filter(({ sys }) => fights(sys));
    const calm = stations.filter(({ sys }) => !fights(sys));
    expect(fighting.length).toBeGreaterThan(0);
    expect(calm.length).toBeGreaterThan(0);
    for (const { st, sys } of fighting) {
      const k = shareShort(sys);
      expect(k, st.id).toBeGreaterThanOrEqual(0.15);
      expect(k, st.id).toBeLessThanOrEqual(SHORT_DUTY); // (the pacing test's bound, ships/pacing.js: the two held together)
    }
    for (const { sys } of calm.slice(0, 20)) expect(shareShort(sys)).toBe(0);
  });

  it('is never short longer than the pacing test counts on: the worst station’s day at most SHORT_DUTY', () => {
    // (ships/pacing.js's shortageGain bounds the shortage's gain by SHORT_DUTY: the bound and the rule move together)
    const worst = Math.max(...stations.filter(({ sys }) => fights(sys)).map(({ sys }) => shareShort(sys)));
    expect(worst).toBeGreaterThan(0);
    expect(worst).toBeLessThanOrEqual(SHORT_DUTY);
  });

  it('is short only while the fight is on, three cycles in four, until the fight goes out', () => {
    const { sys } = stations.find(({ sys }) => fights(sys));
    let cycles = 0;
    let short = 0;
    let was = false;
    for (let t = T0; t < T0 + DAY; t += STEP) {
      const on = Boolean(fightOf(sys, t / 1000));
      const s = shortOf(sys, t);
      if (s) {
        expect(on).toBe(true);
        expect(s.until).toBeGreaterThan(t);
        expect(s.mul).toBe(SHORTAGE.mul);
      }
      if (on && !was) {
        cycles++;
        if (s) short++;
      }
      was = on;
    }
    expect(cycles).toBeGreaterThan(80);
    expect(short / cycles).toBeGreaterThan(0.6);
    expect(short / cycles).toBeLessThan(0.9);
  });

  it('touches the war goods alone, by the shortage’s multiplier', () => {
    const { sys } = stations.find(({ sys }) => fights(sys));
    let t = T0;
    while (!shortOf(sys, t) && t < T0 + DAY) t += STEP;
    expect(t).toBeLessThan(T0 + DAY);
    for (const g of SHORTAGE.goods) expect(shortMul(sys, g, t)).toBe(SHORTAGE.mul);
    for (const g of ['iron', 'food', 'kyber', 'alloys']) expect(shortMul(sys, g, t)).toBe(1);
    expect(shortMul(null, 'cells', t)).toBe(1);
    expect(shortOf(sys, NaN)).toBe(null);
  });

  it('finds a generated station’s system by its id, and none for a hand-made market', () => {
    const { st, sys } = stations[0];
    const at = systemIdOf(st.id);
    expect(at).toMatchObject({ i: sys.i });
    expect(st.id.startsWith(at.key)).toBe(true);
    expect(systemIdOf('home')).toBe(null);
    expect(systemIdOf('sw:tatooine')).toBe(null);
    expect(systemIdOf(`E:0,0:w${STATION_BASE - 1}`)).toBe(null);
  });
});

describe('the scene’s way from a station to its system', () => {
  it('finds a loaded sector’s system by the station’s id, and none once the sector’s let go', () => {
    const { st, sys } = stations[0];
    const key = systemIdOf(st.id).key;
    let loaded = [key];
    let built = 0;
    const expanse = { loaded: () => loaded, sectors: () => (built++, new Map(loaded.map((k) => [k, { systems: [sys] }]))) };
    const of = stationSystems(expanse);
    expect(of(st.id)).toBe(sys);
    expect(of(st.id)).toBe(sys);
    expect(built).toBe(1); // (the map made once while the same sectors are loaded)
    loaded = [];
    expect(of(st.id)).toBe(null);
    expect(of('home')).toBe(null);
    expect(stationSystems(null)(st.id)).toBe(null);
  });

  it('says the minutes a shortage has left, at least one while it’s on', () => {
    expect(minutesLeft(10 * 60000, 0)).toBe(10);
    expect(minutesLeft(90000, 0)).toBe(2);
    expect(minutesLeft(1000, 0)).toBe(1);
  });
});

describe('the news of a shortage near you', () => {
  it('names the nearest system’s station while it’s short, once a fight, and nothing far off or calm', () => {
    let pick = null;
    for (const x of [-4, -3, -2, -1, 0, 1, 2, 3, 4]) {
      for (const z of [-4, -3, -2, -1, 0, 1, 2, 3, 4]) {
        const sec = fullSector(UNIVERSE, x, 0, z, { things: false });
        const st = (stationsOf(sec) ?? []).find((s) => fights(sec.systems.find((y) => y.id === s.system)));
        if (st) pick = { sec, st, sys: sec.systems.find((y) => y.id === st.system) };
        if (pick) break;
      }
      if (pick) break;
    }
    expect(pick).toBeTruthy();
    let t = T0;
    while (!shortOf(pick.sys, t)) t += STEP;
    const near = { system: pick.sys, sector: pick.sec, dist: 1000 };
    const a = shortNews(near, t);
    expect(a).toMatchObject({ label: pick.st.name, mul: SHORTAGE.mul });
    expect(shortNews(near, t + STEP)?.key ?? a.key).toBe(a.key); // (the same fight, the same news)
    expect(shortNews({ ...near, dist: SHORT_NEAR + 1 }, t)).toBe(null);
    expect(shortNews(null, t)).toBe(null);
    let calm = t;
    while (shortOf(pick.sys, calm)) calm += STEP;
    expect(shortNews(near, calm)).toBe(null);
  });
});
