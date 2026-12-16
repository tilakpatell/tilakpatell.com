import { describe, expect, it } from 'vitest';
import { CONTROLS_KEY, CONTROLS_WORDS, firstFlight } from './controlsOnce';

const store = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
};

describe('the flight’s controls, said once', () => {
  it('is said the first flight, and not after', () => {
    const s = store();
    expect(firstFlight(s)).toBe(true);
    expect(s.getItem(CONTROLS_KEY)).toBe('1');
    expect(firstFlight(s)).toBe(false);
  });

  it('is still said where nothing can be kept', () => {
    expect(firstFlight(null)).toBe(true);
    expect(firstFlight({ getItem: () => { throw new Error('blocked'); } })).toBe(true);
  });

  it('names the keys the flight reads, and where the rest are', () => {
    for (const k of ['W', 'S', 'A', 'D', 'Q', 'E', 'Shift', 'F', 'M', '?']) expect(CONTROLS_WORDS.keys).toContain(k);
    expect(CONTROLS_WORDS.touch).toMatch(/Controls/);
  });
});
