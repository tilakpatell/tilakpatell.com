import { describe, expect, it } from 'vitest';
import { DESTINATIONS, destinationById } from '../dimensions/destinations';
import { KINDS, METER, METER_OFF, kindOf, meterOf } from './meter';
import { holdReadout } from './hold';
import { dealReadout } from './deal';
import { findReadout } from './find';
import { freezeReadout } from './freeze';
import { powerReadout } from './power';
import { sequenceReadout } from './sequence';
import { climbReadout } from './climb';

describe('one meter for a place’s game', () => {
  it('knows which game a place runs, if any', () => {
    expect(kindOf(destinationById('microverse'))).toBe('power');
    expect(kindOf(destinationById('jerryboree'))).toBe('find');
    expect(kindOf(destinationById('cablestudio'))).toBe('sequence');
    expect(kindOf({ id: 'up', climb: { task: 'up' } })).toBe('climb');
    expect(kindOf(destinationById('customs'))).toBe(null);
    expect(kindOf(null)).toBe(null);
  });

  it('finds no place running two games, so one meter will do', () => {
    for (const d of DESTINATIONS) expect(KINDS.filter((k) => d[k]).length, d.id).toBeLessThanOrEqual(1);
  });

  it('names each game’s meter, and every name’s its own', () => {
    for (const k of KINDS) expect(METER[k], k).toMatchObject({ title: expect.any(String), label: expect.any(String) });
    expect(new Set(KINDS.map((k) => METER[k].title)).size).toBe(KINDS.length);
    expect(METER.power).toEqual({ title: 'The world’s charge', label: 'Charge' });
    expect(METER.find).toEqual({ title: 'Pick-up time', label: 'Time' });
    expect(KINDS).toContain('sequence');
    expect(METER.sequence).toEqual({ title: 'Going live', label: 'Time' });
    // (a new kind goes on the end: the ring to hold, ./hold.js)
    expect(KINDS.slice(-2)).toEqual(['climb', 'hold']);
    expect(METER.hold).toEqual({ title: 'The ring', label: 'Held' });
    expect(METER.climb).toEqual({ title: 'Up the beanstalk', label: 'Height' });
  });

  it('is off as each game’s readout is off, when no game runs', () => {
    expect(METER_OFF).toEqual(powerReadout(null));
    expect(METER_OFF).toEqual(dealReadout(null));
    expect(METER_OFF).toEqual(freezeReadout(null));
    expect(METER_OFF).toEqual(findReadout(null));
    expect(METER_OFF).toEqual(sequenceReadout(null));
    expect(METER_OFF).toEqual(climbReadout(null));
    expect(METER_OFF).toEqual(holdReadout(null));
  });
});

describe('a place’s own meter', () => {
  it('is its kind’s, with the place’s own title, word and icon over it', () => {
    expect(meterOf({ climb: { task: 'x' } })).toEqual({ kind: 'climb', ...METER.climb });
    expect(meterOf({ climb: { task: 'x', meter: { title: 'Bird World’s crystals', label: 'Crystals', icon: 'gem' } } })).toEqual({ kind: 'climb', title: 'Bird World’s crystals', label: 'Crystals', icon: 'gem' });
    expect(meterOf({ deal: { task: 'x', meter: { title: 'The king’s ear' } } })).toEqual({ kind: 'deal', title: 'The king’s ear', label: METER.deal.label });
    expect(meterOf({})).toBe(null);
    expect(meterOf(null)).toBe(null);
  });

  it('names every place’s game its own way: no two titles alike', () => {
    const titles = DESTINATIONS.map(meterOf).filter(Boolean).map((m) => m.title);
    expect(new Set(titles).size).toBe(titles.length);
  });
});
