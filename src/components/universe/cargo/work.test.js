import { describe, expect, it } from 'vitest';
import { EMPTY_FOR, createMarket } from '../market/store';
import { MINED_OUT, yieldOf } from '../market/yields';
import { CARGO, HOLD } from '../words';
import { LONE_CAP } from '../things/rules';
import { createWork, mkOf } from './work';

const AREA = { id: 'core', kind: 'region', danger: 0, richness: 0, d: 0 };
// (a Mk III ship unless said: there a press always breaks off a unit or more, market/yields.js's yieldTier)
const setup = (room = 12, mk = 3) => {
  let t = 1000;
  const market = createMarket({ now: () => t });
  const spilled = [];
  const puffs = [];
  const work = createWork({ market: () => market, crew: () => 'rv', room: () => room, areaOf: () => AREA, mk: () => mk, spill: (s) => spilled.push(s), puff: (...p) => puffs.push(p) });
  return { market, work, spilled, puffs, later: (ms) => (t += ms) };
};
const at = [10, 0, 0];

describe('mining and salvage, worked loose', () => {
  it('spills a press’s yield where it broke, and puts nothing in the hold itself', () => {
    const { market, work, spilled } = setup();
    const said = work.stow({ kind: 'field', id: 'f1', sector: null, worked: true, at, toward: [1, 0, 0] });
    expect(said).toMatch(/breaking loose/);
    expect(spilled).toHaveLength(1);
    expect(spilled[0]).toMatchObject({ at, toward: [1, 0, 0], id: 'f1', rocky: true, goods: yieldOf({ kind: 'field', id: 'f1', press: 0, area: AREA, d: 0, tier: 3 }) });
    expect(market.hold('rv', 12).used).toBe(0);
    // (the next press says only what broke loose)
    expect(work.stow({ kind: 'field', id: 'f1', sector: null, worked: true, at })).toMatch(/^Ore: /);
  });

  it('gives a rock its full presses again once its rest has ended, and none while it rests', () => {
    for (const [kind, id, cap] of [['rock', 'E:1,0:w70', LONE_CAP], ['field', 'f9', MINED_OUT]]) {
      const { market, work, spilled, later } = setup();
      for (let i = 0; i < cap; i++) work.stow({ kind, id, worked: true, at });
      expect(market.isEmpty(id)).toBe(true);
      expect(work.stow({ kind, id, worked: true, at })).toBe(HOLD.minedOut);
      expect(spilled).toHaveLength(cap);
      later(EMPTY_FOR + 1000);
      expect(market.isEmpty(id)).toBe(false);
      for (let i = 0; i < cap - 1; i++) {
        work.stow({ kind, id, worked: true, at });
        expect(market.isEmpty(id)).toBe(false);
      }
      work.stow({ kind, id, worked: true, at });
      expect(market.isEmpty(id)).toBe(true);
      expect(spilled).toHaveLength(2 * cap);
    }
  });

  it('gives a field MINED_OUT presses, then rests it', () => {
    const { market, work, spilled } = setup();
    for (let i = 0; i < MINED_OUT; i++) work.stow({ kind: 'field', id: 'f2', worked: true, at });
    expect(spilled).toHaveLength(MINED_OUT);
    expect(market.isEmpty('f2')).toBe(true);
    expect(work.stow({ kind: 'field', id: 'f2', worked: true, at })).toBe(HOLD.minedOut);
    expect(spilled).toHaveLength(MINED_OUT);
  });

  it('works a lone rock as a field and a lone ice shard as an ice field', () => {
    const { work, spilled } = setup();
    work.stow({ kind: 'rock', id: 'r1', worked: true, at });
    work.stow({ kind: 'ice', id: 'i1', worked: true, at });
    expect(spilled[0].goods).toEqual(yieldOf({ kind: 'field', id: 'r1', press: 0, area: AREA, d: 0, tier: 3 }));
    expect(spilled[1].goods).toEqual(yieldOf({ kind: 'icefield', id: 'i1', press: 0, area: AREA, d: 0, tier: 3 }));
  });

  it('rests a lone rock or ice shard after LONE_CAP presses, where a field takes MINED_OUT', () => {
    const { market, work, spilled } = setup();
    for (const kind of ['rock', 'ice']) {
      const id = `${kind}-lone`;
      for (let i = 0; i < LONE_CAP - 1; i++) work.stow({ kind, id, worked: true, at });
      expect(market.isEmpty(id), kind).toBe(false);
      work.stow({ kind, id, worked: true, at });
      expect(market.isEmpty(id), kind).toBe(true);
      expect(work.stow({ kind, id, worked: true, at })).toBe(HOLD.minedOut);
    }
    expect(spilled).toHaveLength(2 * LONE_CAP);
    expect(LONE_CAP).toBeLessThan(MINED_OUT);
  });

  it('strips a wreck once, for good', () => {
    const { market, work, spilled } = setup();
    expect(work.stow({ kind: 'derelict', id: 'd1', worked: true, name: 'The Hulk', at })).toMatch(/Salvage/);
    expect(market.salvaged('d1')).toBe(true);
    expect(work.stow({ kind: 'derelict', id: 'd1', worked: true, name: 'The Hulk', at })).toBe(HOLD.stripped('The Hulk'));
    expect(spilled).toHaveLength(1);
  });

  it('works a mined-out moon’s workings once, as a derelict', () => {
    const { market, work, spilled } = setup();
    work.stow({ kind: 'workings', id: 'm1:workings', worked: true, at });
    expect(spilled[0].goods).toEqual(yieldOf({ kind: 'derelict', id: 'm1:workings', press: 0, area: AREA, d: 0 }));
    expect(market.salvaged('m1:workings')).toBe(true);
  });

  it('hands the spill the speed of the rig it broke off', () => {
    const { work, spilled } = setup();
    work.stow({ kind: 'workings', id: 'm2:workings', worked: true, at, toward: [0, 1, 0], carry: [0.3, 0, -0.1] });
    expect(spilled[0]).toMatchObject({ at, toward: [0, 1, 0], carry: [0.3, 0, -0.1] });
  });

  it('works nothing into a full hold', () => {
    const { market, work, spilled } = setup(2);
    market.hold('rv', 2).add('iron', 2);
    expect(work.stow({ kind: 'field', id: 'f3', worked: true, at })).toBe(HOLD.full);
    expect(spilled).toHaveLength(0);
    expect(work.presses('f3')).toBe(0);
  });

  it('gives nothing for a kind with no goods, or a press the ledger didn’t pay', () => {
    const { market, work } = setup();
    expect(work.stow({ kind: 'relay', id: 'x', worked: true, at })).toBeNull();
    expect(work.stow({ kind: 'field', id: 'f4', worked: false, at })).toBe(HOLD.minedOut);
    expect(market.isEmpty('f4')).toBe(true);
  });
});

describe('what a ship shot down sheds', () => {
  it('sheds now and then, the same for the same kill, at about DROP’s rates', async () => {
    const { DROP, DROP_WORTH, dropOf } = await import('./work');
    expect(dropOf('k1')).toEqual(dropOf('k1'));
    const N = 4000;
    const all = Array.from({ length: N }, (_, i) => dropOf(`kill:${i}`)).flat();
    for (const [good, k] of Object.entries(DROP)) expect(all.filter((g) => g.good === good).length / N).toBeCloseTo(k, 1);
    expect(DROP_WORTH).toBeLessThan(10);
  });
});

describe('what broke loose, said', () => {
  it('names each good for its count: one component, not one components', async () => {
    const { goodName } = await import('../market/goods');
    const { work } = setup(40);
    // (a wreck that gives one component: found by its id)
    let said = null;
    for (let i = 0; i < 200 && !said; i++) {
      const id = `w${i}`;
      const got = yieldOf({ kind: 'derelict', id, press: 0, area: AREA, d: 0 });
      if (got.some((g) => g.good === 'components' && g.n === 1)) said = work.stow({ kind: 'derelict', id, worked: true, at });
    }
    expect(said).toContain(`1 ${goodName('components', 1).toLowerCase()}`);
    expect(said).not.toMatch(/\b1 components\b/);
  });

  it('at Mk I, a press that breaks off nothing says so, spills nothing, and still counts toward the field’s rest', () => {
    // (a field whose first press at Mk I breaks off nothing, found by its own rolls)
    const id = Array.from({ length: 500 }, (_, i) => `dust${i}`).find((f) => yieldOf({ kind: 'field', id: f, press: 0, area: AREA, d: 0, tier: 1 }).every((g) => g.n === 0));
    expect(id).toBeTruthy();
    const { market, work, spilled, puffs } = setup(12, 1);
    expect(work.stow({ kind: 'field', id, worked: true, at, toward: [0, 0, 1] })).toBe(CARGO.dust);
    expect(spilled).toHaveLength(0);
    expect(puffs).toEqual([[at, [0, 0, 1]]]); // (the press seen: a puff at the face, nothing spilt)
    for (let i = 1; i < MINED_OUT; i++) work.stow({ kind: 'field', id, worked: true, at });
    expect(market.isEmpty(id)).toBe(true);
    expect(work.stow({ kind: 'field', id, worked: true, at })).toBe(HOLD.minedOut);
  });

  it('reads the ship’s tier as the mean of its systems’ tiers', () => {
    expect(mkOf({ engines: 3, pulse: 3, hyperdrive: 3, shields: 3, scanner: 3, hold: 3, reactor: 3 })).toBe(3);
    expect(mkOf({ engines: 2, hold: 1 })).toBe(1.5);
    expect(mkOf({})).toBe(1);
    expect(mkOf(null)).toBe(1);
  });
});
