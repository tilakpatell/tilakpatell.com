import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import PUBLISHED from '../../data/galaxyAssets.json';
import CREDITS from '../../data/modelCredits.json';
import GAMES from '../../../public/games/credits.json';
import { imperialHull } from '../../lib/three/imperial';
import { dressShip } from '../../lib/three/shipLook';
import { PAINTABLE } from './shipModelsCore';
import * as THREE from 'three';
import { BUILT, DESTROYER_ENGINES, DESTROYER_HULL, ENGINES, LENGTH, SHIP_MODELS, buildShip } from './shipModels';
import { HERO_ENGINES, MOUNTED_ENGINES } from './engines';
import { sizeOf } from './scale';

const at = (path) => new URL(`../../../public${path}`, import.meta.url);
const onSite = (path) => existsSync(at(path)) || Boolean(PUBLISHED[path.slice(1)]);

describe('the ships you fly', () => {
  it('has charles.woods’s full-resolution X-wing, the fleet Falcon, Meshy’s RV and the site’s own Star Destroyer, each in the site', () => {
    expect(SHIP_MODELS).toEqual({ xwing: '/models/galaxy/hero/xwing.glb', falcon: '/models/universe/arrivals/falcon-sm.glb', rv: '/models/universe/rv-wings.glb', destroyer: DESTROYER_HULL });
    // (the one constant for the Star Destroyer's hull: the fleet's master, named by lib/three/imperial.js alone,
    // credited as the site's own in the games' credits; the 2017 game's hull went with its credit)
    expect(DESTROYER_HULL).toBe(imperialHull('destroyer', 'near', 'high').url);
    expect(DESTROYER_HULL).toMatch(/^\/models\/imperial\/[\w-]+\.glb$/);
    expect(GAMES['imperial/star-destroyer'].authors).toEqual(['Tilak Patel']);
    expect(CREDITS['galaxy-destroyer']).toBeUndefined();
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
    // (the Star Destroyer's painted plating by the file's own name; its galleries, drives, liners and lights left)
    expect(PAINTABLE.destroyer.test('Painted alloy')).toBe(true);
    for (const name of ['Service galleries', 'Drive casings', 'Engine liner', 'Engine core', 'Warm lights', 'Cool lights', 'Imperial alloy']) expect(PAINTABLE.destroyer.test(name), name).toBe(false);
  });

  it('keeps the destroyer’s plating, window lights and recessed machinery independent of the engines', () => {
    const ship = buildShip('destroyer', {});
    const root = new THREE.Group();
    root.name = 'Imperial_II';
    const part = (name, props) => {
      const m = new THREE.MeshStandardMaterial({ name, ...props });
      root.add(new THREE.Mesh(new THREE.BoxGeometry(), m));
      return m;
    };
    const metal = new THREE.Texture();
    const plates = part('Painted alloy', { map: new THREE.Texture(), roughnessMap: metal, metalnessMap: metal });
    const gallery = part('Service galleries', { map: new THREE.Texture(), roughness: 0.64, metalness: 0.31 });
    const lamp = part('Warm lights', { emissive: 0xffcc88, emissiveIntensity: 1.3, emissiveMap: new THREE.Texture() });
    const liner = part('Engine liner', { emissive: 0x88bbff, emissiveIntensity: 1.2, emissiveMap: new THREE.Texture() });
    const core = part('Engine core', { emissive: 0xeeffff, emissiveIntensity: 3.6, emissiveMap: new THREE.Texture() });
    ship.dress(dressShip(root));
    expect(ship.mount(root)).toBe(true);
    expect(plates.roughnessMap).toBe(metal);
    expect(plates.metalnessMap).toBe(metal);
    expect(gallery.roughness).toBe(0.64);
    expect(gallery.metalness).toBe(0.31);
    expect(liner.emissiveIntensity).toBeCloseTo(1.2);
    ship.setThrottle(1);
    ship.paint({ hull: '#bbbbbb', trim: '#eeccdd', glow: '#ff0000' });
    expect(core.emissiveIntensity).toBeGreaterThan(3.6);
    expect(core.emissiveIntensity / liner.emissiveIntensity).toBeCloseTo(3);
    expect(core.emissive.getHex()).toBe(0xff0000);
    // (the hull you fly carries no light of its own: lightImperial's fill is off, destroyerLook.test.js)
    expect(plates.emissive.getHex()).toBe(0);
    expect(gallery.emissive.getHex()).toBe(0);
    ship.park(true);
    expect(core.emissiveIntensity).toBe(0);
    expect(lamp.emissive.getHex()).toBe(0xffcc88);
    expect(lamp.emissiveIntensity).toBe(1.3);
    ship.paint(null);
    ship.setThrottle(0);
    ship.park(false);
    expect(core.emissiveIntensity).toBeCloseTo(3.6);
    expect(liner.emissive.getHex()).toBe(0x88bbff);
    ship.dispose();
  });

  // (its true length since 2026-12-15, src/data/hulls.js through SHIP_SIZE, measured as built: three and a half
  // ship lengths the Destroyer and one each fighter before, fitted by BUILT rather than measured)
  it('fits every ship to one length times its size, its true length, the Star Destroyer’s too', () => {
    const d = buildShip('destroyer', {});
    expect(d.size).toBe(sizeOf('destroyer'));
    // (its stand-in is built to the model's box: BUILT long, a little over half as broad, nose to −z)
    d.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(d.group);
    const dims = box.getSize(new THREE.Vector3());
    // (as long as its hull to the bells' station: the model's corners run a little further aft)
    expect(dims.z / (LENGTH * d.size)).toBeGreaterThan(0.94);
    expect(dims.z / (LENGTH * d.size)).toBeLessThan(1.000001); // (the middle bell's mouth is at the hull's very end)
    expect(dims.x / dims.z).toBeCloseTo(970.2 / 1600, 1);
    d.dispose();
    const rv = buildShip('rv', {});
    expect(rv.size).toBe(sizeOf('rv'));
    rv.group.updateMatrixWorld(true);
    const rb = new THREE.Box3().setFromObject(rv.group).getSize(new THREE.Vector3());
    expect(Math.max(rb.x, rb.z)).toBeCloseTo(LENGTH * rv.size, 6);
    rv.dispose();
    // (a garage build is its own size, whoever flies it)
    expect(sizeOf(null)).toBe(1);
  });

  it('puts the Star Destroyer’s drives where its model’s bells are: three great ones across the stern, the middle one furthest aft, four small between them, two above the hull’s plane and two below', () => {
    const { big, bigR, small, smallR } = DESTROYER_ENGINES;
    expect(big).toHaveLength(3);
    expect(small).toHaveLength(4);
    expect(bigR).toBeGreaterThan(1.5 * smallR); // (50 against 29, at the rims)
    // across the stern, the middle one on the keel and at the hull's very end, the outer two at one station a little
    // forward of it, all at one height
    expect(big.map((p) => p[0])).toEqual([-big[2][0], 0, big[2][0]]);
    for (const p of big) {
      expect(p[1]).toBe(big[0][1]);
      expect(p[2]).toBeGreaterThan(BUILT * 0.44); // (at the stern: +z, within the hull's length)
      expect(p[2]).toBeLessThanOrEqual(BUILT / 2);
    }
    expect(big[0][2]).toBe(big[2][2]);
    expect(big[1][2]).toBeGreaterThan(big[0][2]);
    expect(big[1][2]).toBeCloseTo(BUILT / 2, 5);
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
  });
});
