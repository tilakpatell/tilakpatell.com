import { describe, expect, it } from 'vitest';
import { MONEY, SHIP_MONEY, moneyName, moneyNow, moneyOf, onMoney, priced, said, setMoneyShip } from './money';

describe('the money of the ship you fly', () => {
  it('is each crew’s own, and the universe’s credits with none', () => {
    expect(moneyOf('cruiser')).toBe(MONEY.schmeckles);
    expect(moneyOf('xwing')).toBe(MONEY.imperial);
    expect(moneyOf('falcon')).toBe(MONEY.imperial);
    expect(moneyOf('destroyer')).toBe(MONEY.imperial); // (the Empire's own ship, in the credits it mints)
    expect(moneyOf('rv')).toBe(MONEY.dollars);
    expect(moneyOf(null)).toBe(MONEY.credits);
    expect(moneyOf('a ship with none')).toBe(MONEY.credits);
    for (const id of Object.values(SHIP_MONEY)) expect(MONEY[id]).toBeTruthy();
  });

  it('shows a sum as the sum charged, whole, its mark after or before it', () => {
    expect(priced(38, MONEY.credits)).toBe('38 ¢');
    expect(priced(1200, MONEY.schmeckles)).toBe('1,200 Sch');
    expect(priced(38, MONEY.imperial)).toBe('38 cr');
    expect(priced(38, MONEY.dollars)).toBe('$38');
    expect(priced(1234567, MONEY.dollars)).toBe('$1,234,567');
    // (a sign is the caller's: the sum itself is shown as it is, never rounded away from what's charged)
    expect(`−${priced(40, MONEY.dollars)}`).toBe('−$40');
    expect(priced(0, MONEY.credits)).toBe('0 ¢');
  });

  it('says a sum in words, one or more', () => {
    expect(said(1, MONEY.schmeckles)).toBe('1 Schmeckle');
    expect(said(25, MONEY.schmeckles)).toBe('25 Schmeckles');
    expect(said(1200, MONEY.imperial)).toBe('1,200 Imperial credits');
    expect(said(1, MONEY.credits)).toBe('1 credit');
    expect(said(500, MONEY.dollars)).toBe('$500');
    expect(moneyName(MONEY.imperial)).toBe('Imperial credits');
  });

  it('follows the ship set, telling its listeners only when the money changes', () => {
    expect(moneyNow()).toBe(MONEY.credits);
    const heard = [];
    const off = onMoney((m) => heard.push(m.id));
    setMoneyShip('xwing');
    setMoneyShip('falcon'); // (the same money: nothing to tell)
    expect(priced(10)).toBe('10 cr');
    setMoneyShip('rv');
    expect(said(3)).toBe('$3');
    setMoneyShip(null);
    off();
    setMoneyShip('cruiser');
    expect(heard).toEqual(['imperial', 'dollars', 'credits']);
    expect(moneyName()).toBe('Schmeckles');
    setMoneyShip(null);
    expect(moneyNow()).toBe(MONEY.credits);
  });
});

// (where a sum is shown with a ship to show it in: the map, the hangar and the flight HUD write it through
// priced or said, never a mark of their own)
describe('the mark is written only here', () => {
  it('appears in no file of the universe, the hangar or the HUD', async () => {
    const { readdirSync, readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.jsx?$/.test(e.name) && !/\.test\./.test(e.name) ? [join(dir, e.name)] : []));
    const root = join(import.meta.dirname, '..');
    const found = ['components/universe', 'components/hangar', 'runtime/hud'].flatMap((d) => files(join(root, d))).filter((f) => readFileSync(f, 'utf8').includes('¢'));
    expect(found).toEqual([]);
  });
});
