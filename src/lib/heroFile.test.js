import { describe, expect, it } from 'vitest';
import { FAR_FALCON, FLEET_FALCON, FULL, SMALL, heroFile } from './heroFile';

describe('the file of the ship you fly', () => {
  it('shares the smaller ship with the fleet, with its own file far away', () => {
    expect(FLEET_FALCON).toBe(SMALL);
    expect(FAR_FALCON).toBe('/models/galaxy/lod/falcon.glb');
    expect(FULL).toBe('/models/universe/arrivals/falcon.glb');
    expect(SMALL).toBe('/models/universe/arrivals/falcon-sm.glb');
  });

  it.each([['low', SMALL], ['mid', SMALL], ['high', FULL], ['ultra', FULL]])('chooses the Falcon for %s', (level, file) => {
    expect(heroFile('falcon', FLEET_FALCON, level)).toBe(file);
    expect(heroFile('falcon', FULL, level)).toBe(file);
  });

  it('leaves other models and ships without a file alone', () => {
    expect(heroFile('xwing', '/xwing.glb', 'low')).toBe('/xwing.glb');
    expect(heroFile('cruiser', undefined, 'ultra')).toBeUndefined();
  });
});
