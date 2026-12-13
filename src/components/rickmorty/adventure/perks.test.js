import { describe, expect, it } from 'vitest';
import { NO_PERKS, PELLET_WORDS, PERKS, PERK_BOUNDS, perkItem, perksOf, withClock, withHits, withLaser, withWindow } from './perks';

const owning = (...ids) => {
  const keys = new Set(ids.map((id) => perkItem(PERKS.find((p) => p.id === id)).key));
  return (key) => keys.has(key);
};

describe('the perks', () => {
  it('are each a wallet item keyed rm:perk:, a tier needing the one before', () => {
    for (const p of PERKS) {
      const item = perkItem(p);
      expect(item.key).toBe(`rm:perk:${p.id}`);
      expect(Number.isInteger(item.price) && item.price > 0).toBe(true);
      if (p.needs) expect(item.needs).toEqual({ owns: `rm:perk:${p.needs}` });
      else expect(item.needs).toBeUndefined();
    }
    expect(new Set(PERKS.map((p) => p.id)).size).toBe(PERKS.length);
  });
  it('have a name and a line of their own', () => {
    for (const p of PERKS) {
      expect(p.name.length).toBeGreaterThan(2);
      expect(p.says).toMatch(/\.$/);
      expect(p.says).not.toMatch(/'/);
    }
  });
  it('cost about an episode’s pay each', () => {
    const cheapest = Math.min(...PERKS.map((p) => p.price));
    expect(cheapest).toBeLessThanOrEqual(300);
  });
});

describe('perksOf', () => {
  it('is no perks for nothing owned, or no wallet', () => {
    expect(perksOf(() => false)).toEqual(NO_PERKS);
    expect(perksOf(null)).toEqual(NO_PERKS);
  });
  it('counts the hearts’ tiers owned', () => {
    expect(perksOf(owning('heart1')).hearts).toBe(1);
    expect(perksOf(owning('heart1', 'heart2', 'heart3')).hearts).toBe(3);
  });
  it('counts a tier only above the tiers under it', () => {
    expect(perksOf(owning('heart2')).hearts).toBe(0);
    expect(perksOf(owning('heart1', 'heart3')).hearts).toBe(1);
  });
  it('turns on each of the others by its own', () => {
    expect(perksOf(owning('syrup')).clock).toBe(PERK_BOUNDS.clock);
    expect(perksOf(owning('pellet')).stun).toBe(1);
    expect(perksOf(owning('coil')).laser).toBe(PERK_BOUNDS.laser);
    expect(perksOf(owning('fork')).window).toBe(PERK_BOUNDS.window);
  });
});

describe('what a game does with them', () => {
  it('lengthens a clock by the syrup, never shortens it', () => {
    expect(withClock(45, NO_PERKS)).toBe(45);
    expect(withClock(45, perksOf(owning('syrup')))).toBe(54);
    expect(withClock(45, undefined)).toBe(45);
    expect(withClock(45, { clock: 0.5 })).toBe(45);
    expect(withClock(45, { clock: 9 })).toBe(45 * PERK_BOUNDS.clock);
  });
  it('adds a heart a tier to the hits a game allows, three at most', () => {
    expect(withHits(3, NO_PERKS)).toBe(3);
    expect(withHits(3, perksOf(owning('heart1', 'heart2')))).toBe(5);
    expect(withHits(3, { hearts: 40 })).toBe(6);
    expect(withHits(3, { hearts: -2 })).toBe(3);
  });
  it('widens a timing window by the fork, held to its bound', () => {
    expect(withWindow(0.1, NO_PERKS)).toBe(0.1);
    expect(withWindow(0.1, perksOf(owning('fork')))).toBeCloseTo(0.125);
    expect(withWindow(0.1, { window: 3 })).toBeCloseTo(0.1 * PERK_BOUNDS.window);
  });
  it('lengthens the laser by the coil', () => {
    expect(withLaser(6, NO_PERKS)).toBe(6);
    expect(withLaser(6, perksOf(owning('coil')))).toBe(9);
    expect(withLaser(6, { laser: NaN })).toBe(6);
  });

  it('says what the Pause Pellet did, by the hunter’s name if it has one, in its perk’s seconds', () => {
    expect(PELLET_WORDS.hit('A guard')).toContain('A guard forgets how legs work for 4 seconds');
    expect(PELLET_WORDS.hit(null)).toContain('They forget');
    expect(PERKS.find((p) => p.kind === 'stun').says).toContain('four seconds');
  });
});
