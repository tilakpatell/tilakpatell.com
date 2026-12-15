import { describe, expect, it } from 'vitest';
import { STOCK_LOADOUT } from '../outfit';
import { openYard, settle, yardReducer } from './useYard';

const live = { loadout: { ...STOCK_LOADOUT } };
const later = { loadout: { paint: 'aws' } };

describe('the yard’s draft', () => {
  it('a draft follows live until it’s touched', () => {
    let s = openYard(live);
    s = yardReducer(s, { type: 'live', live: later });
    expect(s.draft).toEqual(later);
    s = yardReducer(s, { type: 'part', slot: 'paint', id: 'rtx' });
    expect(s.touched).toBe(true);
    s = yardReducer(s, { type: 'live', live });
    expect(s.draft.loadout.paint).toBe('rtx'); // (what was staged on stays)
  });

  it('revert drops the staged changes', () => {
    let s = yardReducer(openYard(live), { type: 'part', slot: 'paint', id: 'aws' });
    s = yardReducer(s, { type: 'revert', live });
    expect(s.draft).toEqual(live);
    expect(s.touched).toBe(false);
  });

  it('a new crew is a new ship: what was staged was for the last one', () => {
    let s = yardReducer(openYard(live, 'xwing'), { type: 'part', slot: 'paint', id: 'aws' });
    s = yardReducer(s, { type: 'live', live, kind: 'falcon' });
    expect(s.draft).toEqual(live);
    expect(s.kind).toBe('falcon');
  });

  it('apply re-opens the draft when a paint is refused', () => {
    const s = yardReducer(openYard(live), { type: 'part', slot: 'paint', id: 'aws' });
    const after = settle(s, live, { ok: false, why: 'locked' });
    expect(after.state.draft).toEqual(live);
    expect(after.state.touched).toBe(false);
    expect(after.why).toBe('locked');
  });

  it('apply that goes through opens on what’s flown now', () => {
    const s = yardReducer(openYard(live), { type: 'part', slot: 'paint', id: 'aws' });
    const after = settle(s, later, { ok: true });
    expect(after.state.draft).toEqual(later);
    expect(after.why).toBeNull();
  });

  it('an unknown action, or a paint there isn’t, changes nothing', () => {
    const s = openYard(live);
    expect(yardReducer(s, { type: 'nonsense' })).toBe(s);
    expect(yardReducer(s, { type: 'part', slot: 'paint', id: 'nope' })).toBe(s);
    expect(yardReducer(s, { type: 'part', slot: 'booster', id: 'srb' })).toBe(s);
  });
});
