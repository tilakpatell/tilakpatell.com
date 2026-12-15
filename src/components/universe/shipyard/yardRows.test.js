import { describe, expect, it } from 'vitest';
import { RAIL } from './rail';
import { STOCK } from '../outfit';
import { PAINTS } from '../paint';
import { GROUPS, idsIn, rowsFor, statusOf } from './yardRows';

const STOCK_DRAFT = { loadout: { paint: STOCK } };
const row = (o = {}) => ({ id: 'rebel', name: 'Rebel Alliance', open: true, hint: 'Swear to the Rebellion', item: { key: 'paint:paint:rebel', price: 300 }, ...o });

describe('the shipyard’s list', () => {
  it('has the paint alone on the rail and at the front door', () => {
    expect(RAIL).toEqual(['paint']);
    expect(GROUPS).toEqual([['Looks', ['paint']]]);
  });

  it('has a row for every paint, each named, with an id and its swatch', () => {
    const rows = rowsFor('paint', []);
    expect(rows.map((r) => r.id)).toEqual(PAINTS.map((p) => p.id));
    for (const r of rows) {
      expect(r.name.length).toBeGreaterThan(0);
      expect(r.paint.id).toBe(r.id);
    }
    expect(rowsFor('booster', [])).toEqual([]);
  });

  it('knows what’s staged and what’s flown', () => {
    expect(idsIn('paint', STOCK_DRAFT, { loadout: { paint: STOCK } })).toEqual({ staged: STOCK, flown: STOCK });
    expect(idsIn('paint', { loadout: { paint: 'aws' } }, { loadout: { paint: 'rtx' } })).toEqual({ staged: 'aws', flown: 'rtx' });
  });

  it('says on each row what it is to you', () => {
    const ids = { staged: STOCK, flown: STOCK };
    expect(statusOf(row({ id: STOCK }), null, ids)).toEqual({ kind: 'fitted', text: 'Worn' });
    expect(statusOf(row(), { kind: 'buy' }, ids)).toEqual({ kind: 'price', text: '300 ¢' });
    expect(statusOf(row(), { kind: 'short' }, ids).kind).toBe('short');
    expect(statusOf(row(), { kind: 'owned', text: 'Owned' }, ids)).toEqual({ kind: 'owned', text: 'Owned' });
    expect(statusOf(row({ open: false }), null, ids)).toEqual({ kind: 'locked', text: 'Locked' });
    expect(statusOf(row(), { kind: 'locked', text: 'Reach level 8' }, ids).kind).toBe('locked');
    expect(statusOf(row(), { kind: 'buy' }, { staged: 'rebel', flown: STOCK })).toEqual({ kind: 'staged', text: '300 ¢' });
    expect(statusOf(row(), { kind: 'owned', text: 'Owned' }, { staged: 'rebel', flown: STOCK })).toEqual({ kind: 'staged', text: 'Staged' });
    expect(statusOf(row(), { kind: 'owned', text: 'Owned' }, { staged: STOCK, flown: 'rebel' })).toEqual({ kind: 'flown', text: 'Worn now' });
  });
});
