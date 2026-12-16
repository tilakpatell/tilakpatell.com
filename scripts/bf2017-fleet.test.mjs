import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import PUBLISHED from '../src/data/galaxyAssets.json';
import { FLEET_FALCON, heroFile } from '../src/lib/heroFile.js';
import { HQ, REMADE, REMADE_ON, ULTRA, lodUrl, modelsAt, remadeUrl } from '../src/components/galaxy/models.js';
import { MODELS as VEHICLES } from '../src/components/galaxy/surface/catalog/bf2017-vehicles.js';
import { FLEET, writtenTurn } from './bf2017-fleet.mjs';
import { qmul } from './lib/rig-clips.mjs';

// the space layer's rows the fleet is written for, as galaxy/models.js has
// them on a laptop (MODELS is this device's: a test runs at ultra, and on a
// desktop the kits' rows are their ultra cuts and the fighters' the game's
// plain surface cuts, the space fidelity design's)
const MODELS = modelsAt('mid');
// the Empire's ships the site draws from its own models (lib/three/imperial.js)
const IMPERIAL = ['destroyer', 'tie', 'interceptor', 'tiebomber', 'tieadvanced', 'tiestriker', 'tiedefender'];
const rowOf = (file) => (file.startsWith('hq/') ? HQ[file.slice(3)] : MODELS[file]);
const at = (path) => new URL(`../public${path}`, import.meta.url);
// a file's bytes: on disk, or as published to the bucket (src/data/galaxyAssets.json)
const bytesOf = (path) => (existsSync(at(path)) ? statSync(at(path)).size : PUBLISHED[path.slice(1)]?.bytes);

describe('the fleets on the game’s ships', () => {
  it('keeps the exported hulls aligned with the fleet, including the Falcon on the bucket', () => {
    for (const [file, nose] of FLEET) {
      const row = rowOf(file);
      expect(row, file).toBeTruthy();
      // (at high the nebulon's row is its close-up cut, which this writes too)
      if (file === 'falcon') {
        expect(row.url).toBe(FLEET_FALCON);
        expect(PUBLISHED['models/galaxy/falcon.glb'].bytes).toBeGreaterThan(0);
      } else expect([`/models/galaxy/${file}.glb`, `/models/galaxy/hq/${file}.glb`, ...(REMADE_ON && REMADE[file] ? [remadeUrl(file, 'mid')] : [])], file).toContain(row.url); // (a kind made again with Meshy draws its remake while REMADE_ON)
      expect(row.nose, file).toBeCloseTo(nose, 9);
    }
    // (the Falcon in flight is the drop's landmark Falcon without its legs)
    expect(FLEET.find((r) => r[0] === 'falcon')[3]).toMatchObject({ cut: 2, drop: /^Legs_Shader/ });
    expect(FLEET.find((r) => r[0] === 'falcon')[3].drop.test('Legs_Shader')).toBe(true);
    // (the Star Destroyer and the TIEs are the site's own since 2026-12-14,
    // public/models/imperial/: the fleet writes none of them, and no tier's row is the game's)
    for (const kind of IMPERIAL) {
      expect(FLEET.map((r) => r[0]), kind).not.toContain(kind);
      for (const detail of ['low', 'mid', 'high', 'ultra']) expect(modelsAt(detail)[kind].url, `${kind} at ${detail}`).toMatch(/^\/models\/imperial\/[a-z-]+\.glb$/);
    }
    expect(modelsAt('high').interceptor.url).toBe('/models/imperial/tie-interceptor.glb');
  });

  // (lane S1: every capital the game has, from the space levels' kits; the
  // fleet's cut is 24,000 triangles with maps at 256 and 128, `_source`:
  // scripts/bf2017-space.mjs's FLEET_CUT, so a file stays under 2.5 MB (the
  // Star Destroyer's kit is 50 maps, 2,049 KB, measured 2026-10-11; the rest
  // under 1 MB); its ultra cut beside it, to the bucket, under the capital
  // cap's 60,000 triangles with 1,024 maps: the Star Destroyer's 21.6 MB the
  // heaviest, held under 40 MB)
  it('writes the space levels’ kits as the war’s capitals at the fleet’s cut, credited to the game, each with its ultra cut', () => {
    const credits = JSON.parse(readFileSync(new URL('../src/data/modelCredits.json', import.meta.url), 'utf8'));
    const rows = FLEET.filter((r) => r[3].space);
    expect(rows.map((r) => r[0])).toEqual(['lucrehulk', 'lightcruiser', 'moncal', 'venator', 'corvette', 'providence']);
    for (const [file, , key, from] of rows) {
      expect(statSync(at(`/models/galaxy/${file}.glb`)).size, file).toBeLessThan(2.5e6);
      expect(credits[key].author, file).toBe('EA DICE');
      if (from.ultra) {
        expect(ULTRA[file], file).toBe(`/models/galaxy/${file}.ultra.glb`);
        expect(bytesOf(ULTRA[file]), `${file}.ultra`).toBeGreaterThan(statSync(at(`/models/galaxy/${file}.glb`)).size);
        expect(bytesOf(ULTRA[file]), `${file}.ultra`).toBeLessThan(40e6);
      } else expect(ULTRA[file], file).toBeUndefined();
    }
    // (every kit capital's row is the fleet's file, bow to +z)
    for (const kind of ['moncal', 'venator', 'corvette', 'providence', 'lucrehulk', 'lightcruiser']) expect(MODELS[kind].url, kind).toBe(REMADE_ON && REMADE[kind] ? remadeUrl(kind, 'mid') : `/models/galaxy/${kind}.glb`); // (the Lucrehulk and the Arquitens draw their Meshy remakes while REMADE_ON)
    // (the Star Destroyer is the site's own, with no ultra cut of the game's kit and no file of it left)
    expect(MODELS.destroyer.url).toBe('/models/imperial/star-destroyer.glb');
    expect(ULTRA.destroyer).toBeUndefined();
    expect(existsSync(at('/models/galaxy/destroyer.glb'))).toBe(false);
    expect(PUBLISHED['models/galaxy/destroyer.ultra.glb']).toBeUndefined();
  });

  it('writes the close-up Nebulon-B from the game’s own frigate at its first LOD, with its engine and lights, over Daniel Andersson’s', () => {
    const row = FLEET.find((r) => r[0] === 'hq/nebulon');
    expect(row[3]).toMatchObject({ cut: 0, parts: '*_engine_01_mesh,*_emissive_01_mesh' });
    expect(HQ).toEqual({ nebulon: { url: '/models/galaxy/hq/nebulon.glb', nose: 0 }, delta7: { url: '/models/galaxy/hq/delta7.glb', nose: 0 }, ig2000: { url: '/models/galaxy/hq/ig2000.glb', nose: 0 } }); // (the Star Destroyer's close-up cut is the kit's ultra cut since)
    const credits = JSON.parse(readFileSync(new URL('../src/data/modelCredits.json', import.meta.url), 'utf8'));
    expect(credits['galaxy-nebulonhq'].author).toBe('EA DICE');
    expect(credits['galaxy-destroyerhq']).toBeUndefined();
    expect(existsSync(at('/models/galaxy/hq/destroyer.glb'))).toBe(false);
  });

  // The Falcon shares the pilot’s model. The other ships still take the
  // game’s own fleet or surface cut. The snowspeeder and LAAT stay on land.
  it('credits the ship flown on every tier and leaves none of the fleet out', () => {
    const credits = JSON.parse(readFileSync(new URL('../src/data/modelCredits.json', import.meta.url), 'utf8'));
    const byFile = new Map(Object.values(credits).map((c) => [c.file, c]));
    const ofKind = { ...Object.fromEntries(FLEET.filter((r) => r[3].kind).map((r) => [r[0], r[3].kind])), falcon: 'falcon', slave1: 'slave1', scimitar: 'scimitar' };
    for (const detail of ['low', 'mid', 'high', 'ultra']) {
      const models = modelsAt(detail);
      for (const kind of Object.keys(ofKind)) {
        const { url } = models[kind];
        const credit = byFile.get(url.replace(/\.(lod1|ultra)\.glb$/, '.glb'));
        if (kind === 'falcon') {
          expect(url, detail).toBe(heroFile('falcon', FLEET_FALCON, detail)); // (the whole hull near the camera on high and ultra)
          expect(credit?.license, detail).toBe('CC-BY-4.0');
        } else expect(credit?.author, `${kind} at ${detail}: ${url}`).toBe('EA DICE');
        expect(existsSync(at(lodUrl(kind, models))), `${kind}'s far copy`).toBe(true);
      }
    }
    const crafts = Object.entries(VEHICLES)
      .filter(([k, r]) => r.from.includes('/vehicles/air/') && !k.endsWith('cockpit') && !k.startsWith('parked'))
      .map(([k]) => k);
    // (the TIEs but the game's surface rows stay for Battlefront's own levels: in space each is the site's own model)
    const empire = ['tiefighter', 'tiebomber', 'tieinterceptor', 'tieadvanced', 'tiestriker'];
    expect(crafts.filter((k) => !Object.values(ofKind).includes(k) && !empire.includes(k))).toEqual(['snowspeeder', 'xwing', 'awing', 'laat']); // (the A-wing is the owner's own since 2026-12-14, docs/assets/awing.md; the X-wing charles.woods's, docs/assets/hero-ships.md)
    expect(empire.filter((k) => !crafts.includes(k))).toEqual([]);
    for (const kind of IMPERIAL) expect(existsSync(at(lodUrl(kind))), `${kind}'s far mesh`).toBe(true);
  });

  it('turns a file so its row’s nose brings it back to +z', () => {
    for (const nose of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) {
      const back = qmul([0, Math.sin(nose / 2), 0, Math.cos(nose / 2)], writtenTurn(nose));
      expect(Math.abs(back[3]), String(nose)).toBeCloseTo(1, 9);
    }
  });
});

// (2026-12-15: the MC80's kit was written with its engine modules at +z, the
// way the galaxy flies a ship's nose, so it flew stern first on every cut)
describe('the capitals fly nose first', () => {
  // the mean of a file's engine materials' vertices along its row's travel
  // (the file's nose: the direction its row's turn brings to +z), as a share
  // of its length; negative is aft
  async function engineAlong(file, nose) {
    const { NodeIO } = await import('@gltf-transform/core');
    const { ALL_EXTENSIONS } = await import('@gltf-transform/extensions');
    const { MeshoptDecoder } = await import('meshoptimizer');
    const THREE = await import('three');
    await MeshoptDecoder.ready;
    const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read(file);
    const ahead = new THREE.Vector3(-Math.sin(nose), 0, Math.cos(nose));
    let sum = 0;
    let n = 0;
    let lo = Infinity;
    let hi = -Infinity;
    const v = new THREE.Vector3();
    for (const node of doc.getRoot().listNodes()) {
      const mesh = node.getMesh();
      if (!mesh) continue;
      const world = new THREE.Matrix4().fromArray(node.getWorldMatrix());
      for (const p of mesh.listPrimitives()) {
        const engine = /engine|thruster/i.test(p.getMaterial()?.getName() ?? '');
        const pos = p.getAttribute('POSITION');
        for (let i = 0; i < pos.getCount(); i += 3) {
          const d = v.set(...pos.getElement(i, [])).applyMatrix4(world).dot(ahead);
          lo = Math.min(lo, d);
          hi = Math.max(hi, d);
          if (engine) (sum += d), n++;
        }
      }
    }
    return n ? sum / n / (hi - lo) : null;
  }

  for (const [file, nose] of FLEET.filter((r) => r[3].space)) {
    it(`flies ${file} with its engines aft`, async () => {
      const along = await engineAlong(new URL(`../public/models/galaxy/${file}.glb`, import.meta.url).pathname, nose);
      if (along === null) return; // (a kit whose materials name no engine)
      expect(along, file).toBeLessThan(-0.1);
    }, 30000);
  }
});
