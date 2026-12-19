import { describe, expect, it } from 'vitest';
import { jumpOrbit } from './jumpOrbit';
import { parkFor } from './nav';
import { resolvePlace } from './places/resolve';
import { SOLIDS, clearOf, goalAt } from './ship';
import { portalHit } from './portals';

describe('where a planetary jump comes out', () => {
  it('clears nearby bodies and sector gates for authored worlds, moons and deep-space planets', () => {
    for (const id of ['rickmorty', 'cronenberg', 'aurelia', 'glacia', 'wanderer', 'ember-1']) {
      const goal = goalAt(id);
      for (const aspect of [16 / 9, 0.46]) {
        const orbit = jumpOrbit(id, parkFor(id, [0, 0]), null, 0, aspect);
        expect(orbit.orbit, id).toBeGreaterThan(5 * goal.r);
        expect(portalHit(orbit, orbit), id).toBeNull();
        for (const solid of SOLIDS)
          expect(Math.hypot(orbit.x - solid.at[0], orbit.y - solid.at[1], orbit.z - solid.at[2]), solid.id).toBeGreaterThan(clearOf(solid.r));
      }
    }
  });
  it('stays clear of nearby solids with a wider reach (rings, hazards)', () => {
    const dest = resolvePlace('E:1,0:0:0', { t: 0 });
    const d = Math.max(5.5 * dest.r, 200);
    const park = { x: dest.at[0], y: dest.at[1], z: dest.at[2] + d };
    const hazard = {
      id: 'hazard',
      at: [dest.at[0], dest.at[1], dest.at[2] + d],
      r: 2,
      reach: d * 0.6,
    };
    const orbit = jumpOrbit(dest.id, park, { ...dest, solids: [...(dest.solids ?? []), hazard] }, 0, 16 / 9);
    expect(orbit).not.toBeNull();
    expect(Math.hypot(orbit.x - hazard.at[0], orbit.y - hazard.at[1], orbit.z - hazard.at[2])).toBeGreaterThanOrEqual(clearOf(hazard.reach));
  });
  it('keeps the original approach for docks, gates and jumps to a pilot', () => {
    for (const id of ['projects', 'starwars', 'rmportal', 'maw', 'pilot:crew']) expect(jumpOrbit(id, {}, null, 0)).toBeNull();
  });
});
