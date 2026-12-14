import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import PUBLISHED from '../../data/galaxyAssets.json';
import CREDITS from '../../data/modelCredits.json';
import { PAINTABLE } from './shipModelsCore';
import { SHIP_MODELS } from './shipModels';

const at = (path) => new URL(`../../../public${path}`, import.meta.url);
const onSite = (path) => existsSync(at(path)) || Boolean(PUBLISHED[path.slice(1)]);

describe('the ships you fly', () => {
  it('has the game’s X-wing, the fleet Falcon and Meshy’s RV, each in the site', () => {
    expect(SHIP_MODELS).toEqual({ xwing: '/models/galaxy/surface/xwing.glb', falcon: '/models/universe/arrivals/falcon-sm.glb', rv: '/models/universe/rv-wings.glb' });
    for (const [kind, url] of Object.entries(SHIP_MODELS)) expect(onSite(url), kind).toBe(true);
    expect(CREDITS['surface-xwing']?.author).toBe('EA DICE');
    expect(CREDITS['arrivals-falcon-sm']).toMatchObject({ file: SHIP_MODELS.falcon, license: 'CC-BY-4.0' });
    // (the Sketchfab ones retired with their files)
    for (const name of ['xwing-hd', 'falcon-hd']) {
      expect(CREDITS[name], name).toBeUndefined();
      expect(existsSync(at(`/models/sketchfab/${name}.glb`)), name).toBe(false);
    }
  });

  it('paints the hull materials and leaves its windows as they come', () => {
    for (const name of ['Mat_XWing_Fuselage_LOD', 'Mat_XWing_Wings_LOD', 'Mat_XWing_LandingGear_LOD']) expect(PAINTABLE.xwing.test(name), name).toBe(true);
    for (const name of ['Windows', 'Mat_XWing_decal_ca']) expect(PAINTABLE.xwing.test(name), name).toBe(false);
    for (const name of ['Main_Shader1', 'Details_Shader1']) expect(PAINTABLE.falcon.test(name), name).toBe(true);
    expect(PAINTABLE.falcon.test('Windows_Shader1')).toBe(false);
  });
});
