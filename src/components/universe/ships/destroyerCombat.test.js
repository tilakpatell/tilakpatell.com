import { describe, expect, it } from 'vitest';
import {
  CAPITAL_AIM,
  DESTROYER_MAP_BATTERIES,
  TIE_LAUNCH_CRAFT,
  capitalShotSpec,
  isTieLaunchCraft,
  selectDestroyerMuzzles,
  tieCraftOf,
} from './destroyerCombat';

describe('destroyerCombat rules', () => {
  it('maps eight heavy turbolasers and two ion cannons onto the Star Destroyer hull frame', () => {
    const heavy = DESTROYER_MAP_BATTERIES.filter((b) => b.kind === 'heavy');
    const ion = DESTROYER_MAP_BATTERIES.filter((b) => b.kind === 'ion');
    expect(heavy).toHaveLength(8);
    expect(ion).toHaveLength(2);
    expect(heavy.filter((b) => b.side === 'port')).toHaveLength(4);
    expect(heavy.filter((b) => b.side === 'starboard')).toHaveLength(4);
  });

  it('selects starboard batteries for a starboard target and paired forward flanks ahead', () => {
    const ship = { x: 100, y: 0, z: 0, heading: 0, pitch: 0, bank: 0 };
    const stbd = selectDestroyerMuzzles(ship, { x: 200, y: 0, z: -20 }, 'primary', 0);
    expect(stbd).toHaveLength(2);
    expect(stbd.every((m) => m.side === 'starboard')).toBe(true);
    expect(stbd.every((m) => m.at.x > ship.x)).toBe(true);

    const port = selectDestroyerMuzzles(ship, { x: 0, y: 0, z: -20 }, 'primary', 0);
    expect(port).toHaveLength(2);
    expect(port.every((m) => m.side === 'port')).toBe(true);
    expect(port.every((m) => m.at.x < ship.x)).toBe(true);

    const ahead = selectDestroyerMuzzles(ship, { x: 100, y: 0, z: -120 }, 'primary', 1);
    expect(ahead.map((m) => m.side).sort()).toEqual(['port', 'starboard']);

    const ion = selectDestroyerMuzzles(ship, { x: 100, y: 0, z: -120 }, 'secondary', 0);
    expect(ion.every((m) => m.kind === 'ion')).toBe(true);
  });

  it('scales capital targeting range and shot reach well past the 43-unit hull', () => {
    expect(CAPITAL_AIM.range).toBeGreaterThan(180);
    expect(CAPITAL_AIM.converge).toBeGreaterThan(80);
    const primary = capitalShotSpec({ line: 'primary', punch: 3 });
    expect(primary.speed * primary.life).toBeGreaterThan(CAPITAL_AIM.range);
  });

  it('defines three launchable Imperial TIE craft with green lasers', () => {
    expect(TIE_LAUNCH_CRAFT.map((c) => c.id)).toEqual(['tieadvanced', 'tie', 'interceptor']);
    expect(isTieLaunchCraft('tieadvanced')).toBe(true);
    expect(isTieLaunchCraft('tie')).toBe(true);
    expect(isTieLaunchCraft('interceptor')).toBe(true);
    expect(isTieLaunchCraft('destroyer')).toBe(false);
    expect(tieCraftOf('tieadvanced').boltColour).toBe('#3dff5a');
  });
});
