import { describe, expect, it } from 'vitest';
import { createEconomy } from '../economy';
import { CREWS } from '../crews';
import { LOADOUT_KEY, STOCK_LOADOUT } from '../outfit';
import { diff, itemOfPart, openDraft, setPart } from '../yardRules';
import { applyYardDraft, keepLoadouts, readSaves } from './yardPage';

// (the browser's storage: what `local` is, in a Map)
const store = (start = {}) => {
  const m = new Map(Object.entries(start).map(([k, v]) => [k, JSON.stringify(v)]));
  return { get: (k, fallback = null) => (m.has(k) ? JSON.parse(m.get(k)) : fallback), set: (k, v) => m.set(k, JSON.stringify(v)), keys: () => [...m.keys()] };
};
const wallet = (owned = []) => {
  const e = createEconomy({ achievements: () => [] });
  e.earn('found', 40);
  e.grant(owned);
  return e;
};
const SHIP = CREWS[0].id;
const live = { loadout: { ...STOCK_LOADOUT } };

describe('the Shipyard page’s state', () => {
  it('reads nothing as nothing: no crew has a paint', () => {
    expect(readSaves(store()).loadouts).toEqual({});
  });
  it('reads a save from when the hangar had parts and garage builds: the paint alone', () => {
    const disk = store({ [LOADOUT_KEY]: { [SHIP]: { paint: 'aws', booster: 'srb', guns: 'twin' } }, 'tp-universe-hull': { [SHIP]: { hull: 'needle' } }, 'tp-universe-tune': { [SHIP]: { engines: 'quad' } } });
    expect(readSaves(disk)).toEqual({ loadouts: { [SHIP]: { paint: 'aws' } } });
  });
  it('keeps the paint jobs under the one key', () => {
    const disk = store();
    keepLoadouts(disk, { [SHIP]: { paint: 'aws' } });
    expect(disk.keys()).toEqual([LOADOUT_KEY]);
    expect(readSaves(disk).loadouts[SHIP]).toEqual({ paint: 'aws' });
  });
});

describe('applying a draft', () => {
  const request = (draft, toBuy = []) => ({ diff: diff(draft, live), toBuy, draft });
  it('says the shop is still opening with no wallet, and a refusal changes nothing', () => {
    const r = applyYardDraft({ ship: SHIP, economy: null, loadouts: {}, unlocked: [] }, request(openDraft(live)));
    expect(r.result).toMatchObject({ ok: false, why: 'shop' });
    expect(r.loadouts).toBeUndefined();
    expect(applyYardDraft({ ship: null, economy: wallet(), loadouts: {}, unlocked: [] }, request(openDraft(live))).result.ok).toBe(false);
  });
  it('puts on a paint owned: the loadout to keep, a note that says so', () => {
    const e = wallet([itemOfPart('paint', 'rebel').key]);
    const draft = setPart(openDraft(live), 'paint', 'rebel');
    const r = applyYardDraft({ ship: SHIP, economy: e, loadouts: {}, unlocked: [] }, request(draft));
    expect(r.result).toMatchObject({ ok: true, text: 'Painted.' });
    expect(r.result.live.loadout).toEqual({ paint: 'rebel' });
    expect(r.loadouts[SHIP]).toEqual({ paint: 'rebel' });
  });
  it('buys a paint and puts it on, all in one Apply', () => {
    const e = createEconomy({ achievements: () => [] });
    e.earn('warWin', 90); // (level 8: the Hutt gold's)
    const item = itemOfPart('paint', 'huttgold');
    const before = e.credits;
    const draft = setPart(openDraft(live), 'paint', 'huttgold');
    const r = applyYardDraft({ ship: SHIP, economy: e, loadouts: {}, unlocked: [] }, request(draft, [item]));
    expect(r.result.ok).toBe(true);
    expect(r.result.text).toMatch(/^Bought the Hutt gold paint for /);
    expect(e.owns(item.key)).toBe(true);
    expect(e.credits).toBe(before - item.price);
    expect(r.loadouts[SHIP].paint).toBe('huttgold');
  });
  it('a paint that isn’t paid for is refused, and nothing is kept', () => {
    const e = wallet();
    const rebel = itemOfPart('paint', 'rebel');
    const draft = setPart(openDraft(live), 'paint', 'rebel');
    const credits = e.credits;
    const r = applyYardDraft({ ship: SHIP, economy: e, loadouts: {}, unlocked: [] }, request(draft, [{ ...rebel, price: credits + 500 }]));
    expect(r.result.ok).toBe(false);
    expect(r.loadouts).toBeUndefined();
    expect(e.credits).toBe(credits);
  });
});
