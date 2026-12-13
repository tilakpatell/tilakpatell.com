import { describe, expect, it } from 'vitest';
import { BAR, DOCK_WORDS, HAGGLE, MARKET, THINGS } from './words';
import { setMoneyShip } from '../../lib/money';

describe('the line said as a thing comes in reach', () => {
  it('names the key the player holds, E unless told, and none on a touch screen', () => {
    expect(THINGS.prompt('mine', 'Aleba Belt')).toBe('E: Mine · Aleba Belt');
    expect(THINGS.prompt('mine', 'Aleba Belt', 'rich', 'X')).toBe('X: Mine · Aleba Belt · rich');
    expect(THINGS.prompt('salvage', 'Hulk 7', null, null)).toBe('Salvage · Hulk 7'); // (a touch screen: no key)
  });
});

describe('short of money, in the money of the ship you fly', () => {
  it('says Schmeckles in the cruiser and dollars in the RV, as their prices are, and credits with no ship', () => {
    setMoneyShip('cruiser');
    expect(MARKET.why.credits).toBe('Not enough Schmeckles.');
    expect(MARKET.jobWhy.credits).toBe('Not enough Schmeckles for the deposit.');
    expect(MARKET.worksWhy.credits).toBe('Not enough Schmeckles for the fee.');
    setMoneyShip('rv');
    expect(MARKET.why.credits).toBe('Not enough dollars.');
    setMoneyShip(null);
    expect(MARKET.why.credits).toBe('Not enough credits.');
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

describe('a station’s services, walked up to (lane 4d)', () => {
  it('prompts each by its own word and its sign', () => {
    expect(DOCK_WORDS.at('stall', 'Trade goods')).toBe(DOCK_WORDS.trade('Trade goods'));
    expect(DOCK_WORDS.at('board', 'The exchange')).toBe('Trade · The exchange');
    expect(DOCK_WORDS.at('bench', 'The workshop')).toBe('Work · The workshop');
    expect(DOCK_WORDS.at('jobs', 'The job board')).toBe('Find work · The job board');
    expect(DOCK_WORDS.at('bar', 'The cantina')).toBe('Talk · The cantina');
    expect(DOCK_WORDS.at('yard', 'The outfitter')).toBe('Refit · The outfitter');
    expect(DOCK_WORDS.at('nobody', 'X')).toBe('Trade · X');
  });

  it('has the bartender tell a tip and a want in the ship’s money and the family’s voice, or that there’s nothing', () => {
    setMoneyShip(null);
    const tip = { good: 'medicine', name: 'medicine', label: 'Vex Dock', sell: 1128, d: 3, pocket: null };
    const want = { good: 'iron', name: 'iron', area: 'The Dyson forge', d: 1 };
    expect(BAR.who('sw')).toBe('The cantina keeper');
    expect(BAR.who('nobody')).toBe('The barkeep');
    expect(BAR.lines('own', { tip, want })).toEqual(['Word is Vex Dock pays 1,128 ¢ for medicine, 3 sectors out.', 'The Dyson forge can’t get enough iron, a sector out.']);
    for (const family of ['own', 'rm', 'sw']) {
      const [a, b] = BAR.lines(family, { tip, want });
      expect(a).toContain('Vex Dock');
      expect(a).toContain('1,128');
      expect(b).toContain('The Dyson forge');
      expect(BAR.lines(family, {})).toHaveLength(1);
    }
    expect(BAR.lines('rm', { want: { ...want, d: 0 } })[0]).toContain('right here in this sector.');
    expect(BAR.lines('sw', { tip: { ...tip, pocket: 'curve' } })[0]).toContain('out past the rift');
  });
});
