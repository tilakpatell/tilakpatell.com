import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createPeople } from './people';
import { BODY_OF, facing, stoodAt } from './deckPerson';

describe('the one of the two who is not walked', () => {
  it('stands where he was left, in that room alone', () => {
    const people = createPeople();
    // Vader is walked: Piett has no figure yet, so no one stands to be met
    expect(stoodAt(people, 'bridge')).toBe(null);
    people.swap({ room: 'corridor', x: 0.4, z: 12, yaw: 1.2, pitch: -0.3 });
    expect(stoodAt(people, 'corridor')).toEqual({ who: 'vader', x: 0.4, z: 12, yaw: 1.2 });
    expect(stoodAt(people, 'bridge')).toBe(null);
    people.swap({ room: 'bridge', x: 0, z: 0, yaw: 0 });
    expect(stoodAt(people, 'corridor')).toBe(null);
  });

  it('faces the way he looked when he was left', () => {
    // (a camera at yaw 0 looks to the bow, −z; a figure faces +z)
    expect(Math.cos(facing(0))).toBeCloseTo(-1);
    expect(Math.sin(facing(Math.PI / 2))).toBeCloseTo(-1);
  });

  it('is a figure whose files are in the site and in the tour’s pack', () => {
    // (read as text: the pack is the page's, and this folder imports nothing of a page's)
    const pack = readFileSync('src/components/deathstar/inside/pack.js', 'utf8');
    for (const body of Object.values(BODY_OF)) {
      for (const file of [body.model, body.clips]) {
        expect(existsSync('public/' + file), file).toBe(true);
        expect(pack, file).toContain(`'/${file}'`);
      }
    }
  });
});
