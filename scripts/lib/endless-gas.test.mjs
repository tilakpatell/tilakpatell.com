import { afterEach, describe, expect, it, vi } from 'vitest';
import { bodyFinder, gasStep } from './endless-gas.mjs';

// A page as the gas step and the way into a system see one: lane 2's sectors
// round the ship, the teleport, and the landing's find in each system, run in
// Node. `bodies` says what the landing finds in a system by its id.
function fakePage({ systems = [], bodies = {} } = {}) {
  const world = { ship: { x: 0, y: 0, z: 0 }, teleports: [], in: null };
  const win = {
    __universeDebug: {
      state: { ship: world.ship },
      expanse: { sectors: () => new Map([['E:1,0', { systems }]]) },
      teleport: (x, y, z) => {
        world.teleports.push([x, y, z]);
        world.in = systems.find((s) => Math.abs(s.at[0] - x) < 1)?.id ?? null;
      },
      landing: { nearest: () => bodies[world.in] ?? null },
    },
  };
  const page = {
    evaluate: async (fn, arg) => {
      vi.stubGlobal('window', win);
      const r = await fn(arg);
      return r === undefined ? undefined : JSON.parse(JSON.stringify(r));
    },
  };
  return { page, world };
}

const sys = (n, x) => ({ id: `E:1,0:${n}`, at: [x, 0, 0], reach: 1000 });

afterEach(() => vi.unstubAllGlobals());

describe('into a generated system for a body of a kind', () => {
  it('goes into the systems nearest first till one has a body of the kind', async () => {
    const { page, world } = fakePage({ systems: [sys(0, 9000), sys(1, 3000), sys(2, 6000)], bodies: { 'E:1,0:0': 'E:1,0:0:2' } });
    const until = vi.fn(async () => true);
    await expect(bodyFinder({ page, until }).findBody('gas')).resolves.toEqual({ found: 'E:1,0:0:2', tried: ['E:1,0:1', 'E:1,0:2', 'E:1,0:0'] });
    expect(world.teleports).toEqual([
      [3000, 300, 800],
      [6000, 300, 800],
      [9000, 300, 800],
    ]);
    expect(until).toHaveBeenCalledTimes(3);
  });
  it('tries five at most, and moves on from one never built', async () => {
    const systems = [1, 2, 3, 4, 5, 6].map((n) => sys(n, n * 1000));
    const { page } = fakePage({ systems, bodies: { 'E:1,0:6': 'E:1,0:6:0' } });
    await expect(bodyFinder({ page, until: async () => false }).findBody('rock')).resolves.toEqual({ found: null, tried: ['E:1,0:1', 'E:1,0:2', 'E:1,0:3', 'E:1,0:4', 'E:1,0:5'] });
  });
});

describe('the gas step', () => {
  it('does nothing away from the universe, and fails with no giant in the systems tried', async () => {
    const fail = vi.fn();
    const findBody = vi.fn(async () => ({ found: null, tried: ['E:1,0:1'] }));
    await gasStep({ page: {}, until: vi.fn(), fail, inSpace: async () => false, findBody });
    expect(findBody).not.toHaveBeenCalled();
    expect(fail).not.toHaveBeenCalled();
    await gasStep({ page: {}, until: vi.fn(), fail, inSpace: async () => true, findBody });
    expect(findBody).toHaveBeenCalledWith('gas');
    expect(fail).toHaveBeenCalledWith('gas: no giant in E:1,0:1');
  });
});
