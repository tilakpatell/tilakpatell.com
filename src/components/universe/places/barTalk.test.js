import { describe, expect, it } from 'vitest';
import { barTalk } from './barTalk';

const tip = (label, sell, d = 2) => ({ stationId: label, label, sell, d, pocket: null });
const want = (name, d) => ({ id: name.toLowerCase(), name, sector: [d, 0, 0], d });

describe('what the bartender tells you', () => {
  it('tips the good you hold that pays most over here, before what the station trades', () => {
    const tips = { iron: tip('Vex', 30), medicine: tip('Orl', 60), food: tip('Pell', 200) };
    const here = { iron: 20, medicine: 50, food: 40 };
    // (held: iron gains 1.5, medicine 1.2; food, not held, gains 5 and waits)
    const t = barTalk({ tips, here, held: ['medicine', 'iron'], sells: ['food'] }).tip;
    expect(t).toMatchObject({ good: 'iron', label: 'Vex', sell: 30, d: 2 });
    expect(t.gain).toBeCloseTo(1.5);
    // (nothing held with a tip: the station's own goods)
    expect(barTalk({ tips, here, held: ['ice'], sells: ['food', 'iron'] }).tip.good).toBe('food');
  });

  it('says where a good you hold is wanted, the nearest first, else one the station trades, else any', () => {
    const wants = { iron: want('Forge', 5), components: want('Reef', 2), food: want('Belt', 1) };
    expect(barTalk({ wants, held: ['iron', 'components'], sells: ['food'] }).want).toEqual({ good: 'components', area: 'Reef', d: 2 });
    expect(barTalk({ wants, held: ['ice'], sells: ['iron'] }).want).toEqual({ good: 'iron', area: 'Forge', d: 5 });
    expect(barTalk({ wants, held: [], sells: ['ice'] }).want).toEqual({ good: 'food', area: 'Belt', d: 1 });
  });

  it('knows nothing it can’t: no tips, no wants worked out yet, an empty hold', () => {
    expect(barTalk()).toEqual({ tip: null, want: null });
    expect(barTalk({ tips: { iron: null }, here: { iron: 10 }, held: ['iron'], wants: null })).toEqual({ tip: null, want: null });
  });

  it('is the same whatever order it’s told things in, a good’s id between equals', () => {
    const tips = { b: tip('X', 20), a: tip('Y', 20) };
    const here = { a: 10, b: 10 };
    expect(barTalk({ tips, here, held: ['b', 'a'] }).tip.good).toBe('a');
    expect(barTalk({ tips, here, held: ['a', 'b'] }).tip.good).toBe('a');
    const wants = { z: want('Z', 3), y: want('Y', 3) };
    expect(barTalk({ wants, held: ['z', 'y'] }).want.good).toBe('y');
  });
});
