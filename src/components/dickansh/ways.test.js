import { describe, expect, it } from 'vitest';
import { KEY_ROWS, actsFor, backOut } from './ways';

describe('what Esc backs out of', () => {
  it('goes one step at a time: the sheet, the seat, the hall, the place, then the menu', () => {
    const at = { mode: 'universe', focus: 'talkies', walking: true, sat: 'Row A, seat 1', sheet: 'pc' };
    expect(backOut(at)).toBe('sheet');
    expect(backOut({ ...at, sheet: null })).toBe('stand');
    expect(backOut({ ...at, sheet: null, sat: null })).toBe('step-out');
    expect(backOut({ ...at, sheet: null, sat: null, walking: false })).toBe('island');
    expect(backOut({ mode: 'universe', focus: -1 })).toBe('menu');
  });

  it('opens the menu at the gate, and on the way through it', () => {
    expect(backOut({ mode: 'gate' })).toBe('menu');
    expect(backOut({ mode: 'warp', focus: 2 })).toBe('menu');
    expect(backOut()).toBe('menu');
  });
});

describe('the foot’s prompts', () => {
  const ids = (at) => actsFor(at).acts.map((a) => a.id);

  it('offers the portal at the gate, and nothing while crossing or under a sheet', () => {
    expect(ids({ mode: 'gate' })).toEqual(['enter']);
    expect(ids({ mode: 'warp' })).toEqual([]);
    expect(ids({ mode: 'universe', focus: 'net', sheet: 'pc' })).toEqual([]);
  });

  it('offers the tour on the island, and each terrace’s own thing first', () => {
    expect(ids({ mode: 'universe' })).toEqual(['next']);
    expect(ids({ mode: 'universe', focus: 3 })).toEqual(['prev', 'next']);
    expect(ids({ mode: 'universe', focus: 'talkies' })).toEqual(['walk', 'prev', 'next']);
    expect(ids({ mode: 'universe', focus: 'net' })).toEqual(['pc', 'prev', 'next']);
    expect(ids({ mode: 'universe', focus: 'towels' })).toEqual(['prev', 'next']);
  });

  it('offers a seat only where one is in reach, by its name, and the way up once sat', () => {
    expect(ids({ mode: 'universe', focus: 'talkies', walking: true })).toEqual(['step-out']);
    const near = actsFor({ mode: 'universe', focus: 'talkies', walking: true, offer: 'Row C, seat 4' });
    expect(near.acts[0]).toEqual({ id: 'sit', k: 'F', verb: 'Sit down', thing: 'Row C, seat 4' });
    const sat = actsFor({ mode: 'universe', focus: 'talkies', walking: true, sat: 'Row C, seat 4' });
    expect(sat.acts).toEqual([{ id: 'stand', k: 'F', verb: 'Get up' }]);
    expect(sat.sub).toContain('Row C, seat 4');
  });

  it('writes no keys in a line on touch', () => {
    for (const at of [{ walking: true }, { walking: true, sat: 'Row A, seat 2' }]) expect(actsFor({ mode: 'universe', focus: 'talkies', touch: true, ...at }).sub).not.toMatch(/Shift|W S|A D/);
  });

  it('gives every act a key and a verb, and every key row both its halves', () => {
    for (const at of [{ mode: 'gate' }, { mode: 'universe' }, { mode: 'universe', focus: 'talkies' }, { mode: 'universe', focus: 'talkies', walking: true, offer: 'Row A, seat 1' }])
      for (const a of actsFor(at).acts) {
        expect(a.k).toBeTruthy();
        expect(a.verb).toBeTruthy();
      }
    for (const group of KEY_ROWS) for (const row of group.rows) expect(row.every((s) => typeof s === 'string' && s)).toBe(true);
  });
});
