import { existsSync, readFileSync, statSync } from 'node:fs';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PUBLISHED from '../../data/galaxyAssets.json';
import HULL_FILES from '../../data/galaxyHulls.json';
import { FAR_FALCON, FULL, SMALL } from '../../lib/heroFile';
import { hitRadius } from '../universe/hunterRules';
import { BY_SPAN, fitScale } from '../universe/shipFit';
import { SHIP_MODELS } from '../universe/shipModels';
import { BUILT_KINDS } from '../universe/trafficModels';
import { lighterUrl } from '../../lib/three/lighter';
import { GALAXY_KINDS, buildGalaxyShip } from './fleet';
import { KINDS } from './hunted';
import { imperialCuts } from './imperialFleet';
import { ARRIVAL, HD_MAPS, HIGH_CUTS, HQ, HULL, HUNTER_GLB, LIGHT_CUTS, LIGHT_STATIONS, LOD_FAR, LOD_NEAR, MADE, MID_REACH, MODELS, midOf, STAND_IN, ULTRA, createModels, finishShip, lodLevels, lodUrl, modelsAt, withHq, MAX, PBR, REMADE, REMADE_ON, remadeUrl } from './models';
import { SYSTEMS, kindsIn } from './systems';

const at = (path) => new URL(`../../../public${path}`, import.meta.url);
// the Empire's ships the site draws from its own models (lib/three/imperial.js), and the files they replaced
const IMPERIAL = ['destroyer', 'tie', 'interceptor', 'tiebomber', 'tieadvanced', 'tiestriker', 'tiedefender'];
const REMADE_TIES = ['tie', 'interceptor', 'tieadvanced', 'tiebomber', 'tiedefender'];
const OLD_IMPERIAL = [
  ...['destroyer', 'tie', 'tieadvanced', 'tiebomber', 'tiedefender'].map((k) => `/models/galaxy/${k}.glb`),
  ...['destroyer', 'tie', 'tieadvanced', 'tiebomber', 'tiedefender', 'tiestriker', 'interceptor'].map((k) => `/models/galaxy/lod/${k}.glb`),
  '/models/universe/star-destroyer.glb',
  '/models/universe/tie-interceptor.glb',
  ...['tie-fighter', 'tie-interceptor'].flatMap((n) => ['', '.hq', '.lo'].map((cut) => `/models/gen3d/${n}${cut}.glb`)),
];
// a file the site has: in public/, or published to the bucket (src/data/galaxyAssets.json: lane V's native cuts, the kits' ultra cuts)
const onSite = (path) => existsSync(at(path)) || Boolean(PUBLISHED[path.replace(/^\//, '')]);
const bytesOf = (path) => (existsSync(at(path)) ? statSync(at(path)).size : PUBLISHED[path.replace(/^\//, '')].bytes);
// (a published file read here only when a checkout has it: the box tests skip it otherwise)
const here = (path) => existsSync(at(path));

// a GLB's JSON chunk
const jsonOf = (url) => {
  const b = readFileSync(url);
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
};

// a GLB's primitives, counted from its JSON chunk
const primitives = (url) => (jsonOf(url).meshes ?? []).reduce((n, m) => n + m.primitives.length, 0);

// a GLB's box as it comes, from its JSON chunk: each primitive's bounds (its
// positions' min and max, a quantised one's scaled back) carried through its
// node's place, the way three's quick Box3 does it (a part turned off the
// axes comes out a little wide, never narrow)
const UNIT = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
const boxOf = (url) => {
  const json = jsonOf(url);
  const box = new THREE.Box3();
  const local = (n) => (n.matrix ? new THREE.Matrix4().fromArray(n.matrix) : new THREE.Matrix4().compose(new THREE.Vector3(...(n.translation ?? [0, 0, 0])), new THREE.Quaternion(...(n.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(n.scale ?? [1, 1, 1]))));
  const walk = (i, parent) => {
    const n = json.nodes[i];
    const m = parent.clone().multiply(local(n));
    for (const p of n.mesh === undefined ? [] : json.meshes[n.mesh].primitives) {
      const a = json.accessors[p.attributes.POSITION];
      const k = a.normalized ? 1 / UNIT[a.componentType] : 1;
      box.union(new THREE.Box3(new THREE.Vector3(...a.min).multiplyScalar(k), new THREE.Vector3(...a.max).multiplyScalar(k)).applyMatrix4(m));
    }
    for (const c of n.children ?? []) walk(c, m);
  };
  for (const i of json.scenes[json.scene ?? 0].nodes) walk(i, new THREE.Matrix4());
  return box;
};
// and turned nose to +z, as the models are
const turnedBox = (def) => boxOf(at(def.url)).applyMatrix4(new THREE.Matrix4().makeRotationY(def.nose ?? 0)).getSize(new THREE.Vector3());

// a model as GLTFLoader gives one: a scene of a box or two (a fighter's wings, say), off centre
const fakeModel = () => {
  const scene = new THREE.Group();
  const a = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 2), new THREE.MeshStandardMaterial());
  a.position.set(3, 0, 1);
  const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 6), new THREE.MeshStandardMaterial());
  b.position.set(3, 0.5, 1);
  scene.add(a, b);
  return { scene, animations: [] };
};
const settle = () => new Promise((r) => setTimeout(r, 0));

// (the ships' lights and panels are drawn on canvases; there isn't one here, so a canvas that takes any drawing)
const canvases = () => {
  const ctx = new Proxy(function draw() {}, { get: (_, k) => (k === 'canvas' ? null : ctx), set: () => true, apply: () => ctx });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
};

describe('the galaxy’s models', () => {
  it('are each in the site, or published to the bucket', () => {
    for (const [kind, m] of Object.entries({ ...MODELS, ...HUNTER_GLB })) expect(onSite(m.url), `${kind}: ${m.url}`).toBe(true);
    for (const detail of ['low', 'mid', 'high', 'ultra']) for (const [kind, m] of Object.entries(modelsAt(detail))) expect(onSite(m.url), `${detail} ${kind}: ${m.url}`).toBe(true);
  });

  // (lane S1, the galaxy-in-space design's decision 1: where the game has the
  // hull, the galaxy draws it. MODELS is this device's table, a test's at
  // ultra; the plain rows are a desktop's, modelsAt('high'))
  describe('the game’s hulls', () => {
    const HIGH = modelsAt('high');
    const MID = modelsAt('mid');

    it('draws the war’s capitals from the space levels’ kits at the fleet’s cut, bow to +z, and the Lucrehulk and the Arquitens as before', () => {
      // (a kind made again with Meshy draws its remake's cut while REMADE_ON: the Arquitens)
      const row = (kind, nose) => (REMADE_ON && REMADE[kind] ? expect(MID[kind], kind).toMatchObject({ url: remadeUrl(kind, 'mid'), nose }) : expect(MID[kind], kind).toEqual({ url: `/models/galaxy/${kind}.glb`, nose }));
      for (const kind of ['moncal', 'venator', 'corvette', 'providence', 'lucrehulk']) row(kind, 0);
      row('lightcruiser', -Math.PI / 2);
      // (the universe map keeps its own Star Destroyer and Venator: the galaxy's rows are the game's)
      for (const detail of ['low', 'mid', 'high', 'ultra']) {
        // (the Star Destroyer is the site’s own on every level, bow to −z as it comes: lib/three/imperial.js)
        expect(modelsAt(detail).destroyer, detail).toEqual({ url: '/models/imperial/star-destroyer.glb', nose: Math.PI });
        expect(modelsAt(detail).venator.url, detail).not.toBe('/models/universe/venator.glb');
      }
    });

    it('flies the whole Falcon near the camera on high and ultra and the small cut below, the distant copy centred and facing the same way', () => {
      for (const detail of ['low', 'mid', 'high', 'ultra']) {
        const models = modelsAt(detail);
        expect(models.falcon, detail).toEqual({ url: detail === 'low' || detail === 'mid' ? SMALL : FULL, nose: 0 });
        expect(lodUrl('falcon', models)).toBe(FAR_FALCON);
      }
      // All three sit in one frame, so a swap between them never moves the ship.
      // The simplified outlines can lose a little trim.
      const whole = boxOf(at(FULL));
      for (const cut of [SMALL, FAR_FALCON]) {
        const box = boxOf(at(cut));
        expect(box.min.distanceTo(whole.min), cut).toBeLessThan(1);
        expect(box.max.distanceTo(whole.max), cut).toBeLessThan(1);
      }
    });

    it('flies Slave I and the Scimitar as lane V imported them, native', () => {
      const native = { slave1: 'slave1', scimitar: 'scimitar' };
      for (const [kind, file] of Object.entries(native)) {
        expect(HIGH[kind], kind).toEqual({ url: `/models/galaxy/surface/${file}.glb`, nose: 0 });
        expect(LIGHT_CUTS[kind], kind).toBe(`/models/galaxy/surface/${file}.lod1.glb`);
        expect(onSite(LIGHT_CUTS[kind]), kind).toBe(true);
        expect(bytesOf(LIGHT_CUTS[kind]), kind).toBeLessThan(bytesOf(HIGH[kind].url));
      }
      expect(MADE).toEqual({}); // (the gen3d X-wing retired from the galaxy)
      expect(HUNTER_GLB.xwing).toEqual({ ...MODELS.xwing, built: true });
      expect(HUNTER_GLB.redleader.url).toBe(MODELS.xwing.url);
    });

    it('draws the game’s other fighters at their plain surface cut on a desktop, nose 0, the fleet’s light file on a phone or a laptop, the same far copy', () => {
      const files = { ywing: 'ywing', uwing: 'uwing', n1: 'n1fighter', arc170: 'arc170', vulture: 'vulture', trifighter: 'trifighter', cloudcar: 'cloudcar', vwing: 'vwing', hyena: 'hyena' };
      expect(Object.keys(HIGH_CUTS).sort()).toEqual(Object.keys(files).sort());
      for (const [kind, file] of Object.entries(files)) {
        expect(HIGH_CUTS[kind], kind).toEqual({ url: `/models/galaxy/surface/${file}.glb`, nose: 0 });
        expect(onSite(HIGH_CUTS[kind].url), kind).toBe(true);
        expect(bytesOf(HIGH_CUTS[kind].url), kind).toBeGreaterThan(bytesOf(`/models/galaxy/${kind}.glb`));
        expect(modelsAt('high')[kind], `high ${kind}`).toEqual({ ...MID[kind], url: HIGH_CUTS[kind].url, nose: 0, farNose: MID[kind].nose });
        // (ultra arrives on the same file and takes the game's LOD 0 at its own maps in place: MAX)
        expect(modelsAt('ultra')[kind], `ultra ${kind}`).toEqual({ ...MID[kind], url: HIGH_CUTS[kind].url, nose: 0, farNose: MID[kind].nose, max: `/models/galaxy/surface/${file}.${['xwing', 'ywing', 'arc170', 'vwing'].includes(file) ? 'max' : 'ultra'}.glb` });
        expect(onSite(MAX[kind]), kind).toBe(true);
        expect(bytesOf(MAX[kind]), kind).toBeGreaterThan(bytesOf(HIGH_CUTS[kind].url));
        for (const detail of ['low', 'mid']) expect(modelsAt(detail)[kind].url, `${detail} ${kind}`).toBe(`/models/galaxy/${kind}.glb`);
        expect(lodUrl(kind, modelsAt('high')), kind).toBe(`/models/galaxy/lod/${kind}.glb`);
      }
      // (a kind the fleet turned: its fleet file wears the row's nose, its surface file none)
      expect(MID.uwing.nose).toBe(Math.PI);
      expect(HIGH.uwing.nose).toBe(0);
    });

    it('draws the full-resolution X-wing and Jedi starfighter on every tier, their light cuts fetched by the loader on a phone or a laptop and stepped down to past MID_REACH on a desktop', () => {
      const hero = { xwing: { nose: Math.PI }, xwing65: { nose: Math.PI, file: 'xwing' }, eta2: { nose: 0 } };
      for (const [kind, { nose, file = kind }] of Object.entries(hero)) {
        const url = `/models/galaxy/hero/${file}.glb`;
        const lo = `/models/galaxy/hero/${file}.lo.glb`;
        for (const detail of ['low', 'mid', 'high', 'ultra']) {
          expect(modelsAt(detail)[kind], `${detail} ${kind}`).toEqual({ url, nose, asMade: true, mid: lo });
          expect(midOf(modelsAt(detail)[kind], detail), `${detail} ${kind}`).toBe(detail === 'high' || detail === 'ultra' ? lo : null);
        }
        expect(lighterUrl(url, 1024), kind).toBe(lo);
        expect(lighterUrl(url, 8192), kind).toBe(url);
        for (const f of [url, lo, lodUrl(kind)]) expect(onSite(f), f).toBe(true);
        expect(HIGH_CUTS[kind], kind).toBeUndefined();
        expect(LIGHT_CUTS[kind], kind).toBeUndefined();
      }
      // (the player's X-wing is the same file: universe/shipModels.js)
      expect(SHIP_MODELS.xwing).toBe(MODELS.xwing.url);
    });

    it('draws the owner’s A-wing on every tier, nose to +z, its light cut fetched by the loader on a phone or a laptop, its own far copy', () => {
      for (const detail of ['low', 'mid', 'high', 'ultra']) {
        expect(modelsAt(detail).awing, detail).toEqual({ url: '/models/galaxy/hero/awing.glb', nose: Math.PI / 2, asMade: true, mid: '/models/galaxy/hero/awing.lo.glb' });
        expect(lodUrl('awing', modelsAt(detail)), detail).toBe('/models/galaxy/lod/awing.glb');
      }
      expect(HIGH_CUTS.awing).toBeUndefined(); // (the game’s surface cut no longer stands over it on a desktop)
      for (const file of ['hero/awing.glb', 'hero/awing.lo.glb', 'hero/awing-hq.webp']) expect(onSite(`/models/galaxy/${file}`), file).toBe(true);
      // (mid and low fetch the light cut in its place: lib/three/lighter.js, at a 1,024 cap)
      expect(lighterUrl(MODELS.awing.url, 1024)).toBe('/models/galaxy/hero/awing.lo.glb');
      expect(lighterUrl(MODELS.awing.url, 8192)).toBe(MODELS.awing.url);
    });

    it('draws a fighter’s light cut on a phone or a laptop, the plain one on a desktop, the same far copy either way', () => {
      for (const detail of ['low', 'mid']) for (const kind of Object.keys(LIGHT_CUTS)) expect(modelsAt(detail)[kind], `${detail} ${kind}`).toEqual({ ...HIGH[kind], url: LIGHT_CUTS[kind] });
      for (const detail of ['high', 'ultra']) for (const kind of Object.keys(LIGHT_CUTS)) expect(modelsAt(detail)[kind].url, `${detail} ${kind}`).toBe(HIGH[kind].url);
      for (const kind of Object.keys(LIGHT_CUTS)) {
        expect(modelsAt('high')[kind].max, kind).toBeUndefined();
        expect(modelsAt('ultra')[kind].max, kind).toBe(HIGH[kind].url.replace(/\.glb$/, kind === 'xwing' ? '.max.glb' : '.ultra.glb'));
        expect(onSite(MAX[kind]), kind).toBe(true);
      }
      for (const detail of ['low', 'high']) expect(lodUrl('xwing', modelsAt(detail))).toBe('/models/galaxy/lod/xwing.glb');
      // (a table laid over kinds the models have, and no other)
      expect(withHq({ tie: { url: '/t.glb', nose: 0 } }, 'low')).toEqual({ tie: { url: '/t.glb', nose: 0 } });
    });

    it('draws the kits’ ultra cuts, the game’s 1,024 maps, on a desktop (high and ultra), the fleet’s cut on a phone or a laptop, the same far copies', () => {
      expect(ULTRA.destroyer).toBeUndefined();
      for (const kind of ['moncal', 'venator', 'corvette', 'providence']) {
        expect(ULTRA[kind], kind).toBe(`/models/galaxy/${kind}.ultra.glb`);
        expect(modelsAt('high')[kind], `high ${kind}`).toEqual({ ...MID[kind], url: ULTRA[kind] });
        expect(modelsAt('ultra')[kind], `ultra ${kind}`).toEqual({ ...MID[kind], url: ULTRA[kind], ...(MAX[kind] ? { max: MAX[kind] } : {}) });
        for (const detail of ['low', 'mid']) expect(modelsAt(detail)[kind].url, `${detail} ${kind}`).toBe(`/models/galaxy/${kind}.glb`);
        expect(lodUrl(kind, modelsAt('ultra')), kind).toBe(`/models/galaxy/lod/${kind}.glb`);
      }
    });

    // (2026-12-15, docs/assets/bucket-best.md: the bucket's best on ultra, the
    // game's LOD 0 of every part and the library's native maps, each a larger
    // file than the cut high draws, published, and none for a kind whose ultra
    // cut is already the game's whole model: the Providence)
    it('takes the capitals’ max cuts in place on ultra alone, each the whole kit, larger than high’s', () => {
      for (const kind of ['moncal', 'venator', 'corvette']) {
        expect(MAX[kind], kind).toBe(`/models/galaxy/${kind}.max.glb`);
        expect(onSite(MAX[kind]), kind).toBe(true);
        expect(bytesOf(MAX[kind]), kind).toBeGreaterThan(bytesOf(ULTRA[kind]));
        for (const detail of ['low', 'mid', 'high']) expect(modelsAt(detail)[kind].max, `${detail} ${kind}`).toBeUndefined();
      }
      expect(MAX.providence).toBeUndefined();
    });
  });

  it('has the seven ships brought in (from Sketchfab; the Munificent since made again with Meshy, the Providence the game’s), each turned to fly nose first, and the Razor Crest that walks the surfaces', () => {
    const noses = { shuttle: 0, lightcruiser: -Math.PI / 2, gozanti: 0, munificent: 0, providence: 0, nubian: 0, ghost: 0 };
    for (const [kind, nose] of Object.entries(noses)) {
      // (a laptop's rows: a desktop's TIEs are the game's plain cuts, its Providence the kit's ultra cut; a kind made again with Meshy draws its remake's cut while REMADE_ON)
      if (REMADE_ON && REMADE[kind]) expect(modelsAt('mid')[kind], kind).toMatchObject({ url: remadeUrl(kind, 'mid'), nose });
      else expect(modelsAt('mid')[kind], kind).toEqual({ url: `/models/galaxy/${kind}.glb`, nose });
      expect(onSite(MODELS[kind].url), kind).toBe(true);
    }
    expect(MODELS.razorcrest).toEqual({ url: '/models/galaxy/surface/razorcrest.glb', nose: 0 });
    expect(onSite(MODELS.razorcrest.url)).toBe(true);
  });

  it('flies the Sketchfab TIEs as the hunters, each built until it is here', () => {
    for (const kind of ['tie', 'tieadvanced']) expect(HUNTER_GLB[kind], kind).toEqual({ ...MODELS[kind], built: true });
    // (the universe's own and the droids', as they were)
    expect(HUNTER_GLB.interceptor).toBeTruthy();
    for (const kind of ['vulture', 'trifighter']) expect(HUNTER_GLB[kind].built, kind).toBe(true);
  });

  it('flies the hunters’ and wingmen’s Y-wings, A-wings and TIE bombers as the whole models, not the universe map’s far-off copies', () => {
    for (const kind of ['ywing', 'awing', 'tiebomber']) {
      expect(HUNTER_GLB[kind], kind).toEqual({ ...MODELS[kind], built: true });
      expect(HUNTER_GLB[kind].url, kind).not.toMatch(/\/lod\//);
    }
  });

  it('flies the bounty hunters’ ships and the navy’s gunboats as their models, each built until it is here', () => {
    for (const kind of ['gunboat', 'ig2000', 'houndstooth', 'punishingone']) {
      expect(HUNTER_GLB[kind], kind).toEqual({ ...MODELS[kind], built: true });
      expect([...BUILT_KINDS, ...GALAXY_KINDS], kind).toContain(kind); // (its built one, to fly till then)
    }
  });

  it('flies the Star Destroyer that jumps in on you as the battles’ one, so it is the file every arrival has loaded already', () => {
    expect(HUNTER_GLB.destroyer).toEqual({ ...MODELS.destroyer, built: true });
    expect(ARRIVAL).toContain('destroyer');
  });

  it('stands a built ship in for each of the new ones that has none, and none for one that has', () => {
    expect(STAND_IN).toMatchObject({ tiebomber: 'tie', lightcruiser: 'destroyer', gozanti: 'freighter', providence: 'munificent', ghost: 'freighter' });
    const built = [...BUILT_KINDS, ...GALAXY_KINDS];
    for (const kind of ['tie', 'tieadvanced', 'shuttle', 'munificent', 'nubian', 'razorcrest']) {
      expect(built, kind).toContain(kind);
      expect(STAND_IN[kind], kind).toBeUndefined();
    }
  });

  it('flies the universe wars’ flagships Meshy made for them, each standing in as a ship of its side till it loads', () => {
    for (const kind of ['councildread', 'fedbattleship', 'superlab', 'hacienda']) {
      expect(MODELS[kind]?.url, kind).toBe(`/models/universe/war/${kind}.glb`);
      expect([...BUILT_KINDS, ...GALAXY_KINDS], kind).toContain(STAND_IN[kind]);
    }
    expect(STAND_IN).toMatchObject({ councildread: 'councilship', fedbattleship: 'fedcruiser', superlab: 'madrigal', hacienda: 'lowrider' });
  });

  it('gives every loaded kind with no built version a stand-in that is built', () => {
    const built = [...BUILT_KINDS, ...GALAXY_KINDS];
    for (const k of Object.keys(MODELS)) {
      if (built.includes(k) || k === 'deathstar') continue; // (the Death Star has its own sphere in the world)
      expect(built, `${k} → ${STAND_IN[k]}`).toContain(STAND_IN[k]);
    }
  });

  it('knows every kind a system flies: a model, or one built in code', () => {
    const built = [...BUILT_KINDS, ...GALAXY_KINDS];
    for (const s of SYSTEMS) for (const k of kindsIn(s)) expect(Boolean(MODELS[k]) || built.includes(k), `${s.id}: ${k}`).toBe(true);
  });

  describe('building a stand-in', () => {
    // (the ships' lights and panels are drawn on canvases; there isn't one here, so a canvas that takes any drawing)
    beforeEach(() => {
      const ctx = new Proxy(function draw() {}, { get: (_, k) => (k === 'canvas' ? null : ctx), set: () => true, apply: () => ctx });
      vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
    });
    afterEach(() => vi.unstubAllGlobals());

    it('shows a stand-in in the slot of a kind that has no built version, until it loads', () => {
      const models = createModels();
      for (const k of Object.keys(STAND_IN)) {
        const slot = models.slot(k, 10);
        // (an Imperial kind waits for its own file, never a ship built in code)
        if (IMPERIAL.includes(k)) {
          expect(slot.ready, k).toBe(false);
          expect(slot.model, k).toBeNull();
          continue;
        }
        expect(slot.ready, k).toBe(true);
        expect(slot.model, k).toBeTruthy();
        expect(slot.real, k).toBe(false); // (so the model that loads swaps in)
      }
      models.dispose();
    });

    it('leaves an Imperial slot empty while its files are coming, and builds one only when neither comes', async () => {
      const models = createModels({ load: () => Promise.resolve(null) });
      const slots = IMPERIAL.map((k) => models.slot(k, 10));
      for (const slot of slots) expect(slot.model, slot.kind).toBeNull();
      expect(models.builtCount).toBe(0);
      await new Promise((r) => setTimeout(r, 30));
      // (every file failed: the built ship, or its stand-in’s, is all there is to fly)
      for (const slot of slots) {
        expect(slot.model, slot.kind).toBeTruthy();
        expect(slot.real, slot.kind).toBe(false);
      }
      models.dispose();
    });

    it('prebuilds the kinds it is given, a slice at a time, the ones that load as their stand-ins', async () => {
      const models = createModels();
      models.prebuild(['xwing', 'freighter', 'xwing', 'falcon', 'tie', 'destroyer', 'nowhere']); // (once each; a stand-in for the one with no built version, nothing for an Imperial kind, which waits for its file, nor for the one that doesn’t exist)
      expect(models.builtCount).toBe(0); // (not in this one)
      await new Promise((r) => setTimeout(r, 400));
      expect(models.builtCount).toBe(2); // (the Falcon’s stand-in is the freighter, built already)
      const slot = models.slot('xwing', 1);
      expect(slot.ready).toBe(true);
      expect(models.slot('tie', 1).ready).toBe(false);
      models.dispose();
    });

    it('gives a kind with no hull file a hull made from what is drawn for it, in a slice of spare time', async () => {
      const models = createModels();
      expect(HULL_FILES.councildread).toBeUndefined();
      expect(models.hulls.get('councildread')).toBeNull(); // (not in the frame that asked)
      await new Promise((r) => setTimeout(r, 400));
      const hull = models.hulls.get('councildread');
      expect(hull.rays.count).toBeGreaterThan(20);
      // (the model’s unit frame: about 1 long, so half that from its middle to its nose)
      expect(hull.radius).toBeGreaterThan(0.3);
      expect(hull.radius).toBeLessThan(1.5);
      expect(models.hulls.get('councildread')).toBe(hull); // (made once)
      // a key nothing is drawn for stays without, and is not asked for again
      expect(models.hulls.get('hunter/nowhere')).toBeNull();
      await new Promise((r) => setTimeout(r, 60));
      expect(models.hulls.get('hunter/nowhere')).toBeNull();
      models.dispose();
    });

    it('prebuilds nothing once disposed', async () => {
      const models = createModels();
      models.dispose();
      expect(() => models.prebuild(['tie'])).not.toThrow();
      await new Promise((r) => setTimeout(r, 40));
      expect(models.builtCount).toBe(0);
    });

    it('stops prebuilding when disposed part-way', async () => {
      const models = createModels();
      models.prebuild(['xwing', 'freighter', 'corvette']);
      models.dispose();
      await new Promise((r) => setTimeout(r, 400));
      expect(models.builtCount).toBe(0);
    });
  });

  describe('the capitals’ close-up cut', () => {
    const base = { nebulon: { url: '/models/galaxy/nebulon.glb', nose: 0 }, ywing: { url: '/t.glb', nose: 0 } };

    it('is what a high or ultra device loads, in the capitals that have one', () => {
      for (const detail of ['high', 'ultra']) {
        const m = withHq(base, detail);
        expect(m.nebulon).toEqual({ url: '/models/galaxy/hq/nebulon.glb', nose: HQ.nebulon.nose, hq: true });
        // (a desktop's Y-wing is the game's plain cut, its far copy the fleet file's; ultra's takes its max cut in place)
        expect(m.ywing).toEqual({ ...base.ywing, url: HIGH_CUTS.ywing.url, nose: 0, farNose: 0, ...(detail === 'ultra' ? { max: MAX.ywing } : {}) });
      }
    });

    it('is left to the desktops: a laptop or a phone keeps the lighter one', () => {
      for (const detail of ['mid', 'low']) expect(withHq(base, detail)).toEqual(base);
    });

    it('has a far-off copy of its own (the old one’s would sit wrong on the new hull)', () => {
      expect(lodUrl('nebulon', withHq(base, 'high'))).toBe('/models/galaxy/lod/hq/nebulon.glb');
      expect(lodUrl('nebulon', base)).toBe('/models/galaxy/lod/nebulon.glb');
    });

    it('is in the site, with its far-off copy, for each of them', () => {
      for (const kind of Object.keys(HQ)) {
        const m = withHq({ [kind]: { url: '/', nose: 0 } }, 'high');
        expect(existsSync(at(m[kind].url)), kind).toBe(true);
        expect(existsSync(at(lodUrl(kind, m))), kind).toBe(true);
        expect(primitives(at(lodUrl(kind, m))), kind).toBe(1);
      }
    });

    it('is what modelsAt gives a desktop, and not a laptop', () => {
      expect(modelsAt('high').nebulon.url).toBe(HQ.nebulon.url);
      expect(modelsAt('mid').nebulon.url).not.toBe(HQ.nebulon.url);
    });
  });

  describe('what every arrival loads', () => {
    it('flies charles.woods’s X-wings and the site’s own TIE interceptors, the player’s X-wing the same file on a desktop (universe/shipModels.js)', () => {
      expect(modelsAt('high').xwing.url).toBe('/models/galaxy/hero/xwing.glb');
      expect(modelsAt('high').interceptor.url).toBe('/models/imperial/tie-interceptor.glb');
      expect(HUNTER_GLB.xwing.url).toBe(MODELS.xwing.url);
      expect(HUNTER_GLB.redleader.url).toBe(MODELS.xwing.url);
      expect(HUNTER_GLB.interceptor.url).toBe(MODELS.interceptor.url);
      expect(SHIP_MODELS.xwing).toBe(modelsAt('high').xwing.url);
    });

    // (the galaxy's models come to about 8 MB, specs/2026-10-06-galaxy-phases-design.md;
    // these four were 2.3 MB on any device as the gen3d X-wing's and the
    // Meshy interceptor's light cuts over the universe map's 473 KB Star
    // Destroyer. Lane S1 (the galaxy-in-space design, decision 1), measured
    // 2026-10-11 (`_source`: the files and src/data/galaxyAssets.json): the
    // Star Destroyer's kit at the fleet's cut is 2,049 KB (50 maps at 256),
    // so a phone or a laptop with the game's light cuts comes to 3.76 MB,
    // held under 4; a desktop takes the plain cuts (the X-wing's 3,147 KB,
    // the interceptor's 2,164) and, since the space fidelity design
    // (2026-10-15), the kits' ultra cuts, the Star Destroyer's 21.6 MB and
    // the corvette's 1.9: 29.1 MB at high as at ultra, held under 40, from
    // the bucket's CDN with a year's cache. The row was 9 at high while the
    // Star Destroyer came at the fleet's cut, whose 256 maps are the blur
    // the design names; the lighter `high` cut it asks of the owner's desktop
    // brings this back under 15.)
    // (2026-12-14: the Star Destroyer and the interceptor are the site’s own,
    // public/models/imperial/, each level its cut: Low the two far meshes,
    // 149 and 53 KB, so its arrival falls to 1.23 MB, held under 2; Mid the
    // Star Destroyer’s whole mesh with 1,024 maps, star-destroyer.lo.glb,
    // 4,139 KB of which 3.5 MB is the mesh, so a tablet’s arrival is 5.36 MB,
    // held under 6, where the game’s kit at 256 maps kept it under 4; a
    // desktop the 8K master’s 7.2 MB where the kit’s ultra cut was 21.6, so
    // its arrival falls from 29.1 MB to 13.18, held under 15. `_source`: the files.)
    // (the same day, the interceptor remade to the owner's model bar: 108,834
    // triangles with a 4,096 colour map, 5,984 KB with its paint lifted,
    // where the first was 561; its lower level, 1,016 KB, is what Low and Mid
    // draw close, where they drew a 53 KB map-less mesh; its far mesh is
    // 183 KB. So each ceiling rises by what that one ship adds: 2.37 MB at
    // low, held under 3; 6.51 at mid, under 7; 18.73 on a desktop, under 20.)
    // (the hero-ship lane, the same day: the X-wing is charles.woods's model on
    // every tier, its light cut 2.66 MB on low and mid where the game's was
    // 0.67, its model 8.47 MB and its light cut again, `mid`, on a desktop
    // where the game's plain cut was 3.2: low 3.21 MB, held under 4; mid 7.35,
    // under 8; a desktop 21.10, under 25. decisions/2026-12-14-the-hero-ships-on-every-tier.md)
    // (the two together, measured: 4.35 MB at low, held under 5; 8.49 at mid,
    // under 9; 26.65 on a desktop, under 28)
    // (the X-wing's hull maps baked from its original, scripts/xwing-maps.mjs: its full cut 8.47 MB to 12.04, a
    // desktop 31.68 MB; the owner, 2026-12-16: "Raise the arrival cap", so a desktop and ultra are held under 32.
    // Low 4.57 and mid 8.99 are as they were held: the light cut's maps fit them without a normal map)
    // (the light cut's four engine bells mended from the full cut's, scripts/xwing-bells.mjs, 2026-12-17: its
    // simplifier had closed each mouth with a few flat pieces, and a round, open bell is 9,702 triangles more,
    // 2.87 MB to 3.00. It is counted twice at mid, so mid is 9.12 MB, held under 9.2; low 4.70, under 5)
    // (both cut into their named parts the same day, scripts/xwing-parts.mjs: the same triangles, with a header
    // for each part's share, 54 KB a file: low 4.75 MB, mid 9.18, a desktop and ultra 31.92)
    // (2026-12-19, scripts/xwing-uvs.mjs: the intakes, nose and canopy frame given texture coordinates, 30,419
    // faces on the full cut and 16,269 on the light, a vertex split where an island's edge runs through it; the full
    // cut 12.10 MB to 12.28 with its parts and the light 3.06 to 3.18. With the other ships as main has them now:
    // low 4.87 MB, mid 9.05, a desktop and ultra 30.49)
    it('is the Star Destroyer, the corvette, the X-wing and the interceptor, with their far-off copies, under 5 MB at low, 9.2 on a tablet or a laptop, 32 on a desktop and at ultra', () => {
      expect(ARRIVAL).toEqual(['destroyer', 'corvette', 'xwing', 'interceptor']);
      const sizes = {};
      for (const [detail, cap] of [['low', 5e6], ['mid', 9.2e6], ['high', 32e6], ['ultra', 32e6]]) {
        const models = modelsAt(detail);
        // (an Imperial kind’s files are its level’s cuts, the 1,024 one where the shared loader swaps it in)
        const files = (k) => (IMPERIAL.includes(k) ? imperialCuts(k, 45, detail).map((c) => lighterUrl(c.url, detail === 'low' || detail === 'mid' ? 1024 : 8192, undefined, '/')) : [lighterUrl(models[k].url, detail === 'low' || detail === 'mid' ? 1024 : 8192, undefined, '/'), midOf(models[k], detail), lodUrl(k, models)].filter(Boolean));
        const bytes = ARRIVAL.flatMap(files).reduce((n, url) => n + bytesOf(url), 0);
        sizes[detail] = bytes;
        expect(bytes, detail).toBeLessThan(cap);
      }
      expect(sizes.low).toBeLessThan(sizes.mid);
      expect(sizes.mid).toBeLessThan(sizes.high);
    });
  });

  // (scripts/meshy-galaxy-library.mjs: the galaxy's worst models made again,
  // each over its old file, and each squeezed to its kind's budget: a capital
  // 900 KB. The corvette, the interceptor, the Providence, Slave I, the
  // Scimitar and the TIE striker were Meshy's too, and are the game's since,
  // lane S1: their Meshy credits retired with the files)
  describe('the worst ones made again with Meshy', () => {
    const REMADE = {
      interdictor: { url: '/models/galaxy/interdictor.glb', kb: 900 },
      munificent: { url: '/models/galaxy/munificent.glb', kb: 900 },
    };
    const games = JSON.parse(readFileSync(at('/games/credits.json'), 'utf8'));
    const credits = JSON.parse(readFileSync(new URL('../../data/modelCredits.json', import.meta.url), 'utf8'));

    it('are what the galaxy loads for each kind, inside its budget', () => {
      for (const [kind, { url, kb }] of Object.entries(REMADE)) {
        expect(MODELS[kind]?.url, kind).toBe(url);
        expect(statSync(at(url)).size / 1024, kind).toBeLessThan(kb);
      }
    });

    it('are each credited to Meshy, and no longer to the Sketchfab model each replaced', () => {
      for (const { url } of Object.values(REMADE)) {
        const name = url.split('/').pop().replace(/\.glb$/, '');
        expect(games[`meshy/${name}`]?.source, name).toBe('https://www.meshy.ai');
        expect(Object.values(credits).map((m) => m.file), name).not.toContain(url);
      }
    });

    it('credit the game, not Meshy or Sketchfab, for what the game’s files replaced, and keep no file of theirs', () => {
      for (const name of ['corvette', 'interceptor', 'providence', 'scimitar', 'tiestriker', 'tiedefender']) expect(games[`meshy/${name}`], name).toBeUndefined();
      for (const file of ['/models/galaxy/interceptor.glb', '/models/galaxy/scimitar.glb', '/models/galaxy/tiestriker.glb', '/models/galaxy/hq/destroyer.glb', ...OLD_IMPERIAL]) expect(existsSync(at(file)), file).toBe(false);
      for (const key of ['galaxy-moncal', 'galaxy-venator', 'galaxy-corvette', 'galaxy-providence', 'galaxy-nebulonhq', 'surface-xwing', 'surface-tieinterceptor', 'surface-falcon', 'surface-slave1', 'surface-scimitar', 'surface-tiestriker']) {
        expect(credits[key]?.author, key).toBe('EA DICE');
        expect(credits[key].also, key).toContain('galaxy'); // (the galaxy's panel shows it)
      }
      // (the Star Destroyer and the TIEs are the site's own since 2026-12-14: no credit of the game's, Sketchfab's, Meshy's or gen3d's is left for a file that went, and each new file has its own)
      for (const key of ['galaxy-destroyer', 'galaxy-tie', 'galaxy-tiebomber', 'galaxy-tieadvanced', 'galaxy-far-interceptor', 'galaxy-far-tiestriker', 'star-destroyer']) expect(credits[key], key).toBeUndefined();
      for (const key of ['gen3d/tie-fighter', 'gen3d/tie-interceptor']) expect(games[key], key).toBeUndefined();
      for (const kind of IMPERIAL) {
        const name = modelsAt('ultra')[kind].url.split('/').pop().replace(/\.glb$/, '');
        // (five fighters are other people's since 2026-12-14, CC BY 4.0, credited with the Sketchfab models: public/models/imperial/README.md)
        if (REMADE_TIES.includes(kind)) {
          expect(credits[`imperial-${name}`], name).toMatchObject({ license: 'CC-BY-4.0', file: `/models/imperial/${name}.glb`, author: { tie: 'Cristianolop', tieadvanced: 'Mimmus' }[kind] ?? 'Daniel' });
          expect(games[`imperial/${name}`], name).toBeUndefined();
          continue;
        }
        expect(games[`imperial/${name}`]?.authors, name).toEqual(['Tilak Patel']);
      }
      for (const key of ['galaxy-moncal', 'galaxy-nebulonhq']) expect(credits[key].author, key).not.toBe('Daniel');
    });
  });

  describe('the Death Stars’ 4096-pixel maps', () => {
    const base = { deathstar: { url: '/models/universe/death-star.glb', nose: 0 }, deathstar2: { url: '/models/galaxy/deathstar2.glb', nose: 0 } };

    it('are what only an ultra device loads (a quarter of a gigabyte of graphics memory), turned as the lighter cut is', () => {
      const m = withHq(base, 'ultra');
      // (the first one's 4096 cut with its baked metal-rough map: PBR, below)
      expect(m.deathstar).toEqual({ url: PBR.deathstar.ultra, nose: 0, asMade: true, ownMaps: true });
      expect(PBR.deathstar.ultra).toBe(HD_MAPS.deathstar.replace('.glb', '.pbr.glb'));
      expect(m.deathstar2).toEqual({ url: HD_MAPS.deathstar2, nose: 0 });
      for (const detail of ['high', 'mid', 'low']) {
        const n = withHq(base, detail);
        if (detail !== 'high') expect(n.deathstar, detail).toEqual(base.deathstar);
        // (low and mid: the second's light cut, scripts/deathstar2-ilm.mjs)
        expect(n.deathstar2, detail).toEqual(detail === 'high' ? base.deathstar2 : { ...base.deathstar2, url: LIGHT_STATIONS.deathstar2 });
      }
    });

    it('draws the second Death Star made again in code: three cuts and its far copy on the site, each lighter than the one above', () => {
      const files = [HD_MAPS.deathstar2, '/models/galaxy/deathstar2.glb', LIGHT_STATIONS.deathstar2, '/models/galaxy/lod/deathstar2.glb'];
      for (const f of files) expect(onSite(f), f).toBe(true);
      for (let i = 1; i < files.length; i++) expect(bytesOf(files[i]), files[i]).toBeLessThan(bytesOf(files[i - 1]));
      // (under the static host's 25 MiB a file)
      expect(bytesOf(HD_MAPS.deathstar2)).toBeLessThan(25 * 1048576);
    });

    it('are in the site, and keep the lighter cut’s far-off copy (the same hull)', () => {
      for (const url of Object.values(HD_MAPS)) expect(existsSync(at(url)), url).toBe(true);
      const m = withHq(base, 'high');
      expect(lodUrl('deathstar2', m)).toBe('/models/galaxy/lod/deathstar2.glb');
      expect(lodUrl('deathstar', m)).toBe(null);
    });
  });

  describe('the owner’s finest cuts (PBR)', () => {
    const base = { executor: { url: '/models/galaxy/executor.glb', nose: 0 }, nebulon: { url: '/models/galaxy/nebulon.glb', nose: 0 }, deathstar: { url: '/models/universe/death-star.glb', nose: 0 }, ywing: { url: '/t.glb', nose: 0 } };
    const supplied = { executor: '/models/galaxy/pbr/executor.glb', nebulon: '/models/galaxy/pbr/nebulon.glb', deathstar: '/models/universe/pbr/death-star.glb', ywing: '/models/galaxy/pbr/ywing.glb' };
    const saved = { ...PBR };
    beforeEach(() => Object.assign(PBR, supplied));
    afterEach(() => {
      for (const k of Object.keys(PBR)) delete PBR[k];
      Object.assign(PBR, saved);
    });

    it('is what High and Ultra draw, over any cut above, as made and with no plates', () => {
      for (const detail of ['high', 'ultra']) {
        const m = withHq(base, detail);
        for (const kind of Object.keys(supplied)) {
          expect(m[kind], `${detail} ${kind}`).toMatchObject({ url: supplied[kind], asMade: true, ownMaps: true });
          expect(m[kind].max, `${detail} ${kind}`).toBeUndefined();
        }
        // (the Nebulon-B keeps its close-up cut's far copy and hit shape: the same hull)
        expect(m.nebulon.hq).toBe(true);
        expect(m.executor.nose).toBe(0);
      }
    });

    it('leaves Mid and Low the existing files', () => {
      for (const detail of ['mid', 'low']) expect(withHq(base, detail)).toEqual(base);
    });

    it('names only files the site serves', () => {
      for (const url of Object.values(saved).flatMap((u) => (typeof u === 'string' ? [u] : Object.values(u)))) expect(existsSync(at(url)), url).toBe(true);
    });

    it('draws each level its own file where a row names one a level', () => {
      PBR.deathstar = { high: '/h.glb', ultra: '/u.glb' };
      expect(withHq(base, 'high').deathstar.url).toBe('/h.glb');
      expect(withHq(base, 'ultra').deathstar.url).toBe('/u.glb');
      PBR.deathstar = { ultra: '/u.glb' };
      expect(withHq(base, 'high').deathstar).toEqual(base.deathstar);
    });
  });

  describe('far off, a one-piece copy', () => {
    beforeEach(canvases);
    afterEach(() => vi.unstubAllGlobals());

    it('has a small one-piece LOD for every model but the Death Star', () => {
      for (const kind of Object.keys(MODELS)) {
        if (kind === 'deathstar') {
          expect(lodUrl(kind)).toBe(null);
          continue;
        }
        const file = at(lodUrl(kind));
        expect(existsSync(file), kind).toBe(true);
        // (the Star Destroyer's far mesh is 8,742 triangles, 145 KB: it is also the hull a Low device sees close)
        // (and the five remade TIEs' are 12,000 to 16,000 triangles, 180 to 280 KB: cut further, the simplifier prunes their pylons' ends, scripts/imperial-cuts.mjs)
        // (and the A-wing's, textured, 6,000 triangles with its maps at 512: scripts/galaxy-lod.mjs's TEXTURED)
        expect(statSync(file).size, kind).toBeLessThan((REMADE_TIES.includes(kind) ? 300 : kind === 'destroyer' || kind === 'awing' ? 160 : 120) * 1024);
        expect(primitives(file), kind).toBe(1);
      }
      // (the kits' plain and ultra cuts and the fighters' light and plain cuts
      // share one far copy a kind: the same hull)
      for (const kind of [...Object.keys(ULTRA), ...Object.keys(LIGHT_CUTS)]) for (const detail of ['low', 'high', 'ultra']) expect(lodUrl(kind, modelsAt(detail)), `${detail} ${kind}`).toBe(`/models/galaxy/lod/${kind}.glb`);
    });

    it('steps down at 45 and 900 times its size', () => {
      expect(LOD_NEAR).toBe(45);
      expect(LOD_FAR).toBe(900);
      expect(lodLevels(0.3).map(([d]) => d)).toEqual([0, 13.5, 270]);
      expect(lodLevels(0.3).map(([, what]) => what)).toEqual(['full', 'lod', 'none']);
    });

    // (both files "load" from a stand-in loader: the full model and its LOD the same boxes, so the two should sit exactly together)
    const loaded = async (opts, kind = 'n1', models = null) => { // (a game fighter with no mid cut and no turn: the interceptor is the site's own since, Imperial levels)
      const load = vi.fn(async () => fakeModel());
      models ??= createModels({ load });
      const slot = models.slot(kind, 0.3, opts);
      for (let i = 0; i < 5; i++) await settle();
      return { models, slot, load };
    };
    const lodIn = (slot) => slot.inner.children.find((c) => c.isLOD);

    it('holds the arrival through the fitted middle, far and maximum cuts and the hit shapes', async ({ onTestFinished }) => {
      const was = MODELS.ywing;
      MODELS.ywing = modelsAt('ultra').ywing;
      onTestFinished(() => { MODELS.ywing = was; });
      const gates = new Map([MODELS.awing.mid, lodUrl('awing'), MAX.ywing, 'hulls'].map((k) => [k, Promise.withResolvers()]));
      const load = vi.fn(async (url) => {
        await gates.get(url)?.promise;
        return fakeModel();
      });
      const models = createModels({ load, hulls: { want() {}, dispose() {}, ready: () => gates.get('hulls').promise } });
      const slot = models.slot('awing', 0.3);
      models.want(['ywing', 'awing']);
      const sent = vi.fn();
      const done = Promise.all(models.arrivals().map(([name, wait]) => wait().then(() => sent(name))));
      await settle();
      expect(slot.real).toBe(true);
      expect(sent).not.toHaveBeenCalled();
      gates.get(MODELS.awing.mid).resolve();
      await settle();
      expect(sent).not.toHaveBeenCalled();
      gates.get(lodUrl('awing')).resolve();
      await settle();
      expect(slot.mid).toBe(true);
      expect(sent.mock.calls).toEqual([['awing']]);
      gates.get(MAX.ywing).resolve();
      gates.get('hulls').resolve();
      await done;
      expect(sent).toHaveBeenCalledTimes(3);
      models.dispose();
    });

    it('swaps in an LOD of three levels once the model and its LOD are both here', async () => {
      const { models, slot, load } = await loaded();
      expect(load).toHaveBeenCalledWith(MODELS.n1.url);
      expect(load).toHaveBeenCalledWith(lodUrl('n1'));
      const lod = lodIn(slot);
      expect(lod).toBeTruthy();
      expect(lod.levels.map((l) => l.distance)).toEqual([0, 13.5, 270]);
      expect(lod.levels[2].object.children).toHaveLength(0); // (past the far cut, nothing)
      expect(slot.real).toBe(true);
      models.dispose();
    });

    it('puts the LOD where the model is, the same size', async () => {
      const { models, slot } = await loaded();
      const [full, far] = lodIn(slot).levels.map((l) => l.object);
      slot.holder.updateMatrixWorld(true);
      const a = new THREE.Box3().setFromObject(full);
      const b = new THREE.Box3().setFromObject(far);
      for (const k of ['min', 'max']) for (const c of ['x', 'y', 'z']) expect(b[k][c]).toBeCloseTo(a[k][c], 5);
      models.dispose();
    });

    // (lane C2: a desktop draws the U-wing's surface file, nose 0, and its far
    // copy baked from the fleet's file, written turned back by the fleet row's
    // π; the far copy takes that turn, or it flies tail first)
    it('turns a desktop fighter’s far copy as the fleet file it was baked from, so it sits where the model is', async () => {
      const turned = () => {
        const m = fakeModel();
        m.scene.rotation.y = -modelsAt('mid').uwing.nose;
        return m;
      };
      const load = vi.fn(async (url) => (url === lodUrl('uwing') ? turned() : fakeModel()));
      const models = createModels({ load });
      const slot = models.slot('uwing', 0.3);
      for (let i = 0; i < 5; i++) await settle();
      expect(MODELS.uwing).toMatchObject({ nose: 0, farNose: Math.PI }); // (a test runs at ultra)
      const [full, far] = lodIn(slot).levels.map((l) => l.object);
      slot.holder.updateMatrixWorld(true);
      const a = new THREE.Box3().setFromObject(full);
      const b = new THREE.Box3().setFromObject(far);
      for (const k of ['min', 'max']) for (const c of ['x', 'y', 'z']) expect(b[k][c]).toBeCloseTo(a[k][c], 5);
      models.dispose();
    });

    it('draws the baked game LODs in one shared vertex-coloured material', async () => {
      const one = await loaded();
      const two = await loaded(undefined, 'ywing', one.models);
      const mats = (slot) => {
        const m = new Set();
        lodIn(slot).levels[1].object.traverse((o) => o.isMesh && m.add(o.material));
        return [...m];
      };
      expect(mats(one.slot)).toHaveLength(1);
      expect(mats(two.slot)).toEqual(mats(one.slot));
      const [m] = mats(one.slot);
      expect(m.vertexColors).toBe(true);
      expect(m.roughness).toBeCloseTo(0.6);
      expect(m.metalness).toBeCloseTo(0.3);
      one.models.dispose();
    });

    it('puts a row’s mid cut between its model and its far copy, at MID_REACH times its size, where the model is', async () => {
      const { models, slot, load } = await loaded(undefined, 'awing');
      expect(load).toHaveBeenCalledWith(MODELS.awing.mid);
      const lod = lodIn(slot);
      expect(lod.levels.map((l) => l.distance)).toEqual([0, MID_REACH * 0.3, LOD_NEAR * 0.3, LOD_FAR * 0.3]);
      const [full, mid] = lod.levels.map((l) => l.object);
      slot.holder.updateMatrixWorld(true);
      const a = new THREE.Box3().setFromObject(full);
      const b = new THREE.Box3().setFromObject(mid);
      for (const k of ['min', 'max']) for (const c of ['x', 'y', 'z']) expect(b[k][c]).toBeCloseTo(a[k][c], 5);
      expect(slot.mid).toBe(true);
      // (a row with none keeps three levels)
      const other = await loaded(undefined, 'ywing', models);
      expect(lodIn(other.slot).levels).toHaveLength(3);
      models.dispose();
    });

    // (2026-12-15: ultra arrives on high's file, then the bucket's best takes the slot where it was)
    it('takes a row’s max cut in place on ultra, once the model is here, the same size, the cut it replaced freed', async () => {
      const was = MODELS.ywing;
      MODELS.ywing = modelsAt('ultra').ywing; // (this device's rows are a test's: ultra's laid over them)
      expect(MODELS.ywing.max).toBe(MAX.ywing);
      const { models, slot, load } = await loaded(undefined, 'ywing');
      MODELS.ywing = was;
      expect(load).toHaveBeenCalledWith(MODELS.ywing.url);
      expect(load).toHaveBeenCalledWith(MAX.ywing);
      expect(load.mock.calls.findIndex(([u]) => u === MODELS.ywing.url)).toBeLessThan(load.mock.calls.findIndex(([u]) => u === MAX.ywing));
      const [full, far] = lodIn(slot).levels.map((l) => l.object);
      slot.holder.updateMatrixWorld(true);
      const a = new THREE.Box3().setFromObject(full);
      const b = new THREE.Box3().setFromObject(far);
      for (const k of ['min', 'max']) for (const c of ['x', 'y', 'z']) expect(b[k][c]).toBeCloseTo(a[k][c], 5);
      // (the slot now draws the max cut's own copy: the first file's meshes are not in it)
      const firstGeometry = (await load.mock.results[load.mock.calls.findIndex(([u]) => u === MODELS.ywing.url)].value).scene;
      const drawn = new Set();
      full.traverse((o) => o.isMesh && drawn.add(o.geometry));
      firstGeometry.traverse((o) => o.isMesh && expect(drawn.has(o.geometry)).toBe(false));
      expect(slot.real).toBe(true);
      models.dispose();
    });

    it('never gives a tinted slot an LOD', async () => {
      const { models, slot } = await loaded({ tint: '#888888' });
      expect(slot.real).toBe(true);
      expect(lodIn(slot)).toBeFalsy();
      models.dispose();
    });
  });

  describe('a bare hull', () => {
    beforeEach(canvases);
    afterEach(() => vi.unstubAllGlobals());

    // (the MC80's main hull: its maps are bound in its shader graph, which the drop's GLB does not name)
    it('is drawn the game’s hull grey, as the space levels draw theirs, where the export gave it no colour map', async () => {
      const load = async () => {
        const scene = new THREE.Group();
        scene.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 4), new THREE.MeshStandardMaterial({ name: 'MC_80_Met', color: 0xffffff, metalness: 0, roughness: 1 })));
        scene.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ name: 'M_MC80_Engine', color: 0xffffff, map: new THREE.Texture() })));
        scene.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ name: 'tinted', color: 0xa62a1f })));
        return { scene, animations: [] };
      };
      const models = createModels({ load });
      const slot = models.slot('moncal', 1);
      for (let i = 0; i < 5; i++) await settle();
      const byName = {};
      slot.inner.traverse((o) => o.isMesh && (byName[o.material.name] = o.material));
      expect(byName.MC_80_Met.color.getHex()).toBe(HULL.getHex());
      expect(byName.MC_80_Met.metalness).toBeGreaterThanOrEqual(0.45);
      expect(byName.MC_80_Met.roughness).toBeLessThanOrEqual(0.6);
      expect(byName.M_MC80_Engine.color.getHex()).toBe(0xffffff); // (a mapped one as it comes)
      expect(byName.tinted.color.getHex()).toBe(0xa62a1f); // (a coloured one too)
      models.dispose();
    });

    // (the owner's A-wing: its metal-roughness map is the truth, and the clamp would scale every texel of it)
    it('leaves an as-made row’s roughness as made, mapped or not, and clamps the rest', async () => {
      const made = (roughnessMap) => new THREE.MeshStandardMaterial({ name: roughnessMap ? 'mapped' : 'flat', color: 0xd8d2c4, roughness: 1, metalness: 1, roughnessMap });
      const load = async () => {
        const scene = new THREE.Group();
        for (const map of [new THREE.Texture(), null]) scene.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 2), made(map)));
        return { scene, animations: [] };
      };
      const byName = async (kind) => {
        const models = createModels({ load });
        const slot = models.slot(kind, 1);
        for (let i = 0; i < 5; i++) await settle();
        const got = {};
        const near = slot.inner.children.find((c) => c.isLOD)?.levels[0].object ?? slot.inner; // (the model, not its far copy)
        near.traverse((o) => o.isMesh && (got[o.material.name] = o.material.roughness));
        models.dispose();
        return got;
      };
      expect(MODELS.awing.asMade).toBe(true);
      expect(await byName('awing')).toEqual({ mapped: 1, flat: 1 }); // (an as-made row's surfaces as made: the X-wing's glass, rough 0.04, is a flat one)
      expect(await byName('ywing')).toEqual({ mapped: 0.75, flat: 0.75 }); // (any other row as before)
    });
  });

  describe('fitted by length', () => {
    beforeEach(canvases);
    afterEach(() => vi.unstubAllGlobals());

    // a model twice as wide as it is long, off centre
    const wide = () => {
      const scene = new THREE.Group();
      const a = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 2), new THREE.MeshStandardMaterial());
      a.position.set(3, 0, 1);
      scene.add(a);
      return { scene, animations: [] };
    };
    const sizeOf = (o) => new THREE.Box3().setFromObject(o, true).getSize(new THREE.Vector3());
    const levels = async (kind, size) => {
      const models = createModels({ load: async () => wide() });
      const slot = models.slot(kind, size);
      for (let i = 0; i < 5; i++) await settle();
      slot.holder.updateMatrixWorld(true);
      return { models, levels: slot.inner.children.find((c) => c.isLOD).levels.map((l) => sizeOf(l.object)) };
    };

    it('fits a loaded ship by its length, nose to tail, its wings out past it, and its far-off copy the same', async () => {
      const { models, levels: [full, far] } = await levels('xwing', 0.3);
      for (const s of [full, far]) {
        expect(s.z).toBeCloseTo(0.3, 5);
        expect(s.x).toBeCloseTo(0.6, 5);
      }
      models.dispose();
    });

    it('fits a station by its biggest side, as the world’s solids are', async () => {
      const { models, levels: [full, far] } = await levels('deathstar2', 10);
      for (const s of [full, far]) {
        expect(s.x).toBeCloseTo(10, 5);
        expect(s.z).toBeCloseTo(5, 5);
      }
      models.dispose();
    });

    it('fits the built stand-ins the same way, so a ship keeps its length when its model comes', () => {
      const models = createModels({ load: () => new Promise(() => {}) }); // (nothing ever loads)
      const vulture = models.slot('vulture', 1); // (built wider than it is long)
      vulture.holder.updateMatrixWorld(true);
      expect(sizeOf(vulture.holder).z).toBeCloseTo(1, 5);
      expect(sizeOf(vulture.holder).x).toBeGreaterThan(1.5);
      const bwing = models.slot('bwing', 1); // (flies upright: its biggest side)
      bwing.holder.updateMatrixWorld(true);
      const b = sizeOf(bwing.holder);
      expect(Math.max(b.x, b.y, b.z)).toBeCloseTo(1, 5);
      models.dispose();
    });

    it('turns no ship it fits by length so that it is more than twice as wide or tall as it is long (as a nose turned the wrong way would be)', () => {
      let read = 0;
      for (const models of [modelsAt('mid'), modelsAt('high'), modelsAt('ultra'), HUNTER_GLB]) {
        for (const [kind, def] of Object.entries(models)) {
          if (BY_SPAN.has(kind) || !here(def.url)) continue; // (a published file is measured where the checkout has it)
          read++;
          const s = turnedBox(def);
          expect(Math.max(s.x, s.y, s.z) / s.z, `${kind}: ${def.url}`).toBeLessThanOrEqual(2);
        }
      }
      expect(read).toBeGreaterThan(60); // (the committed fleet at least: the kits, the TIEs, the Sketchfab ships)
    });

    it('keeps every hunter’s hit radius round its widest side, loaded or built', () => {
      const built = new Set([...BUILT_KINDS, ...GALAXY_KINDS]);
      for (const [kind, type] of Object.entries(KINDS)) {
        const boxes = HUNTER_GLB[kind] && here(HUNTER_GLB[kind].url) ? [turnedBox(HUNTER_GLB[kind])] : [];
        if (built.has(kind)) {
          const m = buildGalaxyShip(kind);
          boxes.push(m.size.clone());
          m.dispose();
        }
        for (const box of boxes) expect((type.size * fitScale(kind, box) * Math.max(box.x, box.y, box.z)) / 2, kind).toBeLessThanOrEqual(hitRadius(type));
      }
    });
  });
});

describe('the textured far copies', () => {
  // (scripts/galaxy-lod.mjs's TEXTURED: at the switch a fighter is still about 70 px long at 4K, so its far copy keeps its maps)
  const json = (url) => {
    const data = readFileSync(`public${url}`);
    return JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)));
  };
  for (const kind of ['awing']) {
    it(`${kind}: its far copy carries a colour map and UVs, at a few thousand triangles`, () => {
      const g = json(lodUrl(kind));
      expect(g.materials.some((m) => m.pbrMetallicRoughness?.baseColorTexture), kind).toBe(true);
      expect(g.meshes.every((m) => m.primitives.every((p) => p.attributes.TEXCOORD_0 !== undefined)), kind).toBe(true);
    });
  }
  it('keeps a far copy’s own material when it has a colour map, and dresses the rest in the shared one', () => {
    const code = readFileSync('src/components/galaxy/models.js', 'utf8');
    expect(code).toMatch(/if \(!o\.material\?\.map\) o\.material = lodMaterial;/);
  });
});

describe('the ships made again with Meshy', () => {
  const NOSE = { twilight: Math.PI / 2, naboocruiser: Math.PI / 2, shuttle: 0, gozanti: 0, transport: 0, lightcruiser: -Math.PI / 2, zeta: Math.PI / 2 };
  it('leave the Lucrehulk on its own file, whose cannon parts are its turrets', () => expect(REMADE.lucrehulk).toBeUndefined());

  it('stand in their rows on every level, a cut a level, the old nose kept', () => {
    expect(REMADE_ON).toBe(true);
    for (const kind of Object.keys(REMADE))
      for (const detail of ['low', 'mid', 'high', 'ultra']) {
        const row = modelsAt(detail)[kind];
        expect(row.url, `${detail} ${kind}`).toBe(remadeUrl(kind, detail));
        expect(existsSync(`public${row.url}`), row.url).toBe(true);
        expect(row.nose, `${detail} ${kind}`).toBe(NOSE[kind]); // (the old files' nose, which the new ones were fitted to)
        expect(row).toMatchObject({ asMade: true, ownMaps: true });
      }
  });
});

describe('a ship the capital restore baked (docs/assets/capital-restore.md)', () => {
  it('keeps its own glow, roughness and maps through finishShip, and a material of the same file it did not bake is finished as before', async () => {
    const map = new THREE.Texture();
    const restored = new THREE.MeshStandardMaterial({ name: 'RedEngineGlow', emissive: 0xff2200, emissiveIntensity: 10.5, roughness: 1, map });
    restored.userData.capitalRestore = { ship: 'executor', role: 'engine', version: 1 };
    const window = new THREE.MeshStandardMaterial({ name: 'BlueLight', emissive: 0x88aaff, emissiveIntensity: 5.5, roughness: 0.2 });
    window.userData.capitalRestore = { ship: 'executor', role: 'window', version: 1 };
    const plain = new THREE.MeshStandardMaterial({ name: 'EngineGlow', emissive: 0xff2200, roughness: 1 });
    const root = new THREE.Group().add(...[restored, window, plain].map((m) => new THREE.Mesh(new THREE.BoxGeometry(), m)));
    await finishShip('executor', root, { url: MODELS.executor.url, nose: 0 });
    expect(restored.emissiveIntensity).toBe(10.5);
    expect(restored.roughness).toBe(1);
    expect(restored.map).toBe(map);
    expect(window.emissiveIntensity).toBe(5.5);
    expect(window.roughness).toBe(0.2);
    expect(plain.emissiveIntensity).toBe(3.2);
    expect(plain.roughness).toBe(0.6); // (a bare hull, finishShip's HULL grey and its cap)
  });
});
