import { describe, expect, it } from 'vitest';
import { perkRows } from './benchRows';
import { PERKS, perkKey } from './perks';

const owning = (...ids) => (key) => ids.map(perkKey).includes(key);

describe('perkRows', () => {
  it('shows every perk, priced, with nothing owned and nothing to spend', () => {
    const rows = perkRows(owning(), 0);
    expect(rows).toHaveLength(PERKS.length);
    expect(rows.find((r) => r.perk.id === 'heart1').state).toBe('short');
    expect(rows.find((r) => r.perk.id === 'heart2')).toMatchObject({ state: 'locked', note: 'After Spare Ticker' });
  });
  it('offers what can be bought, and marks what is owned', () => {
    const rows = perkRows(owning('heart1'), 1000);
    expect(rows.find((r) => r.perk.id === 'heart1').state).toBe('owned');
    expect(rows.find((r) => r.perk.id === 'heart2')).toMatchObject({ state: 'buy', note: 'Buy · 400 Schmeckles' });
    expect(rows.find((r) => r.perk.id === 'heart3').state).toBe('locked');
  });
  it('sells nothing while the wallet loads', () => {
    expect(perkRows(owning(), null).every((r) => r.state !== 'buy')).toBe(true);
  });
});
