import { describe, expect, it } from 'vitest';
import { CARDS, LUCKY, dayOf, read, spread } from './josyam';

describe('the parrot astrologer', () => {
  it('lays three different cards out, the same all day and others tomorrow', () => {
    const today = dayOf(new Date(2026, 11, 13));
    expect(today).toBe(20261213);
    expect(spread(today)).toEqual(spread(today));
    expect(new Set(spread(today)).size).toBe(3);
    const days = new Set();
    for (let d = 0; d < 30; d++) days.add(spread(today + d).join());
    expect(days.size).toBeGreaterThan(20);
  });

  it('reads the card picked: its words, a lucky tiffin and a lucky number', () => {
    const day = 20261213;
    for (const slot of [0, 1, 2]) {
      const r = read(day, slot);
      expect(r.card).toBe(spread(day)[slot]);
      expect(r.line).toBe(CARDS[r.card].line);
      expect(LUCKY).toContain(r.lucky);
      expect(r.number).toBeGreaterThanOrEqual(1);
      expect(r.number).toBeLessThanOrEqual(9);
    }
    expect(read(day, 9).card).toBe(spread(day)[2]);
  });

  it('gets to every card in the deck over a season', () => {
    const seen = new Set();
    for (let d = 0; d < 120; d++) spread(20270101 + d).forEach((c) => seen.add(c));
    expect(seen.size).toBe(CARDS.length);
  });

  it('says each fortune in one or two plain sentences, each title once', () => {
    expect(new Set(CARDS.map((c) => c.title)).size).toBe(CARDS.length);
    for (const c of CARDS) {
      expect(c.line.length).toBeLessThan(90);
      expect(c.line).toMatch(/[.?]$/);
    }
  });
});
