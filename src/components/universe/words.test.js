import { describe, expect, it } from 'vitest';
import { HAGGLE, THINGS } from './words';
import { setMoneyShip } from '../../lib/money';

describe('the line said as a thing comes in reach', () => {
  it('names the key the player holds, E unless told, and none on a touch screen', () => {
    expect(THINGS.prompt('mine', 'Aleba Belt')).toBe('E: Mine · Aleba Belt');
    expect(THINGS.prompt('mine', 'Aleba Belt', 'rich', 'X')).toBe('X: Mine · Aleba Belt · rich');
    expect(THINGS.prompt('salvage', 'Hulk 7', null, null)).toBe('Salvage · Hulk 7'); // (a touch screen: no key)
  });
});

describe('a vendor’s answer to a counter', () => {
  it('names them by their kind and the station’s family, and says the price it came to in the ship’s money', () => {
    setMoneyShip(null);
    expect(HAGGLE.who('junk', 'sw')).toBe('The Toydarian');
    expect(HAGGLE.who('clerk', 'rm')).toBe('The Federation clerk');
    expect(HAGGLE.who('nobody', 'own')).toBe('The stall-keeper');
    expect(HAGGLE.said('stall', 'own', { k: 1, price: 1128, moved: true })).toBe('The stall-keeper: “Call it 1,128 ¢, then.”');
    expect(HAGGLE.said('pawn', 'rm', { k: 3, price: 60, moved: true })).toContain('60');
  });

  it('says why there’s nothing to be had, for the feared, and walking away', () => {
    expect(HAGGLE.said('clerk', 'sw', { k: 1, price: 9, moved: false })).toBe('The Imperial clerk: “The tariff is fixed. No exceptions.”');
    expect(HAGGLE.said('stall', 'own', { k: 1, price: 9, moved: false, feared: true })).toContain('Full price');
    expect(HAGGLE.said('junk', 'sw', { k: 0, price: 9, gone: true })).toContain('No more talk');
  });
});
