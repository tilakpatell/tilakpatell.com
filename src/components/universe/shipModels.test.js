import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import PUBLISHED from '../../data/galaxyAssets.json';
import CREDITS from '../../data/modelCredits.json';
import { PAINTABLE } from './shipModelsCore';
import { SHIP_MODELS } from './shipModels';

const at = (path) => new URL(`../../../public${path}`, import.meta.url);
const onSite = (path) => existsSync(at(path)) || Boolean(PUBLISHED[path.slice(1)]);

describe('the ships you fly', () => {
  it('has charles.woods’s full-resolution X-wing, the fleet Falcon and Meshy’s RV, each in the site', () => {
    expect(SHIP_MODELS).toEqual({ xwing: '/models/galaxy/hero/xwing.glb', falcon: '/models/universe/arrivals/falcon-sm.glb', rv: '/models/universe/rv-wings.glb' });
    for (const [kind, url] of Object.entries(SHIP_MODELS)) expect(onSite(url), kind).toBe(true);
    expect(CREDITS['galaxy-xwinghd']).toMatchObject({ file: SHIP_MODELS.xwing, author: 'charles.woods', license: 'CC-BY-4.0' });
    expect(CREDITS['arrivals-falcon-sm']).toMatchObject({ file: SHIP_MODELS.falcon, license: 'CC-BY-4.0' });
    // (the Sketchfab ones retired with their files)
    for (const name of ['xwing-hd', 'falcon-hd']) {
      expect(CREDITS[name], name).toBeUndefined();
      expect(existsSync(at(`/models/sketchfab/${name}.glb`)), name).toBe(false);
    }
  });

  it('paints the hull materials and leaves its windows as they come', () => {
    // (the hero X-wing's names, scripts/hero-ships.mjs's XWING)
    for (const name of ['xwing_fuselage', 'xwing_wings', 'xwing_nose']) expect(PAINTABLE.xwing.test(name), name).toBe(true);
    for (const name of ['xwing_glass', 'xwing_canopy_frame', 'xwing_cockpit_seat', 'xwingEngineGlow']) expect(PAINTABLE.xwing.test(name), name).toBe(false);
    for (const name of ['Main_Shader1', 'Details_Shader1']) expect(PAINTABLE.falcon.test(name), name).toBe(true);
    expect(PAINTABLE.falcon.test('Windows_Shader1')).toBe(false);
  });
});
