import { describe, expect, it } from 'vitest';
import { PARK, letGoWhy, parks, readPark } from './park';

describe('whether a world is parked as its page goes', () => {
  it('a module that asks to be kept, drawing: parked', () => {
    expect(parks({ id: 'universe', park: true }, 'on')).toBe(true);
  });
  it('one that does not ask: let go, as ever', () => {
    expect(parks({ id: 'earth' }, 'on')).toBe(false);
  });
  it('one still being made, failed or lost: let go (there is nothing drawn to keep)', () => {
    for (const s of ['loading', 'ready', 'failed', 'lost', 'slow', 'idle']) expect(parks({ id: 'universe', park: true }, s)).toBe(false);
  });
});

describe('when a parked world is let go', () => {
  const kept = { parkedMs: 60_000, hiddenMs: 0, heap: null, deviceGb: 8 };
  it('kept for a while unseen', () => {
    expect(letGoWhy(kept)).toBe(null);
    expect(letGoWhy({ ...kept, parkedMs: PARK.unseen - 1 })).toBe(null);
  });
  it('after ten minutes unseen', () => {
    expect(PARK.unseen).toBe(10 * 60_000);
    expect(letGoWhy({ ...kept, parkedMs: PARK.unseen })).toBe('unseen');
  });
  it('when the tab has long been hidden', () => {
    expect(letGoWhy({ ...kept, hiddenMs: PARK.hidden - 1 })).toBe(null);
    expect(letGoWhy({ ...kept, hiddenMs: PARK.hidden })).toBe('hidden');
  });
  it('when the page’s memory is nearly spent', () => {
    expect(letGoWhy({ ...kept, heap: { used: 0.5e9, limit: 4e9 } })).toBe(null);
    expect(letGoWhy({ ...kept, heap: { used: 3.7e9, limit: 4e9 } })).toBe('memory');
    expect(letGoWhy({ ...kept, heap: { used: 1, limit: 0 } })).toBe(null); // (a browser that says nothing useful)
  });
  it('the QA scripts’ own while (?park=3)', () => {
    expect(readPark('?park=3', '')).toBe(3000);
    expect(readPark('', '#/home?quality=low&park=0.5')).toBe(500);
    expect(readPark('?parking=3', '#/home')).toBe(null);
    expect(letGoWhy({ ...kept, parkedMs: 3000, unseen: 3000 })).toBe('unseen');
    expect(letGoWhy({ ...kept, parkedMs: 2999, unseen: 3000 })).toBe(null);
  });
  it('sooner on a device with little memory', () => {
    expect(letGoWhy({ ...kept, deviceGb: 2, parkedMs: PARK.unseenSmall - 1 })).toBe(null);
    expect(letGoWhy({ ...kept, deviceGb: 2, parkedMs: PARK.unseenSmall })).toBe('unseen');
    expect(letGoWhy({ ...kept, deviceGb: undefined, parkedMs: PARK.unseenSmall })).toBe(null); // (unknown: the full while)
  });
});
