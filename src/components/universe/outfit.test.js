import { describe, expect, it } from 'vitest';
import { CREWS } from './crews';
import { FASTEST, LINE_STOCK, LOADOUT_KEY, SLOTS, STOCK, STOCK_LOADOUT, isOpen, lineWeapon, loadoutOf, partById, partsFor, readLoadout, readLoadouts, readout, statsOf } from './outfit';
import { PAINTS } from './paint';
import { coreStats } from './ships/profiles';

const SHIPS = CREWS.map((c) => c.id);

describe('what a ship flies with', () => {
  it('is its paint alone, kept under the one key', () => {
    expect(SLOTS).toEqual(['paint']);
    expect(STOCK_LOADOUT).toEqual({ paint: STOCK });
    expect(LOADOUT_KEY).toBe('tp-universe-loadout');
    expect(partsFor('paint').map((p) => p.id)).toEqual(PAINTS.map((p) => p.id));
    expect(partsFor('booster')).toEqual([]);
    expect(partById('paint', 'nope').id).toBe(STOCK);
    expect(partById('guns', 'twin')).toBe(null);
  });

  it('reads back what was kept, for the ships there are, the paint alone', () => {
    expect(readLoadouts(null, SHIPS)).toEqual({});
    expect(readLoadouts([1], SHIPS)).toEqual({});
    expect(readLoadouts({ xwing: { paint: 'aws' }, tie: { paint: 'aws' }, rv: 'srb' }, SHIPS)).toEqual({ xwing: { paint: 'aws' } });
    expect(readLoadout(JSON.parse('{"__proto__": {"paint": "aws"}}'))).toEqual(STOCK_LOADOUT);
    expect(readLoadout({ paint: '#fff' })).toEqual(STOCK_LOADOUT);
  });

  it('loads a save from when the hangar had parts cleanly: the paint kept, the parts left behind', () => {
    const old = { xwing: { paint: 'aws', booster: 'srb', thrusters: 'rcs', guns: 'fusion', shields: 'vibranium', fins: 'fins', secondary: 'flak', ordnance: 'seismic' }, rv: { booster: 'portal' } };
    expect(readLoadouts(old, SHIPS)).toEqual({ xwing: { paint: 'aws' }, rv: { paint: STOCK } });
  });

  it('flies its paint while it’s open to the visitor, the factory’s otherwise', () => {
    const sith = PAINTS.find((p) => p.achievement);
    const kept = { xwing: { paint: sith.id } };
    expect(loadoutOf(kept, 'xwing', [sith.achievement])).toEqual({ paint: sith.id });
    expect(loadoutOf(kept, 'xwing', [])).toEqual(STOCK_LOADOUT);
    expect(loadoutOf(kept, 'falcon', [sith.achievement])).toEqual(STOCK_LOADOUT);
    expect(loadoutOf(kept, null, [])).toEqual(STOCK_LOADOUT);
    expect(isOpen(partById('paint', STOCK), [])).toBe(true);
  });
});

describe('what the ship does', () => {
  it('is the ship as it came, on every ship', () => {
    for (const kind of [...SHIPS, null]) {
      expect(statsOf(kind)).toEqual({ boost: 1, accel: 1, cruise: 1, agility: 1, level: 1, cadence: 1, punch: 1, bolt: 1, armor: 1, regen: 1, delay: 5, armorGame: 1, jump: 1, ordnance: 1 });
    }
  });

  it('keeps the quickest a gun may fire to what the wire lets in', () => {
    expect(FASTEST).toBe(0.12);
  });
});

describe('the skill tree on the ship (hangar/skills’ fx)', () => {
  const fx = { boost: 0.1, accel: 0.15, cruise: 0, agility: 0.08, level: 0, cadence: 0.92, regen: 1.25, armor: 0.9, jump: 0.75 };
  it('adds its shares and multiplies its rates on the ship as it came', () => {
    const plain = statsOf('xwing');
    const skilled = statsOf('xwing', fx);
    expect(skilled.boost).toBeCloseTo(plain.boost + 0.1);
    expect(skilled.accel).toBeCloseTo(plain.accel + 0.15);
    expect(skilled.cadence).toBeCloseTo(plain.cadence * 0.92);
    expect(skilled.regen).toBeCloseTo(plain.regen * 1.25);
    expect(skilled.agility).toBeGreaterThan(plain.agility);
  });
  it('softens only what the game’s ships hit you with', () => {
    const skilled = statsOf('xwing', fx);
    expect(skilled.armor).toBe(statsOf('xwing').armor);
    expect(skilled.armorGame).toBeCloseTo(0.9);
    expect(skilled.jump).toBeCloseTo(0.75);
  });
  it('is the ship as it was with no skills', () => {
    const plain = statsOf('xwing');
    expect(plain.armorGame).toBe(1);
    expect(plain.jump).toBe(1);
    expect(statsOf('xwing', null)).toEqual(plain);
  });
});

describe('the ship’s tiers on its stats', () => {
  it('is today’s ship with no core, to the last number', () => {
    const today = statsOf('falcon');
    expect(statsOf('falcon', {}, null)).toEqual(today);
    expect(today).not.toHaveProperty('core');
    expect(today).toMatchObject({ armor: 1, jump: 1, boost: 1, agility: 1 });
  });

  it('takes the shields and the recharge from the core', () => {
    const core = coreStats('falcon', { shields: 5, reactor: 5, hyperdrive: 5 });
    const s = statsOf('falcon', {}, core);
    expect(s.armor).toBeCloseTo(1 / (1.1 * 2), 9);
    expect(s.jump).toBeCloseTo(0.9 * 0.6, 9);
    expect(s.core).toEqual({ engines: core.engines, agility: core.agility });
  });

  it('reads the engines and the agility into the read-out', () => {
    const plain = Object.fromEntries(readout('xwing').map((r) => [r.id, r.value]));
    const fast = Object.fromEntries(readout('xwing', coreStats('xwing', { engines: 5 })).map((r) => [r.id, r.value]));
    expect(fast.speed).toBeCloseTo(plain.speed * 1.1 * 1.32, 9);
    expect(fast.agility).toBeCloseTo(plain.agility * 1.12, 9);
  });

  it('reads out against the ship as it came, each bar inside 0…1', () => {
    for (const kind of SHIPS) {
      const rows = readout(kind);
      expect(rows.map((r) => r.id)).toEqual(['speed', 'accel', 'agility', 'firepower', 'shields', 'recharge', 'ordnance']);
      for (const r of rows) {
        expect(r.bar).toBeGreaterThan(0);
        expect(r.bar).toBeLessThanOrEqual(1);
      }
    }
    expect(readout('falcon').find((r) => r.id === 'firepower').change).toBe(0);
  });
});

describe('the weapon lines', () => {
  it('are the ship’s own stock with no unique opened', () => {
    for (const line of ['primary', 'secondary', 'ordnance']) expect(lineWeapon(line)).toBe(LINE_STOCK[line]);
    expect(LINE_STOCK).toEqual({ primary: 'blaster', secondary: 'spread', ordnance: 'heavy' });
  });

  it('take the unique the skill tree opened, on its own line only', () => {
    expect(lineWeapon('ordnance', { arms: ['seismic'] })).toBe('seismic');
    expect(lineWeapon('secondary', { arms: ['seismic'] })).toBe('spread');
    expect(lineWeapon('secondary', { arms: ['darkmatter'] })).toBe('darkmatter');
    expect(lineWeapon('primary', { arms: ['energon', 'crystal'] })).toBe('blaster');
    // (a hand's unique, or junk, opens nothing on the ship)
    expect(lineWeapon('secondary', { arms: ['amban', 'nope'] })).toBe('spread');
  });

  it('reads the ordnance row with the unique rack the skill opened', () => {
    expect(statsOf('xwing').ordnance).toBe(1);
    expect(statsOf('xwing', { arms: ['seismic'] }).ordnance).not.toBe(1);
  });
});
