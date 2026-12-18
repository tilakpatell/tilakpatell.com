import { describe, expect, it } from 'vitest';
import { ARRIVE_MS, CARD_KEY, SHOWS_IN, STATION_KEYS, WHERE, arriveLine, cardAfter, cardMarkShown } from './stationCard';
import { UNIVERSES } from './universes';

const home = UNIVERSES.find((u) => u.id === 'home');

describe('the place’s card is asked for (the arriving design, J5)', () => {
  it('opens on its key and on its mark, and the key shuts it again', () => {
    expect(cardAfter(false, 'key')).toBe(true);
    expect(cardAfter(true, 'key')).toBe(false);
    expect(cardAfter(false, 'mark')).toBe(true);
  });
  it('shuts when you dock, leave or press Esc, and nothing else opens it', () => {
    for (const e of ['berth', 'depart', 'esc', 'close']) expect(cardAfter(true, e), e).toBe(false);
    for (const e of ['berth', 'depart', 'esc', 'arrive', 'park', 'foot']) expect(cardAfter(false, e), e).toBe(false);
  });
  it('arriving or parking never opens it', () => {
    expect(cardAfter(false, 'arrive')).toBe(false);
    expect(cardAfter(true, 'arrive')).toBe(true);
  });
});

describe('the card’s mark at the frame’s edge', () => {
  const base = { flying: true, ship: true, open: false, leaving: false, place: 'home' };
  it('shows flying, and on foot, at a place with a card while the card is shut', () => {
    expect(cardMarkShown(base)).toBe(true);
  });
  it('is not there with the card open, with no place, no ship, on the way out or off the flight', () => {
    expect(cardMarkShown({ ...base, open: true })).toBe(false);
    expect(cardMarkShown({ ...base, place: null })).toBe(false);
    expect(cardMarkShown({ ...base, ship: false })).toBe(false);
    expect(cardMarkShown({ ...base, leaving: true })).toBe(false);
    expect(cardMarkShown({ ...base, flying: false })).toBe(false);
  });
});

describe('the arrival’s one line', () => {
  it('is the station’s name and its page’s own line from the site’s data, written by nobody new', () => {
    expect(arriveLine(home)).toEqual({ name: 'Home', about: home.sign[1] });
    for (const u of UNIVERSES.filter((x) => x.kind === 'core')) expect(arriveLine(u)).toEqual({ name: u.label, about: u.sign[1] });
  });
  it('is nothing for a place with no line of its own', () => {
    expect(arriveLine(UNIVERSES.find((u) => u.kind === 'fandom'))).toBe(null);
    expect(arriveLine(null)).toBe(null);
  });
  it('stands four seconds', () => {
    expect(ARRIVE_MS).toBe(4000);
  });
});

describe('the parts’ keys and where each shows, one table each', () => {
  it('names the card’s key once', () => {
    expect(CARD_KEY).toBe(STATION_KEYS.card);
    expect(new Set(Object.values(STATION_KEYS)).size).toBe(Object.keys(STATION_KEYS).length);
  });
  it('says for every part the states it shows in, each one of the seven, and nothing at the page or docking', () => {
    for (const [part, states] of Object.entries(SHOWS_IN)) {
      expect(states.length, part).toBeGreaterThan(0);
      for (const s of states) expect(WHERE, `${part}: ${s}`).toContain(s);
      expect(states, part).not.toContain('page');
      expect(states, part).not.toContain('docking');
    }
  });
});
