import { describe, expect, it } from 'vitest';
import { HULLS } from '../../src/data/hulls.js';
import { destroyerBatteries } from '../../src/runtime/imperial/capital/destroyerGuns.js';
import { armament, gapsOf, KIT_KIND, SHIPS, UNDRAWN_ALLOWED } from './armament.mjs';
import { SOURCES } from './sources.mjs';

const rows = armament(SOURCES);
const find = (fight, ship, battery) => rows.find((r) => r.fight === fight && r.ship === ship && r.battery === battery);

describe('the capital ships’ guns, counted', () => {
  it('reads the Destroyer’s batteries as her fight does', () => {
    const own = destroyerBatteries(1600).map((b) => [b.id, b.kind, b.at]);
    expect(SOURCES.destroyerBatteries(1600).map((b) => [b.id, b.kind, b.at])).toEqual(own);
  });

  it('counts every capital and frigate row of the hull table, and only those', () => {
    for (const kind of SHIPS) expect(HULLS[kind], kind).toBeTruthy();
    expect(SHIPS).toHaveLength(20);
    expect(new Set(rows.map((r) => r.ship))).toEqual(new Set([...SHIPS, 'executor']));
  });

  it('gives the Destroyer eight drawn heavy guns at 26 m that turn, lift, fire from their mouths and go dark when out across tour, foe and map fights', () => {
    for (const [fight, battery] of [['tour', 'heavy'], ['foe', 'heavy'], ['map', 'turret']]) {
      expect(find(fight, 'destroyer', battery), `${fight}:${battery}`).toMatchObject({ rules: 8, drawn: 8, metres: 26, turns: true, lifts: true, muzzle: true, dark: true });
    }
    expect(find('tour', 'destroyer', 'ion')).toMatchObject({ rules: 2, drawn: 0 });
    expect(find('tour', 'destroyer', 'defence')).toMatchObject({ rules: 4, drawn: 0 });
  });

  it('stands a drawn gun at every place a foe fires from, where it has a model', () => {
    for (const r of rows.filter((x) => x.fight === 'foe' && x.battery === 'heavy' && !x.fromMiddle)) expect(r.drawnAny ?? r.drawn, r.ship).toBe(r.rules);
  });

  it('sizes each kit gun on the ruler as its share of the ship’s length', () => {
    expect(find('foe', 'moncal', 'kit:heavy-twin').metres).toBe(20);
    expect(find('foe', 'corvette', 'kit:point-defence').metres).toBe(2.5);
    for (const r of rows.filter((x) => x.battery.startsWith('kit:'))) expect(Object.keys(KIT_KIND)).toContain(r.battery.slice(4));
  });

  it('ranks a gun that fires from nothing drawn above any other gap', () => {
    const gaps = gapsOf(rows);
    const firstOther = gaps.findIndex((g) => g.what !== 'undrawn');
    expect(gaps.slice(firstOther).some((g) => g.what === 'undrawn')).toBe(false);
    expect(gaps.some((g) => g.what === 'kind' && g.key === 'foe:moncal:kit:point-defence')).toBe(true);
  });

  // The allowance only shrinks: a ship whose rules fire a battery from no drawn gun fails here unless it is
  // listed, and a listed one that has since been drawn fails until it is taken off.
  it('fails a ship that fires a battery from no drawn gun, beyond today’s list', () => {
    const undrawn = gapsOf(rows).filter((g) => g.what === 'undrawn').map((g) => g.key).sort();
    expect(undrawn).toEqual([...UNDRAWN_ALLOWED].sort());
  });
});
