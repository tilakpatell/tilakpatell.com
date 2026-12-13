import { describe, expect, it } from 'vitest';
import { createMarket } from './store';
import { AID_FIGHT, aidKey, aidPads, aidSaid, aidsShown, fightOn, spendAid } from './aidUse';

const ship = (o = {}) => ({ shield: 48, shieldMax: 100, ammo: 0, ammoMax: 4, heavy: true, ...o });
const holdWith = (goods) => {
  const hold = createMarket().hold('rv', 16);
  for (const [g, n] of Object.entries(goods)) hold.add(g, n);
  return hold;
};

describe('a fight’s aids, used in the fight', () => {
  it('reads 4 and 5 as the aids, once a press: a held key gives none', () => {
    expect(aidKey('4')).toBe('cells');
    expect(aidKey('5')).toBe('ammo');
    expect(aidKey('4', true)).toBe(null);
    expect(aidKey('1')).toBe(null);
    expect(aidKey('x')).toBe(null);
  });

  it('reads the stick clicks as the aids, on the press only', () => {
    expect(aidPads({ l3: true }, {})).toEqual(['cells']);
    expect(aidPads({ l3: true, r3: true }, { l3: true })).toEqual(['ammo']);
    expect(aidPads({ l3: true }, { l3: true })).toEqual([]);
    expect(aidPads(null, {})).toEqual([]);
  });

  it('keeps a fight on while hunters are after you, or for a while after a hit', () => {
    expect(fightOn({ hunting: true, clock: 100 })).toBe(true);
    expect(fightOn({ hitAt: 95, clock: 100 })).toBe(true);
    expect(fightOn({ hitAt: 100 - AID_FIGHT, clock: 100 })).toBe(false);
    expect(fightOn({})).toBe(false);
  });

  it('shows a chip an aid aboard, in a fight, never on foot, seated, frozen or in a menu', () => {
    const count = (g) => ({ cells: 2, ammo: 0 })[g] ?? 0;
    expect(aidsShown({ count, fight: true })).toEqual([{ good: 'cells', n: 2 }]);
    expect(aidsShown({ count, fight: false })).toEqual([]);
    expect(aidsShown({ count, fight: true, onFoot: true })).toEqual([]);
    expect(aidsShown({ count, fight: true, seated: true })).toEqual([]);
    expect(aidsShown({ count, fight: true, frozen: true })).toEqual([]);
    expect(aidsShown({ count, fight: true, menu: true })).toEqual([]);
    expect(aidsShown({ count: () => 0, fight: true })).toEqual([]);
  });

  it('spends an aid only where it works: a refusal takes nothing from the hold', () => {
    const hold = holdWith({ cells: 1, ammo: 1 });
    expect(spendAid({ hold, good: 'cells', ship: ship({ shield: 100 }) })).toEqual({ ok: false, why: 'full' });
    expect(spendAid({ hold, good: 'ammo', ship: ship({ ammo: 4 }) })).toEqual({ ok: false, why: 'full' });
    expect(spendAid({ hold, good: 'cells', ship: ship({ onFoot: true }) })).toEqual({ ok: false, why: 'foot' });
    expect([hold.count('cells'), hold.count('ammo')]).toEqual([1, 1]);
    expect(spendAid({ hold, good: 'cells', ship: ship() })).toMatchObject({ ok: true, shield: 88 });
    expect(hold.count('cells')).toBe(0);
    expect(spendAid({ hold, good: 'cells', ship: ship() })).toEqual({ ok: false, why: 'none' });
    expect(spendAid({ hold: null, good: 'cells', ship: ship() })).toEqual({ ok: false, why: 'none' });
  });

  it('says what happened in the Cargo tab’s words, and why not', () => {
    expect(aidSaid({ ok: true, shield: 88 }, 'cells')).toBe('Shield cell spent: the shields at 88%.');
    expect(aidSaid({ ok: true, ammo: 4 }, 'ammo')).toBe('Ammo pack spent: the heavy rack’s full again, 4 rounds.');
    expect(aidSaid({ ok: false, why: 'full' }, 'cells')).toBe('Already full.');
    expect(aidSaid({ ok: false, why: 'none' }, 'cells')).toBe('None aboard.');
    expect(aidSaid({ ok: false, why: 'what' }, 'cells')).toBe('That isn’t a thing to use.');
    expect(aidSaid(null, 'cells')).toBe('');
  });
});
