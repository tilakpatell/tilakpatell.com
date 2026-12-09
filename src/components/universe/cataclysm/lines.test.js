import { describe, expect, it } from 'vitest';
import { PLANET_POWERS } from './arms';
import { PLANET_LINES, planetLinesFor } from './lines';

describe('the crews’ words on their planet powers', () => {
  it('has a line for every crew with a power, for every moment', () => {
    for (const p of Object.values(PLANET_POWERS)) {
      for (const what of ['use', 'ready']) expect(planetLinesFor(p.crew, what)?.length).toBeGreaterThan(0);
      for (const why of ['none', 'empty', 'active']) expect(planetLinesFor(p.crew, 'refuse', why)?.length).toBeGreaterThan(0);
      for (const why of ['shatter', 'vapour', 'swallow', 'crater']) expect(planetLinesFor(p.crew, 'big', why)?.length).toBeGreaterThan(0);
      expect(planetLinesFor(p.crew, 'aim')?.length).toBeGreaterThan(0);
    }
  });

  it('gives Rick words for a star he blows, a nova and a supernova', () => {
    for (const why of ['nova', 'supernova']) expect(planetLinesFor('cruiser', 'big', why)?.length).toBeGreaterThan(0);
  });

  it('keeps each line a speaker and words', () => {
    for (const c of Object.values(PLANET_LINES)) {
      const all = [c.use, c.ready, c.aim, ...Object.values(c.refuse), ...Object.values(c.big)].flat();
      for (const l of all) {
        expect(typeof l[0]).toBe('string');
        expect(l[1].length).toBeGreaterThan(3);
      }
    }
  });

  it('has nothing for a crew with no power, or a moment it doesn’t know', () => {
    expect(planetLinesFor('nobody', 'use')).toBe(null);
    expect(planetLinesFor('rv', 'big', 'nope')).toBe(null);
  });
});
