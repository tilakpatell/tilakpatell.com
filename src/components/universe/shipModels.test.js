import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import PUBLISHED from '../../data/galaxyAssets.json';
import CREDITS from '../../data/modelCredits.json';
import { PAINTABLE } from './shipModelsCore';
import * as THREE from 'three';
import { BUILT, DESTROYER_ENGINES, DESTROYER_HULL, ENGINES, LENGTH, SHIP_MODELS, buildShip } from './shipModels';
import { HERO_ENGINES, MOUNTED_ENGINES } from './engines';
import { MOUNTS } from './moduleMounts';
import { sizeOf } from './scale';

const at = (path) => new URL(`../../../public${path}`, import.meta.url);
const onSite = (path) => existsSync(at(path)) || Boolean(PUBLISHED[path.slice(1)]);

describe('the ships you fly', () => {
  it('has the game’s X-wing, the fleet Falcon, Meshy’s RV and the game’s Star Destroyer, each in the site', () => {
    expect(SHIP_MODELS).toEqual({ xwing: '/models/galaxy/surface/xwing.glb', falcon: '/models/universe/arrivals/falcon-sm.glb', rv: '/models/universe/rv-wings.glb', destroyer: DESTROYER_HULL });
    // (the one constant for the Star Destroyer's hull: the galaxy's, the 2017 game's, credited as galaxy-destroyer)
    expect(DESTROYER_HULL).toBe('/models/galaxy/destroyer.glb');
    expect(CREDITS['galaxy-destroyer']).toMatchObject({ file: DESTROYER_HULL, author: 'EA DICE' });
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
    // (the Star Destroyer's hull and plating by the file's own names; its windows, bells and details left)
    for (const name of ['M_Hull_01_lods', 'M_Hull_lods', 'hull_lods', 'hull1_lods', 'M_PanelTile_lods', 'M_StarDestroyer_PanelTile_01_lods', 'M_TileParts_lods', 'M_Tiling_lods', 'Panel_lods']) expect(PAINTABLE.destroyer.test(name), name).toBe(true);
    for (const name of ['M_Windows', 'M_StarDestroyer_MainEngine_01_lods', 'M_Details_lods', 'Burning', 'M_StarDestroyer_DeflectorShield_01_RGBA_lods']) expect(PAINTABLE.destroyer.test(name), name).toBe(false);
  });

  it('fits every ship to one length times its size: a fighter one ship length, the Star Destroyer three and a half', () => {
    const d = buildShip('destroyer', {});
    expect(d.size).toBe(sizeOf('destroyer'));
    expect(d.pivot.scale.x).toBeCloseTo((LENGTH * 3.5) / BUILT, 12);
    // (its stand-in is built to the model's box: BUILT long, a little over half as broad, nose to −z)
    d.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(d.group);
    const dims = box.getSize(new THREE.Vector3());
    // (as long as its hull to the bells' station: the model's corners run a little further aft)
    expect(dims.z / (LENGTH * 3.5)).toBeGreaterThan(0.94);
    expect(dims.z / (LENGTH * 3.5)).toBeLessThanOrEqual(1);
    expect(dims.x / dims.z).toBeCloseTo(884 / 1571.43, 1);
    d.dispose();
    const rv = buildShip('rv', {});
    expect(rv.size).toBe(1);
    expect(rv.pivot.scale.x).toBeCloseTo(LENGTH / BUILT, 12);
    rv.dispose();
    // (a garage build is its own size, whoever flies it)
    expect(sizeOf(null)).toBe(1);
  });

  it('puts the Star Destroyer’s drives where its model’s bells are: three great ones in a row at the stern, four small between them, two above the hull’s plane and two below', () => {
    const { big, bigR, small, smallR } = DESTROYER_ENGINES;
    expect(big).toHaveLength(3);
    expect(small).toHaveLength(4);
    expect(bigR).toBeGreaterThan(2 * smallR);
    // in a row across the stern, the middle one on the keel, all at one height and one station
    expect(big.map((p) => p[0])).toEqual([-big[2][0], 0, big[2][0]]);
    for (const p of big) {
      expect(p[1]).toBe(big[0][1]);
      expect(p[2]).toBe(big[0][2]);
      expect(p[2]).toBeGreaterThan(BUILT * 0.44); // (at the stern: +z, within the hull's length)
      expect(p[2]).toBeLessThan(BUILT / 2);
    }
    // the small ones between the great ones, a pair either side, one over and one under their line
    for (const p of small) {
      expect(Math.abs(p[0])).toBeGreaterThan(0);
      expect(Math.abs(p[0])).toBeLessThan(big[2][0]);
      expect(Math.abs(p[1] - big[0][1])).toBeGreaterThan(smallR);
    }
    expect(small.filter((p) => p[1] > big[0][1])).toHaveLength(2);
    expect(small.filter((p) => p[0] > 0)).toHaveLength(2);
    // the exhaust leaves from all seven, the same on the stand-in and on the model, blue-white
    expect(ENGINES.destroyer).toEqual([...big, ...small]);
    expect(HERO_ENGINES.destroyer.map((e) => e.at)).toEqual([...big, ...small]);
    expect(MOUNTED_ENGINES.destroyer).toEqual(HERO_ENGINES.destroyer);
    expect(HERO_ENGINES.destroyer.map((e) => e.r)).toEqual([bigR, bigR, bigR, smallR, smallR, smallR, smallR]);
    for (const e of HERO_ENGINES.destroyer) expect(e.colour).toBe('#bfe4ff');
    // and the hangar's collars go round the three great ones
    expect(MOUNTS.destroyer.engines).toEqual(big);
    expect(MOUNTS.destroyer.ring).toBeGreaterThan(bigR); // (just clear of the mouth)
    expect(MOUNTS.destroyer.ring).toBeLessThan(bigR * 1.1);
  });
});
