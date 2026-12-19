import { describe, expect, it } from 'vitest';
import { RADIO, beaconsFrom, bearingOf, freqOf, readout, tune } from './radio';

const ship = { x: 0, y: 0, z: 0, heading: 0 }; // (heading 0 looks along −z)

describe('the radio scanner', () => {
  it('reads a bearing off the nose, clockwise', () => {
    expect(bearingOf(ship, [0, 0, -10])).toBeCloseTo(0, 6);
    expect(bearingOf(ship, [10, 0, 0])).toBeCloseTo(90, 6);
    expect(bearingOf(ship, [0, 0, 10])).toBeCloseTo(180, 6);
    expect(bearingOf(ship, [-10, 0, 0])).toBeCloseTo(270, 6);
    // (turned a quarter to the left, heading π/2 looks along −x: what was off the port beam is dead ahead)
    expect(bearingOf({ ...ship, heading: Math.PI / 2 }, [-10, 0, 0])).toBeCloseTo(0, 6);
  });

  it('gives each place its own channel in the band, the same each time', () => {
    const f = freqOf('tatooine');
    expect(f).toBe(freqOf('tatooine'));
    expect(f).toBeGreaterThanOrEqual(RADIO.lo);
    expect(f).toBeLessThan(RADIO.hi);
    expect(Math.abs(Math.round((f - RADIO.lo) / RADIO.step) * RADIO.step - (f - RADIO.lo))).toBeLessThan(1e-9);
    expect(freqOf('hoth')).not.toBe(f);
  });

  it('lists the nearest places first, no more than its count, skipping the nameless', () => {
    const places = Array.from({ length: 9 }, (_, i) => ({ id: `p${i}`, name: `Place ${i}`, at: [0, 0, -(9 - i) * 100] }));
    places.push({ id: 'blank', at: [0, 0, -1] });
    const list = beaconsFrom({ ship, places });
    expect(list).toHaveLength(RADIO.count);
    expect(list[0].id).toBe('p8');
    for (let i = 1; i < list.length; i++) expect(list[i].dist).toBeGreaterThanOrEqual(list[i - 1].dist);
    expect(beaconsFrom({ ship: null, places })).toEqual([]);
  });

  it('reads the rise above the ship’s level', () => {
    const [b] = beaconsFrom({ ship, places: [{ id: 'up', name: 'Up', at: [0, 100, -100] }] });
    expect(b.rise).toBeCloseTo(45, 6);
    expect(readout(b)).toEqual({ name: 'Up', freq: `${b.freq.toFixed(3)} MHz`, bearing: '000°', rise: '+45°' });
    expect(readout({ ...b, rise: -7.4, bearing: 359.7 }).rise).toBe('−7°');
    expect(readout({ ...b, bearing: 359.7 }).bearing).toBe('000°');
    expect(readout(null)).toBeNull();
  });

  it('tunes round the list both ways', () => {
    expect(tune(0, 4, 1)).toBe(1);
    expect(tune(3, 4, 1)).toBe(0);
    expect(tune(0, 4, -1)).toBe(3);
    expect(tune(2, 0, 1)).toBe(0);
  });
});
