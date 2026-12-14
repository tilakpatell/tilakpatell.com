import { describe, expect, it } from 'vitest';
import { WEAPONS } from '../../lib/arms/ship';
import { PARTS, PARTS_SLOTS, PLANT, STOCK_LOADOUT, capacityOf, equip, fits, liveFx, powerOf, statsOf, uniquesOf } from './outfit';
import { createArmory } from './weapons';

// A unique weapon's part after a skill reset (lane 2, slice 8): fitted, dormant, drawing no power; live only with
// its skill and the reactor's room for it
const UNIQUES = PARTS.filter((p) => WEAPONS[p.weapon]?.unique);
const skill = (...arms) => ({ arms });
const SHIPS = Object.keys(PLANT);

describe('a unique part, dormant', () => {
  const crystal = { ...STOCK_LOADOUT, ordnance: 'crystal' };
  const part = PARTS.find((p) => p.id === 'crystal');

  it('draws nothing without its skill: in the readout’s power, in fits and in the hangar’s check', () => {
    expect(part.power).toBeGreaterThan(0);
    expect(uniquesOf('xwing', crystal)).toEqual([{ slot: 'ordnance', weapon: 'crystal', live: false, why: 'skill' }]);
    expect(powerOf(crystal, 'xwing')).toBe(powerOf(STOCK_LOADOUT, 'xwing') - PARTS.find((p) => p.slot === 'ordnance' && p.id === STOCK_LOADOUT.ordnance).power);
    expect(statsOf('xwing', crystal).power).toBe(powerOf(crystal, 'xwing'));
    expect(statsOf('xwing', crystal, null, null, skill('crystal')).power).toBe(powerOf(crystal, 'xwing') + part.power);
    expect(fits('xwing', crystal)).toBe(true);
  });

  it('is worth the stock rack while dormant, its own once live', () => {
    expect(statsOf('xwing', crystal).ordnance).toBe(1);
    expect(statsOf('xwing', crystal, null, null, skill('crystal')).ordnance).not.toBe(1);
  });

  it('comes live with its skill retaken and the room for it; without the room, stays dormant, “needs power”', () => {
    expect(uniquesOf('xwing', crystal, skill('crystal'))[0]).toMatchObject({ live: true, why: null });
    // (a loadout whose other parts fill the reactor to within less than the cluster's draw: searched, every ship,
    // every mix of the other slots' parts)
    const others = PARTS_SLOTS.filter((slot) => slot !== 'ordnance');
    let ship = null;
    let tight = null;
    const mix = (i, l) => {
      if (tight) return;
      if (i === others.length) {
        for (const k of SHIPS) {
          const rest = powerOf({ ...l, ordnance: 'crystal' }, k); // (the cluster dormant: the rest's draw)
          if (rest <= capacityOf(k) && rest + part.power > capacityOf(k)) {
            ship = k;
            tight = { ...l, ordnance: 'crystal' };
            return;
          }
        }
        return;
      }
      for (const p of PARTS.filter((x) => x.slot === others[i] && !WEAPONS[x.weapon]?.unique)) mix(i + 1, { ...l, [others[i]]: p.id });
    };
    mix(0, { ...STOCK_LOADOUT });
    expect(ship, 'a ship whose reactor fits the rest but not the cluster too').toBeTruthy();
    {
      expect(uniquesOf(ship, tight, skill('crystal'))[0]).toMatchObject({ live: false, why: 'power' });
      expect(fits(ship, tight, null, null, null, skill('crystal'))).toBe(true); // (it draws nothing, dormant)
      expect(liveFx(ship, tight, skill('crystal')).arms).toEqual([]);
      // (in flight: the armoury, handed the live skills, fires stock on the line, the skill retaken or not)
      const arms = createArmory(ship, tight, liveFx(ship, tight, skill('crystal')));
      arms.select(2);
      expect(arms.weapon).toBe(WEAPONS.heavy);
      // (and the hangar won't put it on to sit dormant when you have the skill and not the room)
      const before = { ...tight, ordnance: STOCK_LOADOUT.ordnance };
      expect(equip(ship, before, 'ordnance', 'crystal', PARTS.map((p) => p.achievement).filter(Boolean), null, null, null, null, skill('crystal'))).toMatchObject({ ok: false, reason: 'power' });
    }
  });

  it('never lets a loadout that fits draw past its reactor with a unique live: every ship, every unique, every other part', () => {
    for (const kind of SHIPS) {
      for (const u of UNIQUES) {
        for (const slot of PARTS_SLOTS) {
          for (const other of PARTS.filter((p) => p.slot === slot)) {
            const loadout = { ...STOCK_LOADOUT, [slot]: other.id, [u.slot]: u.id };
            const fx = skill(...UNIQUES.map((x) => x.weapon));
            if (!fits(kind, loadout, null, null, null, fx)) continue;
            const live = uniquesOf(kind, loadout, fx).filter((x) => x.live);
            const draw = PARTS_SLOTS.reduce((n, s) => n + (WEAPONS[PARTS.find((p) => p.slot === s && p.id === loadout[s]).weapon]?.unique && !live.some((x) => x.slot === s) ? 0 : PARTS.find((p) => p.slot === s && p.id === loadout[s]).power), 0);
            expect(draw, `${kind}, ${u.id} with ${other.id}`).toBeLessThanOrEqual(capacityOf(kind));
            // (and what fires is what's live: a dormant one's line is stock's)
            const arms = createArmory(kind, loadout, liveFx(kind, loadout, fx));
            for (const x of uniquesOf(kind, loadout, fx)) {
              const line = WEAPONS[x.weapon].line;
              const i = ['primary', 'secondary', 'ordnance'].indexOf(line);
              arms.select(i);
              expect(arms.id === x.weapon, `${kind}, ${x.weapon}: fires ${arms.id}`).toBe(x.live);
            }
          }
        }
      }
    }
  });
});
