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
    expect(ids({ mode: 'gate' })).toEqual(['hero', 'enter']);
    expect(ids({ mode: 'warp' })).toEqual([]);
    expect(ids({ mode: 'universe', focus: 'net', sheet: 'pc' })).toEqual([]);
  });

  it('offers a walk and the tour on the island, and each terrace’s own thing first', () => {
    expect(ids({ mode: 'universe' })).toEqual(['walk', 'next']);
    expect(ids({ mode: 'universe', focus: 3 })).toEqual(['prev', 'next']);
    expect(ids({ mode: 'universe', focus: 'talkies' })).toEqual(['walk', 'prev', 'next']);
    expect(ids({ mode: 'universe', focus: 'net' })).toEqual(['pc', 'walk', 'prev', 'next']);
    expect(ids({ mode: 'universe', focus: 'towels' })).toEqual(['walk', 'prev', 'next']);
  });

  it('keeps the computer in reach on its own floor, and the eyes where the hall’s panel is not', () => {
    expect(ids({ mode: 'universe', focus: 'net', walking: true, afoot: 'net' })).toEqual(['pc', 'eyes', 'step-out']);
    expect(ids({ mode: 'universe', focus: -1, walking: true, afoot: 'island' })).toEqual(['eyes', 'step-out']);
    expect(actsFor({ mode: 'universe', walking: true, afoot: 'island' }).acts.at(-1).verb).toBe('Step off');
    // (no key of a walker's feet is anything else's while on foot, but the computer's)
    const feet = ['W', 'A', 'S', 'D', 'Q', 'E', '←', '→', 'Shift', 'Space'];
    for (const afoot of ['island', 'talkies', 'towels', 'net']) for (const a of actsFor({ mode: 'universe', walking: true, afoot, offer: 'Row A, seat 1' }).acts) expect(feet, `${afoot} ${a.id}`).not.toContain(a.k);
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
    for (const at of [{ walking: true }, { walking: true, afoot: 'island' }, { walking: true, sat: 'Row A, seat 2' }]) expect(actsFor({ mode: 'universe', focus: 'talkies', touch: true, ...at }).sub).not.toMatch(/Shift|W S|A D|click/);
  });

  it('says pinch, not scroll, on touch, at the gate and round the island', () => {
    for (const at of [{ mode: 'gate' }, { mode: 'universe' }]) {
      expect(actsFor({ ...at, touch: true }).sub).toMatch(/Pinch/);
      expect(actsFor({ ...at, touch: true }).sub).not.toMatch(/Scroll/);
      expect(actsFor(at).sub).toMatch(/Scroll/);
    }
  });

  it('gives every act a key and a verb, and every key row both its halves', () => {
    for (const at of [{ mode: 'gate' }, { mode: 'universe' }, { mode: 'universe', focus: 'talkies' }, { mode: 'universe', focus: 'talkies', walking: true, offer: 'Row A, seat 1' }])
      for (const a of actsFor(at).acts) {
        expect(a.k).toBeTruthy();
        expect(a.verb).toBeTruthy();
      }
    for (const group of KEY_ROWS) for (const row of group.rows) expect(row.every((s) => typeof s === 'string' && s)).toBe(true);
  });

  it('stands down while the party at Granby Ct has the screen', () => {
    expect(ids({ mode: 'hero' })).toEqual([]);
    expect(ids({ mode: 'party', walking: true })).toEqual([]);
  });
});
