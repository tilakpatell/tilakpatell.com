import { describe, expect, it } from 'vitest';
import { CARDS, call, newTable } from './cards';

describe('the back table at The Creepy Morty', () => {
  it('deals from thirty cards, one to ten in three colours, shuffled by the seed', () => {
    const a = newTable(4);
    expect(a).toEqual(newTable(4));
    expect(a.deck.length + 1).toBe(CARDS.deck);
    const all = [a.card, ...a.deck];
    for (const c of all) {
      expect(c.n).toBeGreaterThanOrEqual(1);
      expect(c.n).toBeLessThanOrEqual(10);
      expect(CARDS.colours).toContain(c.colour);
    }
    expect(new Set(all.map((c) => `${c.n}${c.colour}`)).size).toBe(CARDS.deck);
    expect(newTable(5).deck.map((c) => c.n).join()).not.toBe(a.deck.map((c) => c.n).join());
    expect(a.chips).toBe(CARDS.start);
  });

  it('pays the stake on a right call, takes it on a wrong one, and the house has a tie', () => {
    const t = newTable(1);
    Object.assign(t, { card: { n: 4, colour: 'red' }, deck: [{ n: 7, colour: 'blue' }, { n: 2, colour: 'gold' }, { n: 2, colour: 'blue' }] });
    expect(call(t, 'higher', 2)).toEqual([{ type: 'right', card: { n: 7, colour: 'blue' }, won: 2 }]);
    expect(t.chips).toBe(CARDS.start + 2);
    expect(call(t, 'higher', 3)).toEqual([{ type: 'wrong', card: { n: 2, colour: 'gold' }, lost: 3 }]);
    expect(call(t, 'lower', 1)).toEqual([{ type: 'tie', card: { n: 2, colour: 'blue' }, lost: 1 }]);
    expect(t.chips).toBe(CARDS.start - 2);
  });

  it('pays double when the card turned is the colour of the one showing', () => {
    const t = newTable(1);
    Object.assign(t, { card: { n: 3, colour: 'gold' }, deck: [{ n: 9, colour: 'gold' }] });
    expect(call(t, 'higher', 3)[0]).toEqual({ type: 'right', card: { n: 9, colour: 'gold' }, won: 6, pair: true });
  });

  it('takes a stake of one to three, and no more than the chips there are', () => {
    const t = newTable(2);
    expect(call(t, 'higher', 0)).toEqual([]);
    expect(call(t, 'higher', 4)).toEqual([]);
    expect(call(t, 'sideways', 1)).toEqual([]);
    t.chips = 2;
    expect(call(t, 'higher', 3)).toEqual([]);
  });

  it('is won at the target, lost at nothing, and then deals no more', () => {
    const t = newTable(1);
    Object.assign(t, { chips: CARDS.target - 1, card: { n: 1, colour: 'red' }, deck: [{ n: 5, colour: 'blue' }, { n: 6, colour: 'blue' }] });
    expect(call(t, 'higher', 1).at(-1)).toEqual({ type: 'won', rounds: 1 });
    expect(t.state).toBe('won');
    expect(call(t, 'higher', 1)).toEqual([]);
    const u = newTable(1);
    Object.assign(u, { chips: 1, card: { n: 9, colour: 'red' }, deck: [{ n: 10, colour: 'blue' }] });
    expect(call(u, 'lower', 1).at(-1)).toEqual({ type: 'broke' });
    expect(u.state).toBe('broke');
  });

  it('shuts the table after its last hand, short of the target', () => {
    const t = newTable(3);
    let last = [];
    while (t.state === 'on') {
      t.chips = 10; // (kept at the table)
      last = call(t, t.card.n <= 5 ? 'higher' : 'lower', 1);
    }
    expect(t.rounds).toBe(CARDS.hands);
    expect(last.at(-1)).toEqual({ type: 'closed' });
    expect(t.state).toBe('closed');
  });

  it('shuffles a new deck when this one runs out', () => {
    const t = newTable(3);
    t.deck = [];
    const [e] = call(t, 'higher', 1);
    expect(e.card.n).toBeGreaterThanOrEqual(1);
    expect(t.deck).toHaveLength(CARDS.deck - 1);
  });

  it('rewards a sensible player more often than a reckless one', () => {
    const play = (seed, pick) => {
      const t = newTable(seed);
      for (let i = 0; i < 300 && t.state === 'on'; i++) pick(t);
      return t.state;
    };
    let sensible = 0;
    let reckless = 0;
    let timid = 0;
    for (let seed = 1; seed <= 400; seed++) {
      if (play(seed, (t) => call(t, t.card.n <= 5 ? 'higher' : 'lower', Math.min(t.chips, t.card.n <= 3 || t.card.n >= 8 ? 3 : 1))) === 'won') sensible++;
      if (play(seed, (t) => call(t, t.card.n % 2 ? 'higher' : 'lower', Math.min(3, t.chips))) === 'won') reckless++;
      if (play(seed, (t) => call(t, t.card.n <= 5 ? 'higher' : 'lower', 1)) === 'won') timid++;
    }
    // (about seven in ten, two in ten, and all but never: the odds measured over two thousand tables)
    expect(sensible / 400).toBeGreaterThan(0.55);
    expect(sensible / 400).toBeLessThan(0.85);
    expect(reckless / 400).toBeLessThan(0.35);
    expect(timid / 400).toBeLessThan(0.02); // (only every call right and most of them doubled)
  });
});
