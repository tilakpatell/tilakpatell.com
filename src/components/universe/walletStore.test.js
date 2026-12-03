import { describe, expect, it } from 'vitest';
import { createNotes, createTicker } from './walletStore';

describe('the ticker', () => {
  it('counts each change and tells whoever listens, until they stop', () => {
    const ticker = createTicker();
    let heard = 0;
    const off = ticker.subscribe(() => (heard += 1));
    expect(ticker.get()).toBe(0);
    ticker.bump();
    ticker.bump();
    expect(ticker.get()).toBe(2);
    expect(heard).toBe(2);
    off();
    ticker.bump();
    expect(ticker.get()).toBe(3);
    expect(heard).toBe(2);
  });

  it('still tells the next listener when one stops listening as it’s told', () => {
    const ticker = createTicker();
    const heard = [];
    const off = ticker.subscribe(() => {
      heard.push('a');
      off();
    });
    ticker.subscribe(() => heard.push('b'));
    ticker.bump();
    ticker.bump();
    expect(heard).toEqual(['a', 'b', 'b']);
  });
});

describe('the notes', () => {
  // a clock by hand: later() keeps the timers, run() fires what's due
  const clock = () => {
    const timers = new Map();
    let id = 0;
    return {
      later: (fn, ms) => (timers.set(++id, { fn, ms }), id),
      cancel: (h) => timers.delete(h),
      waits: () => [...timers.values()].map((t) => t.ms),
      run: () => [...timers].forEach(([h, t]) => (timers.delete(h), t.fn())),
    };
  };

  it('puts a note up for its time, then nothing', () => {
    const c = clock();
    const notes = createNotes(c);
    let told = 0;
    notes.subscribe(() => (told += 1));
    expect(notes.get()).toBeNull();
    notes.show({ text: '+40 ¢', level: false }, 2500);
    expect(notes.get()).toEqual({ text: '+40 ¢', level: false, n: 1 });
    expect(c.waits()).toEqual([2500]);
    expect(told).toBe(1);
    c.run();
    expect(notes.get()).toBeNull();
    expect(told).toBe(2);
  });

  it('counts the notes in a run, and starts the clock again for each', () => {
    const c = clock();
    const notes = createNotes(c);
    notes.show({ text: '+40 ¢', level: false }, 2500);
    notes.show({ text: '+40 ¢', level: false }, 2500);
    notes.show({ text: '+40 ¢ · Level 2 · Hopeful', level: true }, 4500);
    expect(notes.get()).toEqual({ text: '+40 ¢ · Level 2 · Hopeful', level: true, n: 3 });
    // (one timer, the last note's: the earlier two were called off)
    expect(c.waits()).toEqual([4500]);
    c.run();
    notes.show({ text: '+5 ¢', level: false }, 2500);
    expect(notes.get().n).toBe(1);
  });

  it('hands back the same note until it changes, so a reader isn’t re-rendered for nothing', () => {
    const notes = createNotes(clock());
    notes.show({ text: '+40 ¢', level: false }, 2500);
    expect(notes.get()).toBe(notes.get());
  });

  it('says nothing for nothing, and leaves no timer behind when cleared', () => {
    const c = clock();
    const notes = createNotes(c);
    notes.show(null, 2500);
    expect(notes.get()).toBeNull();
    notes.show({ text: '+40 ¢', level: false }, 2500);
    notes.clear();
    expect(c.waits()).toEqual([]);
  });
});
