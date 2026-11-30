import { afterEach, describe, expect, it, vi } from 'vitest';
import { actStep, kindsStep } from './endless-things.mjs';

// A page as the things' steps see one: lane 2's sectors round the ship (their
// lattice things and their extras, by kind), the teleport and the shields,
// run in Node.
function fakePage({ extras = {} } = {}) {
  const world = { teleports: [], keys: [] };
  const empty = { count: 0, kind: [], at: [], size: [] };
  const win = {
    __universeDebug: {
      state: { ship: { x: 0, y: 0, z: 0 }, shield: 100, note: null },
      expanse: { sectors: () => new Map([['E:1,0', { origin: [0, 0, 0], things: empty, extras }]]) },
      teleport: (...at) => world.teleports.push(at.slice(0, 3)),
    },
  };
  const page = {
    evaluate: async (fn, arg) => {
      vi.stubGlobal('window', win);
      const r = await fn(arg);
      return r === undefined ? undefined : JSON.parse(JSON.stringify(r));
    },
    keyboard: { press: async (k) => world.keys.push(k) },
  };
  return { page, world };
}

afterEach(() => vi.unstubAllGlobals());

describe('every kind of thing drawn near', () => {
  it('goes from inside the reach of the nearest of a kind, and fails one never drawn', async () => {
    const { page, world } = fakePage({ extras: { comet: [{ kind: 'comet', at: [100, 0, 0], size: 40 }] } });
    const fail = vi.fn();
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    await kindsStep({ page, until: async (fn, kind) => kind === 'comet', fail });
    expect(world.teleports).toEqual([[100, 0, 128]]); // (2.5 × its size past it, or 0.4 of its reach)
    expect(fail).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/^kind {6}comet {5}drawn$/));
    expect(log).toHaveBeenCalledWith('kind      wormhole: none in the 3 × 3 × 3');
    await kindsStep({ page, until: async () => false, fail });
    expect(fail).toHaveBeenCalledWith('kind: comet never drawn near');
    log.mockRestore();
  });
});

describe('what you can do', () => {
  it('does nothing where there’s no debris and no storm', async () => {
    const { page, world } = fakePage();
    const fail = vi.fn();
    const until = vi.fn();
    await actStep({ page, until, fail });
    expect(world.teleports).toEqual([]);
    expect(world.keys).toEqual([]);
    expect(until).not.toHaveBeenCalled();
    expect(fail).not.toHaveBeenCalled();
  });
  it('presses E at the debris, and fails when it never salvages', async () => {
    const { page, world } = fakePage({ extras: { debris: [{ at: [5, 6, 7], size: 30 }] } });
    const fail = vi.fn();
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    await actStep({ page, until: async () => false, fail });
    expect(world.teleports).toEqual([[5, 6, 7]]);
    expect(world.keys).toEqual(['e']);
    expect(fail).toHaveBeenCalledWith('act: E at debris never salvaged it');
    log.mockRestore();
  });
});
