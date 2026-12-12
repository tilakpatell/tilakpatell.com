import { describe, expect, it } from 'vitest';
import { CRUISE_CADENCE, CRUISE_MOST, PLANS, cruiseCadence, cruiseLeft, flashAt, phaseAt, plan, skipTo, throttleAt } from './timeline';
import { VEHICLES, firstVehicle, parseVehicle, stepVehicle, vehicleById } from './vehicles';

describe('launch timeline', () => {
  it('has a plan for every vehicle, in order', () => {
    for (const v of VEHICLES) {
      const p = PLANS[v.id];
      expect(p).toBeTruthy();
      expect(0).toBeLessThan(p.spool);
      expect(p.spool).toBeLessThan(p.peak);
      expect(p.peak).toBeLessThan(p.end);
    }
    expect(plan('nope')).toBe(PLANS.falcon);
  });

  it('walks through the phases', () => {
    const p = PLANS.falcon;
    expect(phaseAt(p, 0).name).toBe('spool');
    expect(phaseAt(p, p.spool).name).toBe('go');
    expect(phaseAt(p, p.peak).name).toBe('out');
    expect(phaseAt(p, p.end).name).toBe('done');
    expect(phaseAt(p, (p.spool + p.peak) / 2).k).toBeCloseTo(0.5);
  });

  it('flashes at the peak and nowhere near the start', () => {
    for (const p of Object.values(PLANS)) {
      expect(flashAt(p, 0)).toBe(0);
      expect(flashAt(p, p.spool)).toBe(0);
      expect(flashAt(p, p.peak)).toBe(1);
      expect(flashAt(p, p.end)).toBe(0);
      expect(flashAt(p, (p.peak + p.end) / 2)).toBeGreaterThan(0);
    }
  });

  it('only ever speeds up until the peak', () => {
    for (const p of Object.values(PLANS)) {
      let last = -1;
      for (let t = 0; t <= p.peak; t += 25) {
        const v = throttleAt(p, t);
        expect(v).toBeGreaterThanOrEqual(last);
        last = v;
      }
      expect(throttleAt(p, p.peak)).toBe(1);
    }
  });

  it('skips on to just before the flash, never back', () => {
    const p = PLANS.rv;
    expect(skipTo(p, 0)).toBe(p.peak - 350);
    expect(skipTo(p, p.peak - 100)).toBe(p.peak - 100);
    expect(skipTo(p, p.end + 5)).toBe(p.end + 5);
  });

  it('cruises inside the jump, past its snap and before the flash starts', () => {
    for (const id of ['falcon', 'xwing', 'cruiser']) {
      const p = PLANS[id];
      expect(p.cruise).toBeGreaterThan(p.spool);
      expect(flashAt(p, p.cruise)).toBe(0);
      // (a skip with the universe still being made goes to the cruise, not past it)
      expect(skipTo(p, 0, { cruise: true })).toBe(p.cruise);
      expect(skipTo(p, p.cruise + 50, { cruise: true })).toBe(p.cruise + 50);
      expect(skipTo(p, 0)).toBe(p.peak - 350);
    }
    // the RV's own drive is long enough: it has none, and skips as it did
    expect(PLANS.rv.cruise).toBeUndefined();
    expect(skipTo(PLANS.rv, 0, { cruise: true })).toBe(PLANS.rv.peak - 350);
  });

  it('cruises only as long as the universe is still being made, and not for ever', () => {
    expect(cruiseLeft({ since: 0, now: 500, made: false })).toBe(CRUISE_MOST - 500);
    expect(cruiseLeft({ since: 0, now: 500, made: true })).toBe(0);
    expect(cruiseLeft({ since: 1000, now: 1000 + CRUISE_MOST + 1, made: false })).toBe(0);
    expect(cruiseLeft({ since: 0, now: -5, made: false })).toBe(CRUISE_MOST);
  });
});

describe('vehicles', () => {
  it('knows its own', () => {
    expect(vehicleById('rv').short).toBe('RV');
    expect(parseVehicle('falcon')).toBe('falcon');
    expect(parseVehicle('tardis')).toBe(null);
    expect(parseVehicle(undefined)).toBe(null);
  });

  it('opens in the Falcon first, then somewhere new each time', () => {
    expect(firstVehicle(null)).toBe('falcon');
    for (const last of VEHICLES.map((v) => v.id)) {
      for (const r of [0, 0.4, 0.99]) {
        const next = firstVehicle(last, () => r);
        expect(next).not.toBe(last);
        expect(parseVehicle(next)).toBe(next);
      }
    }
  });

  it('steps round the picker both ways', () => {
    expect(stepVehicle('falcon', 1)).toBe(VEHICLES[1].id);
    expect(stepVehicle('falcon', -1)).toBe(VEHICLES[VEHICLES.length - 1].id);
    expect(stepVehicle(VEHICLES[VEHICLES.length - 1].id, 1)).toBe('falcon');
  });

  it('in a cruise, draws a beat less often only while its frames are held up, and never past CRUISE_CADENCE', () => {
    const beat = 1000 / 60;
    expect(cruiseCadence(beat, beat, 1)).toBe(1);
    expect(cruiseCadence(beat * 1.4, beat, 1)).toBe(1);
    expect(cruiseCadence(beat * 1.6, beat, 1)).toBe(2);
    expect(cruiseCadence(beat * 2, beat, 2)).toBe(2);
    expect(cruiseCadence(280, beat, 2)).toBe(3);
    expect(cruiseCadence(280, beat, CRUISE_CADENCE)).toBe(CRUISE_CADENCE);
  });
});

