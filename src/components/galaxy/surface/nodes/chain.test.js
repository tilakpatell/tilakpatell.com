import { describe, expect, it } from 'vitest';
import { stepOf, warmedIn } from './chain';
import { STEPS } from '../../../../lib/three/pace';

const chainOf = (name, log) => ({ name, dispose: () => log.push(`dispose ${name}`) });

describe('the pace’s step for a sharpness', () => {
  it('is the nearest of the pace’s own', () => {
    STEPS.forEach((k, i) => expect(stepOf(k)).toBe(i));
    expect(stepOf(0.99)).toBe(0);
  });
});

describe('a chain that takes another’s place', () => {
  it('is drawn aside before it is taken, the one on screen left alone meanwhile', async () => {
    const log = [];
    const next = chainOf('next', log);
    const took = await warmedIn(next, { replacing: true, stale: () => false, warm: async (c) => void log.push(`warm ${c.name}`) });
    expect(took).toBe(true);
    // (the old chain is the caller’s to let go, once it has the new one: nothing is disposed here)
    expect(log).toEqual(['warm next']);
  });

  it('is taken as it is when nothing is on screen yet: the first chain is drawn under the veil', async () => {
    const log = [];
    const took = await warmedIn(chainOf('first', log), { replacing: false, stale: () => false, warm: async () => void log.push('warm') });
    expect(took).toBe(true);
    expect(log).toEqual([]);
  });

  it('is let go, undrawn, when it was overtaken while it was built', async () => {
    const log = [];
    const took = await warmedIn(chainOf('late', log), { replacing: true, stale: () => true, warm: async () => void log.push('warm') });
    expect(took).toBe(false);
    expect(log).toEqual(['dispose late']);
  });

  it('is let go when it was overtaken while it was drawn aside', async () => {
    const log = [];
    let stale = false;
    const took = await warmedIn(chainOf('late', log), { replacing: true, stale: () => stale, warm: async () => void (stale = true) });
    expect(took).toBe(false);
    expect(log).toEqual(['dispose late']);
  });

  it('is taken all the same when it cannot be drawn aside', async () => {
    const log = [];
    const took = await warmedIn(chainOf('next', log), { replacing: true, stale: () => false, warm: async () => { throw new Error('no target'); } });
    expect(took).toBe(true);
    expect(log).toEqual([]);
  });
});
