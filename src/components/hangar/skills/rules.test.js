import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS } from '../../Achievements';
import { BATTLEFRONT, BRANCHES, KEYS, NODES } from './tree';
import { SKILL_NODES } from '../../universe/shared/hangar';
import { LEGEND, canCarry, canTake, effectsOf, keyMet, legendRank, maxPoints, pointsOf, readSkills, resetCost, treeCost, withTaken } from './rules';

const all = Object.keys(ACHIEVEMENTS);
const countable = all.filter((id) => !BATTLEFRONT.includes(id)).length;
const plenty = { earned: 70, achievements: [KEYS.starwars[0], KEYS.rickmorty[0], KEYS.breakingbad[0], KEYS.universe[0]] };
// (nothing in the tree waits for anything now: a node that would, while a test runs)
const SOON = 'test-soon';
const withSoon = (fn) => {
  NODES[SOON] = { branch: 'guns', row: 4, cost: 2, name: 'Soon', line: '', does: {}, soon: true };
  try {
    fn();
  } finally {
    delete NODES[SOON];
  }
};

describe('the skill tree', () => {
  it('costs 60, between four fifths of the most the site gives and the most', () => {
    expect(treeCost()).toBe(60);
    expect(0.8 * maxPoints(countable)).toBeLessThanOrEqual(treeCost());
    expect(treeCost()).toBeLessThanOrEqual(maxPoints(countable));
    expect(maxPoints(countable)).toBe(70);
  });
  it('names only achievements there are', () => {
    for (const id of [...Object.values(KEYS).flat(), ...BATTLEFRONT]) expect(ACHIEVEMENTS[id], id).toBeTruthy();
  });
  it('opens every branch from two first-row nodes that need nothing, and asks no other branch for anything', () => {
    for (const b of BRANCHES) {
      const first = Object.values(NODES).filter((n) => n.branch === b && n.row === 1);
      expect(first).toHaveLength(2);
      for (const n of first) expect(n.key).toBeUndefined();
    }
  });
  it('costs 15 a branch', () => {
    for (const b of BRANCHES) expect(Object.values(NODES).filter((n) => n.branch === b).reduce((s, n) => s + n.cost, 0)).toBe(15);
  });
});

describe('the points', () => {
  it('come from levels, Legend ranks and achievements', () => {
    const p = pointsOf({ level: 3, xp: 200, achievements: Array.from({ length: 12 }, (_, i) => all[i]) });
    expect(p.levels).toBe(2);
    expect(p.legend).toBe(0);
    expect(p.deeds).toBe(2);
    expect(p.earned).toBe(4);
  });
  it('rank Legend past level eleven, at most ten times', () => {
    expect(legendRank(13999)).toBe(0);
    expect(legendRank(14000)).toBe(1);
    expect(legendRank(17000)).toBe(2);
    expect(legendRank(1e9)).toBe(10);
  });
  it('counts a rank’s points the same from its least xp as from anywhere within it (the provider keys the tree on the rank)', () => {
    for (let rank = 0; rank <= LEGEND.most; rank++) {
      const least = LEGEND.from + LEGEND.every * rank;
      expect(legendRank(least)).toBe(rank);
      expect(pointsOf({ level: 11, xp: least })).toEqual(pointsOf({ level: 11, xp: least + (rank < LEGEND.most ? LEGEND.every - 1 : 1e9) }));
    }
    // (below the first rank: any xp is rank nought)
    expect(pointsOf({ level: 3, xp: LEGEND.from })).toEqual(pointsOf({ level: 3, xp: 0 }));
  });
  it('count no Battlefront achievement, and no more than fifty from them all', () => {
    expect(pointsOf({ level: 1, xp: 0, achievements: BATTLEFRONT }).deeds).toBe(0);
    expect(pointsOf({ level: 1, xp: 0, achievements: all }).deeds).toBeLessThanOrEqual(50);
  });
});

describe('taking a node', () => {
  it('needs one of the row above, in its own branch', () => {
    expect(canTake([], 'deflectors', plenty).why).toBe('parent');
    expect(canTake(['afterburn'], 'deflectors', plenty).ok).toBe(true);
    expect(canTake(['trigger'], 'deflectors', plenty).why).toBe('parent');
  });
  it('needs its universe’s key where it has one', () => {
    const path = ['afterburn', 'deflectors', 'slipstream'];
    expect(canTake(path, 'kesselrun', { earned: 70, achievements: [] }).why).toBe('key');
    expect(canTake(path, 'kesselrun', plenty).ok).toBe(true);
    expect(keyMet('starwars', [KEYS.starwars[0]])).toBe(true);
    expect(keyMet('starwars', [KEYS.rickmorty[0]])).toBe(false);
  });
  it('waits for what isn’t here yet, and for the points', () => {
    withSoon(() => expect(canTake(['trigger', 'loader', 'longlock'], SOON, plenty).why).toBe('soon'));
    expect(canTake([], 'afterburn', { earned: 0, achievements: [] }).why).toBe('points');
    expect(canTake(['afterburn'], 'afterburn', plenty).why).toBe('taken');
  });
});

describe('the nodes kept', () => {
  it('stand in the order taken while the points last', () => {
    expect(readSkills({ nodes: ['afterburn', 'trim', 'deflectors'] }, { earned: 2, achievements: [] })).toEqual(['afterburn', 'trim']);
  });
  it('drop what’s unknown, what lost its parent and what isn’t here yet', () => {
    withSoon(() => expect(readSkills({ nodes: ['nope', 'deflectors', 'afterburn', SOON] }, plenty)).toEqual(['afterburn']));
    expect(readSkills('junk', plenty)).toEqual([]);
    expect(readSkills(null, plenty)).toEqual([]);
  });
});

describe('what they do', () => {
  it('adds and multiplies, and is neutral for what’s not taken', () => {
    const fx = effectsOf(['afterburn', 'trigger', 'racks']);
    expect(fx.boost).toBeCloseTo(0.1);
    expect(fx.cadence).toBeCloseTo(0.92);
    expect(fx.ammo).toBe(1);
    expect(fx.accel).toBe(0);
    expect(fx.regen).toBe(1);
    expect(fx.carry).toEqual([]);
    expect(fx.arms).toEqual([]);
  });
  it('opens the unique weapons, one a node, the last thing in its branch', () => {
    expect(effectsOf(['u-seismic', 'u-amban', 'trigger']).arms).toEqual(['seismic', 'amban']);
    const unique = Object.values(NODES).filter((n) => n.arms);
    expect(unique).toHaveLength(8);
    for (const n of unique) {
      expect(n.row).toBe(4);
      expect(n.key).toBeTruthy();
      expect(n.soon).toBeUndefined();
    }
  });
  it('names the shipyard’s skill locks as the tree names its nodes, each opening the weapon it sells', () => {
    for (const [id, name] of Object.entries(SKILL_NODES)) {
      expect(NODES[id]?.name, id).toBe(name);
      expect(NODES[id].arms, id).toBe(id.slice(2));
    }
    expect(Object.keys(SKILL_NODES)).toEqual(Object.keys(NODES).filter((id) => NODES[id].arms && NODES[id].branch === 'guns'));
  });
  it('lets a unique weapon be taken once its row-3 node, its key and the points are there', () => {
    expect(canTake(['trigger', 'loader'], 'u-seismic', plenty).why).toBe('parent');
    expect(canTake(['trigger', 'loader', 'longlock'], 'u-seismic', { earned: 70, achievements: [KEYS.rickmorty[0]] }).why).toBe('key');
    expect(canTake(['trigger', 'loader', 'longlock'], 'u-seismic', plenty).ok).toBe(true);
    expect(canTake(['tough', 'medic', 'hardhit'], 'u-gauntlet', plenty).ok).toBe(true);
  });
  it('lets any ship carry a crew’s pair once its node is taken', () => {
    expect(canCarry(effectsOf([]), 'xwing', 'cruiser')).toBe(false);
    expect(canCarry(effectsOf(['b-cruiser']), 'xwing', 'cruiser')).toBe(true);
    expect(canCarry(effectsOf([]), 'xwing', 'xwing')).toBe(true);
  });
  it('resets free the first time, and for 500 credits after', () => {
    expect(resetCost(0)).toBe(0);
    expect(resetCost(1)).toBe(500);
    expect(resetCost(7)).toBe(500);
  });
});

describe('a node taken, as the save keeps it', () => {
  it('goes on the end of the save as it was, so a dip in the points loses nothing for good', () => {
    const next = withTaken(['afterburn', 'deflectors'], 'trigger');
    expect(next).toEqual(['afterburn', 'deflectors', 'trigger']);
    expect(withTaken(next, 'afterburn')).toBe(next);
    expect(readSkills({ nodes: next }, { earned: 2, achievements: [] })).toEqual(['afterburn', 'trigger']);
    expect(readSkills({ nodes: next }, { earned: 4, achievements: [] })).toEqual(next);
  });
  it('reads a broken save as nothing taken yet', () => {
    expect(withTaken(null, 'trim')).toEqual(['trim']);
  });
});
