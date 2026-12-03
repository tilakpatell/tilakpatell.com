import { describe, expect, it, vi } from 'vitest';
import { DIVE_IN, flySteps, offSpot, straightIn } from './fly-steps.mjs';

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

  it('dives in at a slant, so the route carries a longitude and a bearing', async () => {
    // (straight at the middle the track is the ground's normal, and any way along the ground will do)
    expect(Math.hypot(DIVE_IN.from[0], DIVE_IN.from[2])).toBeGreaterThan(0);
    expect(DIVE_IN.from[2]).not.toBe(0);
    expect(DIVE_IN.aside).toBeGreaterThan(0);
    expect(DIVE_IN.aside).toBeLessThan(1);
    const asked = [];
    const page = { evaluate: vi.fn(async (fn, arg) => (asked.push(arg), false)) };
    const d = deps({ page, inSpace: vi.fn(async () => true), findBody: vi.fn(async () => ({ found: 'E:0,0:19:1:0', tried: [] })) });
    await flySteps(d).dive();
    expect(asked).toContainEqual({ id: 'E:0,0:19:1:0', ...DIVE_IN });
    expect(d.fail).toHaveBeenCalledWith("dive: E:0,0:19:1:0 wouldn't take the ship");
  });

  it('reads a route that came straight down as one', () => {
    expect(straightIn('at=43.8544,0.0000,0.0000')).toBe(true);
    expect(straightIn('at=14.3644,-31.2000,92.5000')).toBe(false);
    expect(straightIn('at=0.0000,0.0000,270.0000')).toBe(false);
    expect(straightIn('at=0.0000,12.0000,0.0000')).toBe(false);
    // (no spot it can read is no straight dive: the route's own check says so)
    expect(straightIn('')).toBe(false);
  });

  it('finds the flight over the spot its route named, or says why not', () => {
    const spot = [-2400.5, 1820.25];
    expect(offSpot({ spot, first: { x: -2400.5, y: 900, z: 1820.25 } })).toBe(null);
    expect(offSpot({ spot, first: { x: -2399.6, y: 900, z: 1821.2 } })).toBe(null);
    // (the route's `at` never read: it started where every flight to that planet starts)
    expect(offSpot({ spot: null, first: { x: 0, y: 900, z: 3400 } })).toMatch(/read no spot/);
    expect(offSpot(null)).toMatch(/no landing/);
    expect(offSpot({ spot, first: { x: -2400.5, y: 900, z: 1830 } })).toMatch(/9\.8 m from the spot/);
    expect(offSpot({ spot, first: { x: -2390, y: 900, z: 1820.25 } })).toMatch(/10\.5 m from the spot/);
    expect(offSpot({ spot: [Number.NaN, 0], first: { x: 0, y: 0, z: 0 } })).toMatch(/read no spot/);
    expect(offSpot({ spot, first: null })).toMatch(/no ship/);
  });
});
