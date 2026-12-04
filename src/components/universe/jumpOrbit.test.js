import { describe, expect, it } from 'vitest';
import { jumpOrbit } from './jumpOrbit';
import { parkFor } from './nav';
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
  it('keeps the original approach for docks, gates and jumps to a pilot', () => {
    for (const id of ['projects', 'starwars', 'rmportal', 'maw', 'pilot:crew']) expect(jumpOrbit(id, {}, null, 0)).toBeNull();
  });
});
