import { describe, expect, it } from 'vitest';
import { FLAVOUR, flavourOf } from './eventFlavour';
import { EVENTS } from './director';
import { REGION_KINDS } from '../../lib/space/regions';

describe('what a region makes likelier', () => {
  it('names only events the director has, and a flavour for every region kind', () => {
    for (const [kind, table] of Object.entries(FLAVOUR)) for (const id of Object.keys(table)) expect(EVENTS[id], `${kind} ${id}`).toBeTruthy();
    for (const k of REGION_KINDS) expect(FLAVOUR[k.id], k.id).toBeTruthy();
  });

  it('changes nothing with no region, or in the Core', () => {
    for (const [id, e] of Object.entries(EVENTS)) {
      expect(flavourOf(null)(id, e)).toBe(1);
      expect(flavourOf({ kind: 'core', danger: 0 })(id, e)).toBe(1);
    }
  });

  it('brings the hunters to a pirate haven and the comets to the Rime', () => {
    const haven = flavourOf({ kind: 'haven', danger: 0 });
    const ice = flavourOf({ kind: 'ice', danger: 0 });
    expect(haven('bounty', EVENTS.bounty)).toBeGreaterThan(2);
    expect(ice('comet', EVENTS.comet)).toBeGreaterThan(2);
    expect(ice('bounty', EVENTS.bounty)).toBe(1);
  });

  it('makes what comes after you likelier the more dangerous the region, and leaves the sights be', () => {
    const calm = flavourOf({ kind: 'deep', danger: 0 });
    const wild = flavourOf({ kind: 'deep', danger: 1 });
    expect(wild('hunt', EVENTS.hunt)).toBeCloseTo(calm('hunt', EVENTS.hunt) * 2, 9);
    expect(wild('comet', EVENTS.comet)).toBe(calm('comet', EVENTS.comet));
  });

  it('gives every event the director has a place it’s likelier, and every region something it keeps away', () => {
    const named = new Set(Object.values(FLAVOUR).flatMap((t) => Object.keys(t)));
    for (const id of Object.keys(EVENTS)) expect(named.has(id), id).toBe(true);
    for (const [kind, table] of Object.entries(FLAVOUR)) {
      expect(Math.max(...Object.values(table)), kind).toBeGreaterThan(1.5);
      expect(Math.min(...Object.values(table)), kind).toBeLessThan(1);
    }
  });

  it('sends the herds through the reefs and the Quiet, the derelicts to the graveyards, the traders to the forges', () => {
    const at = (kind) => flavourOf({ kind, danger: 0 });
    expect(at('reef')('migration', EVENTS.migration)).toBeGreaterThan(at('forge')('migration', EVENTS.migration) * 4);
    expect(at('cradle')('bloom', EVENTS.bloom)).toBeGreaterThan(2);
    expect(at('grave')('derelict', EVENTS.derelict)).toBeGreaterThan(2);
    expect(at('forge')('trader', EVENTS.trader)).toBeGreaterThan(at('deep')('trader', EVENTS.trader) * 4);
    expect(at('ice')('cometpass', EVENTS.cometpass)).toBeGreaterThan(2);
    expect(at('deep')('tidal', EVENTS.tidal)).toBeGreaterThan(1);
  });
});
