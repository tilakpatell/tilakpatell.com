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

describe('the RV at each level', () => {
  it('takes the finest maps on ultra alone, the same model below', async () => {
    const { finest, heroFile } = await import('./heroFile');
    const file = '/models/universe/rv-wings.glb';
    expect(heroFile('rv', file, 'ultra')).toBe('/models/universe/rv-wings.hq.glb');
    for (const level of ['high', 'mid', 'low', undefined]) expect(heroFile('rv', file, level)).toBe(file);
    expect(finest('/models/cockpit/rv-wing.glb', 'ultra')).toBe('/models/cockpit/rv-wing.hq.glb');
    // (the X-wing's baked layers at 4,096: scripts/xwing-layers.mjs)
    expect(heroFile('xwing', '/models/galaxy/hero/xwing.glb', 'ultra')).toBe('/models/galaxy/hero/xwing.hq.glb');
    for (const level of ['high', 'mid', 'low', undefined]) expect(heroFile('xwing', '/models/galaxy/hero/xwing.glb', level)).toBe('/models/galaxy/hero/xwing.glb');
    expect(finest('/models/cockpit/rv-wing.glb', 'high')).toBe('/models/cockpit/rv-wing.glb');
    expect(heroFile('cruiser', '/x.glb', 'ultra')).toBe('/x.glb');
  });
});
