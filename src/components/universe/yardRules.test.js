import { describe, expect, it } from 'vitest';
import { createEconomy } from './economy';
import { STOCK, STOCK_LOADOUT, partById } from './outfit';
import { PAINTS } from './paint';
import { check, diff, fitDraft, itemOfPart, lockHint, lockOf, openDraft, partOpen, setPart } from './yardRules';

const wallet = ({ credits = 0, owned = [], unlocked = [], xp = 0 } = {}) => {
  const e = createEconomy({ achievements: () => unlocked });
  if (credits) e.credit(credits, 'test');
  if (xp) e.earn('warWin', xp);
  e.grant(owned);
  return e;
};
const live = { loadout: { ...STOCK_LOADOUT } };
const rebel = itemOfPart('paint', 'rebel');
const hutt = itemOfPart('paint', 'huttgold');
const earned = PAINTS.find((p) => p.achievement);

describe('the draft', () => {
  it('a draft from live is equal and not the same object', () => {
    const d = openDraft({ loadout: { paint: 'aws' } });
    expect(d).toEqual({ loadout: { paint: 'aws' } });
    expect(openDraft(null)).toEqual({ loadout: { paint: STOCK } });
    const kept = { loadout: { paint: 'aws', booster: 'srb' } }; // (a loadout kept from when there were parts)
    expect(openDraft(kept)).toEqual({ loadout: { paint: 'aws' } });
    expect(openDraft(kept).loadout).not.toBe(kept.loadout);
  });

  it('setPart returns a new draft and leaves the old; a paint there isn’t, or another slot, changes nothing', () => {
    const d = openDraft(live);
    const e = setPart(d, 'paint', 'aws');
    expect(e.loadout.paint).toBe('aws');
    expect(d.loadout.paint).toBe(STOCK);
    expect(setPart(d, 'paint', 'nope')).toBe(d);
    expect(setPart(d, 'booster', 'srb')).toBe(d);
  });
});

describe('check', () => {
  it('is ok on stock, and on a paint owned', () => {
    expect(check(openDraft(live), { economy: wallet() })).toMatchObject({ ok: true, issues: [], toBuy: [], total: 0, short: 0 });
    const r = check(setPart(openDraft(live), 'paint', 'rebel'), { economy: wallet({ owned: [rebel.key] }) });
    expect(r).toMatchObject({ ok: true, toBuy: [], total: 0 });
  });

  it('lists what’s to buy, its total, and what’s short', () => {
    const e = wallet({ xp: 90 }); // (level 8: the Hutt gold's lock)
    const rich = check(setPart(openDraft(live), 'paint', 'huttgold'), { economy: e });
    expect(rich).toMatchObject({ ok: true, total: hutt.price, short: 0 });
    expect(rich.toBuy.map((i) => i.key)).toEqual([hutt.key]);
    e.spend(e.credits - 100);
    const poor = check(setPart(openDraft(live), 'paint', 'huttgold'), { economy: e });
    expect(poor.short).toBe(hutt.price - 100);
    expect(poor.ok).toBe(false);
    expect(poor.issues).toEqual([{ slot: null, id: null, why: 'short', text: expect.stringMatching(/^Short [\d,]+ ¢\.$/) }]);
  });

  it('lists a paint locked by its achievement, or by a lock the wallet hasn’t met', () => {
    let r = check(setPart(openDraft(live), 'paint', earned.id), { unlocked: [], economy: wallet({ credits: 100000 }) });
    expect(r.issues.map((i) => i.why)).toEqual(['locked']);
    expect(r.issues[0].text).toBe(`Locked. ${earned.hint}.`);
    r = check(setPart(openDraft(live), 'paint', 'huttgold'), { economy: wallet({ credits: 100000 }) }); // (credits, no xp: level 1)
    expect(r.issues[0]).toMatchObject({ slot: 'paint', id: 'huttgold', why: 'locked' });
    expect(r.issues[0].text).toBe('Locked. Reach level 8.');
  });

  it('says a lock as a bare sentence for the shipyard’s card, and in full for the bill', () => {
    const p = partById('paint', 'huttgold');
    expect(lockHint(p, hutt)).toBe('Reach level 8');
    expect(lockOf(p, hutt)).toBe('Locked. Reach level 8.');
    expect(lockHint(earned, itemOfPart('paint', earned.id))).toBe(earned.hint);
    // (a paint locked only in the shop is there to stage, its pill saying the lock; one an achievement locks isn't)
    expect(partOpen(p, [], wallet())).toBe(true);
    expect(partOpen(earned, [], wallet())).toBe(false);
    expect(partOpen(earned, [earned.achievement], wallet())).toBe(true);
  });

  it('says the shop’s still opening with no wallet', () => {
    const r = check(setPart(openDraft(live), 'paint', 'rebel'), { economy: null });
    expect(r.ok).toBe(false);
    expect(r.issues).toEqual([{ slot: null, id: null, why: 'unowned', text: 'The shop’s still opening.' }]);
  });
});

describe('diff', () => {
  it('lists the paint when it changed, and nothing when it hasn’t', () => {
    expect(diff(openDraft(live), live)).toEqual([]);
    expect(diff(setPart(openDraft(live), 'paint', 'aws'), live)).toEqual([{ slot: 'paint', from: STOCK, to: 'aws' }]);
  });
});

describe('fitDraft', () => {
  it('puts the paint on, and keeps it', () => {
    const d = setPart(openDraft(live), 'paint', 'rebel');
    const r = fitDraft(d, diff(d, live), { saved: {}, owned: (k) => k === rebel.key });
    expect(r).toEqual({ ok: true, loadout: { paint: 'rebel' }, saved: { paint: 'rebel' } });
  });

  it('refuses a paint that isn’t open to the pilot (another tab took it back)', () => {
    const d = setPart(openDraft(live), 'paint', earned.id);
    expect(fitDraft(d, diff(d, live), { unlocked: [] })).toEqual({ ok: false, why: 'locked', slot: 'paint' });
    expect(fitDraft(d, diff(d, live), { unlocked: [earned.achievement] }).ok).toBe(true);
  });
});
