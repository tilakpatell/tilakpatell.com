import { describe, expect, it } from 'vitest';
import { JOBS_KEY, STANDING, WAR_POINTS, keptJobs, paysOf, readJobs, standingOf, warPointsOf } from './jobRank';

describe('what a job pays besides the wallet', () => {
  it('counts the jobs done on each world under one key, only ever up', () => {
    expect(JOBS_KEY).toBe('tp-galaxy-jobs');
    expect(readJobs(null, 'lothal')).toBe(0);
    expect(readJobs({ lothal: 'x' }, 'lothal')).toBe(0);
    expect(readJobs({ lothal: -2 }, 'lothal')).toBe(0);
    expect(readJobs({ lothal: 4.7 }, 'lothal')).toBe(4);
    const one = keptJobs({ endor: 2 }, 'lothal');
    expect(one).toEqual({ endor: 2, lothal: 1 });
    expect(keptJobs(one, 'lothal')).toEqual({ endor: 2, lothal: 2 });
    expect(keptJobs([1, 2], 'hoth')).toEqual({ hoth: 1 });
  });

  it('starts you a stranger and moves you up the world’s ladder, saying how many to the next', () => {
    expect(standingOf(0)).toEqual({ rank: 0, name: 'Stranger', more: 0, next: { name: 'Hired hand', left: 3 } });
    expect(standingOf(2).next.left).toBe(1);
    expect(standingOf(3)).toMatchObject({ rank: 1, name: 'Hired hand', more: 1, next: { name: 'Trusted', left: 7 } });
    expect(standingOf(1e6)).toEqual({ rank: STANDING.length - 1, name: STANDING.at(-1).name, more: STANDING.at(-1).more, next: null });
    expect(standingOf(NaN).rank).toBe(0);
    for (let i = 1; i < STANDING.length; i++) {
      expect(STANDING[i].at).toBeGreaterThan(STANDING[i - 1].at);
      expect(STANDING[i].more).toBeGreaterThanOrEqual(STANDING[i - 1].more);
    }
  });

  it('pays a job its own and the standing’s on top, whole and never less than one', () => {
    expect(paysOf({ pay: 2 }, 0)).toBe(2);
    expect(paysOf({ pay: 2 }, 3)).toBe(3);
    expect(paysOf({ pay: 1 }, 25)).toBe(4);
    expect(paysOf({}, 0)).toBe(1);
    expect(paysOf(null, 10)).toBe(3);
  });

  it('gives your side a point for a job against the war’s holder, and nobody one otherwise', () => {
    const sworn = { side: 'rebel', owner: 'empire', war: 'gcw' };
    expect(warPointsOf({ war: true }, sworn)).toBe(WAR_POINTS);
    expect(warPointsOf({ war: true }, { ...sworn, side: null })).toBe(0);
    expect(warPointsOf({ war: true }, { ...sworn, owner: 'rebel' })).toBe(0);
    expect(warPointsOf({ war: true }, null)).toBe(0);
    expect(warPointsOf({}, sworn)).toBe(0);
  });
});
