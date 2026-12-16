import { describe, expect, it } from 'vitest';
import { Group } from 'three';
import { KIT_MOUNTS } from './capitalKitMounts';
import { gunsOf, HARDPOINTS } from './capitalHardpoints';
import { kitTurrets } from './capitalFoes';

// the gun brief's counts: heavy, point defence, ion (issue #2900)
const PLAN = { moncal: [6, 8, 2], providence: [6, 8, 2], munificent: [4, 6, 2], acclamator: [4, 6, 0], interdictor: [4, 6, 0], lightcruiser: [2, 4, 0], hammerhead: [2, 4, 0], nebulon: [2, 4, 0], corvette: [1, 2, 0], gozanti: [0, 2, 0] };

describe('the site’s gun kit on the capital ships whose models name no gun', () => {
  for (const [kind, [heavy, pd, ion]] of Object.entries(PLAN)) {
    it(`${kind} has its guns at its hardpoints, on its own hull`, () => {
      const m = KIT_MOUNTS[kind];
      expect(m.filter((g) => g.gun.startsWith('heavy'))).toHaveLength(heavy);
      expect(m.filter((g) => g.gun === 'point-defence')).toHaveLength(pd);
      expect(m.filter((g) => g.gun === 'ion-cannon')).toHaveLength(ion);
      // the fight fires from them
      expect(gunsOf(kind)).toEqual(m.map((g) => g.at));
      // every one inside the ship's own box (one long, its middle at the origin) and a sensible size
      for (const g of m) {
        expect(Math.abs(g.at[2])).toBeLessThanOrEqual(0.5);
        expect(Math.abs(g.at[0])).toBeLessThan(0.5);
        expect(Math.abs(g.at[1])).toBeLessThan(0.5);
        expect(g.size).toBeGreaterThan(0);
        expect(g.size).toBeLessThan(0.05);
      }
    });
  }

  it('leaves the ships with their own guns on their own', () => {
    for (const kind of Object.keys(HARDPOINTS)) expect(KIT_MOUNTS[kind]).toBeUndefined();
  });

  it('stands a gun on each mount, its turret the part that turns, its barrels the way it rests', async () => {
    const file = () => {
      const g = new Group();
      const t = new Group();
      t.name = 'Turret';
      const b = new Group();
      b.name = 'Barrels';
      t.add(b);
      g.add(t);
      return { scene: g };
    };
    const fitted = new Group();
    const turrets = await kitTurrets(fitted, 'nebulon', async () => file());
    expect(turrets).toHaveLength(KIT_MOUNTS.nebulon.length);
    turrets.forEach((t, i) => {
      expect(t.gun).toBe(i);
      expect(t.pivot.name).toBe('Turret');
      expect(t.rest).toEqual([0, 0, 1]);
      expect(t.barrels.name).toBe('Barrels');
      expect(t.pitch[1]).toBeGreaterThan(t.pitch[0]);
      expect(t.mount.position.toArray()).toEqual(KIT_MOUNTS.nebulon[i].at);
      expect(t.mount.parent).toBe(fitted);
    });
  });
});
