import { describe, expect, it } from 'vitest';
import { BRANCHES, NODES } from './skills/tree';
import { branchSum, columnsOf, effectChips, nodeCard, resetLabel, tiersOf } from './skillsTabRules';

describe('the Hangar’s skills', () => {
  it('lay the tree out in four columns, a branch each, rows 1 to 4, every node once', () => {
    const cols = columnsOf();
    expect(cols.map((c) => c.branch)).toEqual(BRANCHES);
    for (const c of cols) {
      expect(typeof c.label).toBe('string');
      expect(c.about.length).toBeGreaterThan(10);
      expect(c.rows).toHaveLength(4);
    }
    const all = cols.flatMap((c) => c.rows.flat());
    expect(new Set(all).size).toBe(Object.keys(NODES).length);
    expect(cols[0].rows[0]).toEqual(['afterburn', 'trim']);
  });
  it('say what each node needs, or that it’s taken', () => {
    expect(nodeCard('afterburn', [], { ok: true, why: null })).toMatchObject({ id: 'afterburn', state: 'open', name: 'Afterburn', cost: '1 point', says: 'Take it' });
    expect(nodeCard('deflectors', [], { ok: false, why: 'parent' })).toMatchObject({ state: 'parent', cost: '2 points', says: 'Take one from tier 1 first' });
    expect(nodeCard('instinct', [], { ok: false, why: 'parent' }).says).toBe('Take one from tier 3 first');
    expect(nodeCard('afterburn', ['afterburn'], { ok: false, why: 'taken' })).toMatchObject({ state: 'taken', says: 'Taken' });
    expect(nodeCard('kesselrun', [], { ok: false, why: 'key' }).says).toBe('Needs an achievement from Star Wars');
    expect(nodeCard('b-cruiser', [], { ok: false, why: 'key' }).says).toBe('Needs an achievement from Rick and Morty');
    expect(nodeCard('u-seismic', [], { ok: false, why: 'soon' }).says).toBe('Not here yet');
    expect(nodeCard('racks', [], { ok: false, why: 'points' }).says).toBe('Short of points');
    expect(nodeCard('racks', [], { ok: false, why: 'points' }, 0).says).toBe('Needs 1 more point');
    expect(nodeCard('deflectors', ['afterburn'], { ok: false, why: 'points' }, 0).says).toBe('Needs 2 more points');
    expect(nodeCard('deflectors', ['afterburn'], { ok: false, why: 'points' }, 1).says).toBe('Needs 1 more point');
  });
  it('name the universe a skill needs an achievement from, and only then', () => {
    expect(nodeCard('kesselrun', [], { ok: false, why: 'parent' }).from).toBe('Star Wars');
    expect(nodeCard('u-energon', [], { ok: false, why: 'parent' }).from).toBe('The universe’s worlds');
    expect(nodeCard('afterburn', [], { ok: true }).from).toBe(null);
  });
  it('call a node taken whatever the rules say of it now', () => {
    expect(nodeCard('trim', ['trim'], { ok: false, why: 'points' }).state).toBe('taken');
  });
  it('price the reset: free the first time, then in credits', () => {
    expect(resetLabel(0)).toBe('Reset the tree (free this once)');
    expect(resetLabel(500)).toBe('Reset the tree · 500 ¢');
  });
});

// (what the rules would say: taken, open in tier 1 and in a tier under one taken, the tier above wanted otherwise)
const canFor = (nodes) => (id) => {
  if (nodes.includes(id)) return { ok: false, why: 'taken' };
  const n = NODES[id];
  const open = n.row === 1 || nodes.some((t) => NODES[t].branch === n.branch && NODES[t].row === n.row - 1);
  return open ? { ok: true, why: null } : { ok: false, why: 'parent' };
};
const flight = () => columnsOf()[0];

describe('a skill’s numbers', () => {
  it('read as the Shipyard reads the same: an adder’s share, a multiplier’s change, a count as more', () => {
    expect(effectChips('afterburn')).toEqual([{ amount: '+10%', what: 'Boost' }]);
    expect(effectChips('plating')).toEqual([{ amount: '−10%', what: 'Damage taken' }]);
    expect(effectChips('deflectors')).toEqual([{ amount: '+25%', what: 'Shield recharge' }]);
    expect(effectChips('racks')).toEqual([{ amount: '+1', what: 'Ordnance round' }]);
    expect(effectChips('slipstream')).toEqual([
      { amount: '+10%', what: 'Cruise' },
      { amount: '+15%', what: 'Acceleration' },
    ]);
  });
  it('turn the primary’s shorter wait into a fire rate', () => {
    expect(effectChips('trigger')).toEqual([{ amount: '+9%', what: 'Primary fire rate' }]);
  });
  it('say what a unique weapon’s skill and a lent pair of powers open', () => {
    expect(effectChips('u-seismic')).toEqual([{ amount: 'Opens', what: 'a unique weapon' }]);
    expect(effectChips('b-rv')).toEqual([{ amount: 'Lends', what: 'two powers to any ship' }]);
  });
  it('give every skill a name for each of its numbers', () => {
    for (const id of Object.keys(NODES)) {
      const chips = effectChips(id);
      expect(chips.length, id).toBeGreaterThan(0);
      for (const c of chips) expect(c.what, id).not.toMatch(/^[a-z]+[A-Z]?[a-z]*$/);
    }
    expect(effectChips('nothing')).toEqual([]);
  });
});

describe('a branch in tiers', () => {
  it('opens the first tier from the start and each one under it once one above is taken', () => {
    const none = tiersOf(flight(), [], canFor([]), 0);
    expect(none.map((t) => t.open)).toEqual([true, false, false, false]);
    expect(none.map((t) => t.done)).toEqual([false, false, false, false]);
    expect(none[0].says).toBe('Open from the start');
    expect(none[1].says).toBe('Needs one from tier 1');
    const one = tiersOf(flight(), ['afterburn'], canFor(['afterburn']), 1);
    expect(one.map((t) => t.open)).toEqual([true, true, false, false]);
    expect(one.map((t) => t.done)).toEqual([true, false, false, false]);
    expect(one[1].says).toBe('Open');
  });
  it('holds every skill of the branch once, a card each, tier by tier', () => {
    const t = tiersOf(flight(), ['afterburn'], canFor(['afterburn']), 1);
    expect(t.map((x) => x.cards.map((c) => c.id))).toEqual([
      ['afterburn', 'trim'],
      ['deflectors', 'plating'],
      ['slipstream', 'hotdrive'],
      ['instinct', 'kesselrun'],
    ]);
    expect(t[0].cards[0].state).toBe('taken');
    expect(t[0].cards[1].state).toBe('open');
    expect(t[1].cards[0]).toMatchObject({ state: 'open', points: 2 });
    expect(t[2].cards[0].says).toBe('Take one from tier 2 first');
  });
  it('sums a branch: points spent of its whole, and how many skills can be taken now', () => {
    expect(branchSum(flight(), [], canFor([]))).toEqual({ spent: 0, total: 15, ready: 2 });
    expect(branchSum(flight(), ['afterburn', 'deflectors'], canFor(['afterburn', 'deflectors']))).toEqual({ spent: 3, total: 15, ready: 4 });
    for (const c of columnsOf()) expect(branchSum(c, [], canFor([])).total).toBe(15);
  });
});
