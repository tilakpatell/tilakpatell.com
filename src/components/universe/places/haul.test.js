import { describe, expect, it } from 'vitest';
import { HAUL, cratesFor, createHaul, haulTrade, sledsOf, stepHaul } from './haul';

// a straight run from the ship (0, 0) to a stall 20 m north, through a door at 10 m
const PATH = [
  { x: 0, z: 0, room: 'bay' },
  { x: 0, z: -10, room: 'bay', door: 'd1' },
  { x: 0, z: -20, room: 'concourse' },
];
const run = (haul, seconds, step = 0.1, opts) => {
  const events = [];
  for (let t = 0; t < seconds - 1e-9; t += step) events.push(...stepHaul(haul, step, opts));
  return events;
};
const legTime = 20 / HAUL.speed;

describe('the crates a sled carries', () => {
  it('stands a crate for a unit, one at the least and no more than a sled holds', () => {
    expect(cratesFor(1)).toBe(1);
    expect(cratesFor(3)).toBe(3);
    expect(cratesFor(40)).toBe(HAUL.crates);
    expect(cratesFor(0)).toBe(0);
    expect(cratesFor(NaN)).toBe(0);
  });
});

describe('a good bought, carried to the ship', () => {
  it('goes out empty, takes its crates at the stall, and brings them back to the ship', () => {
    const haul = createHaul();
    expect(haulTrade(haul, { good: 'coaxium', n: 2, way: 'load', colour: '#3f8cff', path: PATH })).toBe(true);
    let [sled] = sledsOf(haul);
    expect(sled).toMatchObject({ good: 'coaxium', crates: 0, x: 0, z: 0, room: 'bay', colour: '#3f8cff' });
    // (half way out: still empty, facing north, along the way)
    run(haul, legTime / 2);
    [sled] = sledsOf(haul);
    expect(sled.crates).toBe(0);
    expect(sled.z).toBeCloseTo(-10, 0);
    expect(-Math.sin(sled.yaw)).toBeCloseTo(0, 5);
    expect(-Math.cos(sled.yaw)).toBeCloseTo(-1, 5);
    // (at the stall, and its crates loaded half way through its stop)
    const loaded = run(haul, legTime / 2 + HAUL.dwell);
    expect(loaded.map((e) => e.type)).toContain('loaded');
    [sled] = sledsOf(haul);
    expect(sled.crates).toBe(2);
    // (back at the ship with them, then they go in and the trip's done)
    const back = run(haul, legTime + HAUL.dwell + 0.2);
    expect(back.map((e) => e.type)).toEqual(['dropped', 'done']);
    expect(sledsOf(haul)).toEqual([]);
  });

  it('turns round at the stall to come back, facing the way it goes', () => {
    const haul = createHaul();
    haulTrade(haul, { good: 'beskar', n: 1, way: 'load', colour: '#aab2bc', path: PATH });
    run(haul, legTime + HAUL.dwell + legTime / 2);
    const [sled] = sledsOf(haul);
    expect(sled.z).toBeCloseTo(-10, 0);
    expect(-Math.cos(sled.yaw)).toBeCloseTo(1, 5);
  });
});

describe('a good sold, unloaded from the ship', () => {
  it('takes its crates out of the hold, carries them to the stall, leaves them and comes back empty', () => {
    const haul = createHaul();
    haulTrade(haul, { good: 'deathsticks', n: 9, way: 'unload', colour: '#ff6a5a', path: PATH });
    const first = run(haul, HAUL.dwell);
    expect(first.map((e) => e.type)).toEqual(['loaded']);
    expect(sledsOf(haul)[0].crates).toBe(HAUL.crates);
    const there = run(haul, legTime + HAUL.dwell);
    expect(there.map((e) => e.type)).toEqual(['dropped']);
    expect(sledsOf(haul)[0].crates).toBe(0);
    const home = run(haul, legTime + 0.2);
    expect(home.map((e) => e.type)).toEqual(['done']);
  });
});

describe('the doors and the queue', () => {
  it('waits at a shut door till it opens, and goes on through it', () => {
    const haul = createHaul();
    haulTrade(haul, { good: 'iron', n: 1, way: 'load', colour: '#a0705a', path: PATH });
    let open = false;
    run(haul, legTime, 0.1, { open: () => open });
    const [held] = sledsOf(haul);
    // (stopped short of the doorway, not in it)
    expect(held.z).toBeGreaterThan(-10 + 0.5);
    expect(held.z).toBeLessThan(-10 + HAUL.wait + 0.2);
    open = true;
    run(haul, legTime, 0.1, { open: () => open });
    expect(sledsOf(haul)[0].z).toBeLessThan(-15);
  });

  it('runs no more than a few sleds at once, each a moment after the last, and the rest wait their turn', () => {
    const haul = createHaul();
    for (let i = 0; i < HAUL.most + 2; i++) haulTrade(haul, { good: `g${i}`, n: 1, way: 'load', colour: '#ffffff', path: PATH });
    expect(sledsOf(haul)).toHaveLength(1);
    run(haul, HAUL.gap * (HAUL.most + 2));
    expect(sledsOf(haul)).toHaveLength(HAUL.most);
    // (the first done, the next out)
    run(haul, 2 * legTime + 2 * HAUL.dwell);
    expect(sledsOf(haul).length).toBeGreaterThan(0);
    expect(sledsOf(haul).every((s) => s.good !== 'g0')).toBe(true);
  });

  it('puts a second sale of the same good to the same stall on a waiting sled, not a sled of its own', () => {
    const haul = createHaul();
    for (let i = 0; i < HAUL.most; i++) haulTrade(haul, { good: `g${i}`, n: 1, way: 'load', colour: '#ffffff', path: PATH });
    run(haul, HAUL.gap * HAUL.most);
    expect(sledsOf(haul)).toHaveLength(HAUL.most);
    haulTrade(haul, { good: 'ice', n: 1, way: 'load', colour: '#9fe0ff', path: PATH });
    haulTrade(haul, { good: 'ice', n: 2, way: 'load', colour: '#9fe0ff', path: PATH });
    expect(haul.wait).toHaveLength(1);
    expect(haul.wait[0].crates).toBe(3);
  });

  it('takes no trip it has no way for, nor one of nothing', () => {
    const haul = createHaul();
    expect(haulTrade(haul, { good: 'ice', n: 1, way: 'load', colour: '#9fe0ff', path: null })).toBe(false);
    expect(haulTrade(haul, { good: 'ice', n: 1, way: 'load', colour: '#9fe0ff', path: [PATH[0]] })).toBe(false);
    expect(haulTrade(haul, { good: 'ice', n: 0, way: 'load', colour: '#9fe0ff', path: PATH })).toBe(false);
    expect(haulTrade(haul, { good: 'ice', n: 1, way: 'sideways', colour: '#9fe0ff', path: PATH })).toBe(false);
    expect(sledsOf(haul)).toEqual([]);
  });

  it('turns a corner gradually, not all at once', () => {
    const corner = [
      { x: 0, z: 0, room: 'bay' },
      { x: 0, z: -10, room: 'bay' },
      { x: 10, z: -10, room: 'bay' },
    ];
    const haul = createHaul();
    haulTrade(haul, { good: 'ice', n: 1, way: 'load', colour: '#9fe0ff', path: corner });
    run(haul, 10 / HAUL.speed);
    const [sled] = sledsOf(haul);
    // (at the corner itself, half way round: facing between north and east)
    const fx = -Math.sin(sled.yaw);
    const fz = -Math.cos(sled.yaw);
    expect(fx).toBeGreaterThan(0.3);
    expect(fz).toBeLessThan(-0.3);
  });
});
