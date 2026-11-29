import { describe, expect, it, vi } from 'vitest';
import { flySteps } from './fly-steps.mjs';

// what the endless check hands the flight's steps, faked: a page never touched, and nothing
// that comes up
const deps = (o = {}) => ({
  page: {},
  until: vi.fn(async () => false),
  fail: vi.fn(),
  inSpace: vi.fn(async () => false),
  findBody: vi.fn(async () => ({ found: null, tried: [] })),
  browser: null,
  base: 'http://127.0.0.1:5192',
  quality: 'mid',
  errors: [],
  park: vi.fn(),
  root: '/repo',
  ...o,
});

describe('the planet flight’s steps in the endless check', () => {
  it('lends dive, ground, back and weigh, and does nothing till one runs', () => {
    const d = deps();
    const steps = flySteps(d);
    expect(Object.keys(steps).sort()).toEqual(['back', 'dive', 'ground', 'weigh']);
    for (const s of Object.values(steps)) expect(typeof s).toBe('function');
    for (const f of [d.until, d.fail, d.inSpace, d.findBody, d.park]) expect(f).not.toHaveBeenCalled();
  });

  it('dives only from space, and looks for a rocky body there', async () => {
    const d = deps();
    await flySteps(d).dive();
    expect(d.inSpace).toHaveBeenCalledWith('dive');
    expect(d.findBody).not.toHaveBeenCalled();
    const e = deps({ inSpace: vi.fn(async () => true), findBody: vi.fn(async () => ({ found: null, tried: ['E:1,0:3'] })) });
    await flySteps(e).dive();
    expect(e.findBody).toHaveBeenCalledWith('rock');
    expect(e.fail).toHaveBeenCalledWith('dive: no landable body in E:1,0:3');
  });

  it('sets down only on a flight that came up, and comes back only from a dive', async () => {
    const d = deps();
    const steps = flySteps(d);
    await steps.ground();
    expect(d.fail).toHaveBeenLastCalledWith('ground: no flight up to land (the `dive` step first)');
    await steps.back();
    expect(d.fail).toHaveBeenLastCalledWith('back: no dive to come back from (the `dive` step first)');
    expect(d.fail).toHaveBeenCalledTimes(2);
  });
});
