import { describe, expect, it } from 'vitest';
import { beatOf, choicesOf, lengthsOf } from './powersTabRules';

describe('the Hangar’s powers', () => {
  it('offer each slot the ship’s own first, then the other crews’, each locked till the node that lends it', () => {
    const g = choicesOf('xwing', 'primary', []);
    expect(g.map((c) => c.id)).toEqual(['focus', 'odds', 'portal', 'magnets']);
    expect(g[0]).toMatchObject({ crew: 'xwing', own: true, locked: false, opens: null });
    expect(g[2]).toMatchObject({ crew: 'cruiser', own: false, locked: true, opens: 'Portal tech' });
    expect(choicesOf('xwing', 'primary', ['cruiser'])[2].locked).toBe(false);
    expect(choicesOf('rv', 'ultimate', []).map((c) => c.id)).toEqual(['heisenberg', 'salvo', 'quad', 'wubba']);
  });
  it('offer the Star Destroyer its own pair first and the four lenders’ after, and lend its pair to no one', () => {
    expect(choicesOf('destroyer', 'primary', []).map((c) => c.id)).toEqual(['tractor', 'focus', 'odds', 'portal', 'magnets']);
    expect(choicesOf('destroyer', 'ultimate', [])[0]).toMatchObject({ id: 'barrage', crew: 'destroyer', own: true, locked: false, opens: null });
    // (no node lends the tractor beam or the barrage: the tree's points are counted, skills/tree.js)
    for (const ship of ['xwing', 'falcon', 'cruiser', 'rv']) for (const slot of ['primary', 'ultimate']) expect(choicesOf(ship, slot, ['destroyer']).map((c) => c.crew), ship).not.toContain('destroyer');
  });
  it('offer nothing to a ship with no powers', () => {
    expect(choicesOf('nope', 'primary', [])).toEqual([]);
    expect(choicesOf(null, 'ultimate', null)).toEqual([]);
  });
  it('say a power’s lengths with the skills on them', () => {
    expect(lengthsOf('focus', {})).toEqual({ dur: 5, cool: 22 });
    expect(lengthsOf('focus', { powerDur: 1.2, powerCool: 0.85 })).toEqual({ dur: 6, cool: 18.7 });
    expect(lengthsOf('salvo', { powerDur: 1.2 }).cool).toBe(null);
  });
});

describe('a power’s beat', () => {
  it('shares its cycle between on and cooling, the skills on both', () => {
    expect(beatOf('focus', {})).toEqual({ dur: 5, cool: 22, on: 0.19 });
    expect(beatOf('focus', { powerDur: 1.2, powerCool: 0.85 }).on).toBeCloseTo(6 / 24.7, 2);
  });
  it('gives a short power a sliver still to be seen', () => {
    expect(beatOf('portal', {}).on).toBe(0.04);
  });
  it('gives the big one no cooling, only its time on', () => {
    expect(beatOf('salvo', {})).toEqual({ dur: 3.4, cool: null, on: 1 });
  });
});
