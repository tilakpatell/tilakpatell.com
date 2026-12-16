import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createPeople, START } from './people';
import { BODY_OF, facing, stoodAt } from './deckPerson';
import { BODIES, bodyFile } from './deckCrew';

describe('the one of the two who is not walked', () => {
  it('stands where he was left, in that room alone', () => {
    const people = createPeople();
    // Vader is walked: Piett stands to be met where the decks open him, at the bridge's glass
    expect(stoodAt(people, 'bridge')).toEqual({ who: 'piett', x: START.piett.x, z: START.piett.z, yaw: START.piett.yaw });
    expect(stoodAt(people, 'corridor')).toBe(null);
    people.swap({ room: 'corridor', x: 0.4, z: 12, yaw: 1.2, pitch: -0.3 });
    expect(stoodAt(people, 'corridor')).toEqual({ who: 'vader', x: 0.4, z: 12, yaw: 1.2 });
    // (Piett is walked now: he is not drawn where the decks opened him, nor anywhere)
    expect(stoodAt(people, 'bridge')).toBe(null);
    people.swap({ room: 'bridge', x: 0, z: 0, yaw: 0 });
    expect(stoodAt(people, 'corridor')).toBe(null);
    expect(stoodAt(people, 'bridge')).toEqual({ who: 'piett', x: 0, z: 0, yaw: 0 });
  });

  it('is never the one walked', () => {
    const people = createPeople('piett');
    for (const room of ['bridge', 'corridor', 'hangar']) expect(stoodAt(people, room)?.who).not.toBe('piett');
    expect(stoodAt(people, 'bridge')).toEqual({ who: 'vader', x: START.vader.x, z: START.vader.z, yaw: START.vader.yaw });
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
      if (body.crew) continue;
      for (const file of [body.model, body.clips]) {
        expect(existsSync('public/' + file), file).toBe(true);
        expect(pack, file).toContain(`'/${file}'`);
      }
    }
  });

  it('stands Piett as the generated admiral, a body of the decks’ crew whose every cut is in the site and the pack', () => {
    expect(BODY_OF.piett).toEqual({ crew: 'admiral' });
    expect(BODIES.admiral).toMatch(/crew-admiral-piett\.glb$/);
    const pack = readFileSync('src/components/deathstar/inside/pack.js', 'utf8');
    expect(pack).toContain("'/models/gen3d/crew-admiral-piett*.glb'");
    for (const level of ['ultra', 'high', 'mid', 'low']) expect(existsSync('public' + bodyFile('admiral', level)), level).toBe(true);
  });
});
