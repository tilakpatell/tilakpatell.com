import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { FACES, PAINT, aimEyes, cutOf, eyeUv, faceOf, facePlan, paintCrew, paintPlan, wearsPaint } from './crewPaint.js';
import { dressCrew, watchCrew } from './crewSurface.js';

// Vader as his GLB has him: one mesh a material, the suit's shared by its lamps
const FULL = ['mat_helmet', 'mat_body', 'mat_beltEmGreen', 'mat_glove', 'mat_cape', 'mat_innercape'];
// (and as the lighter cut has him, Mid's and Low's: no lamps of their own, and the cape's material named after the
// robe's, which the loader numbers)
const LIGHT = ['mat_innercape', 'mat_helmet', 'mat_glove', 'mat_body', 'mat_innercape1'];
function vader(names = FULL) {
  const model = new THREE.Group();
  for (const name of names.concat('mat_eyes')) model.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name })));
  return model;
}
const load = () => vi.fn(async (url, srgb) => Object.assign(new THREE.Texture(), { url, srgb }));
const wears = (model, name) => model.children.find((m) => m.material?.name === name).material;

describe('cutOf', () => {
  it('is the largest cut the limit holds', () => {
    expect(cutOf([8192, 4096], 16384)).toBe(8192);
    expect(cutOf([8192, 4096], 4096)).toBe(4096);
    expect(cutOf([8192, 4096], 1024)).toBe(null);
    expect(cutOf([8192, 4096, 1024, 512], 1024)).toBe(1024);
    expect(cutOf([8192, 4096, 1024, 512], 512)).toBe(512);
    expect(cutOf([8192, 4096, 1024, 512], 256)).toBe(null);
  });
});

describe('paintPlan', () => {
  it('paints every level: Low the 512 cuts, Mid the 1024, High the 4096 and a strong card the 8192 ones', () => {
    const parts = Object.keys(PAINT.vader.parts);
    for (const [tier, cut] of [['low', 512], ['mid', 1024], ['high', 4096]]) {
      const plan = paintPlan('vader', tier);
      // (the whole figure, never a part of him painted and a part not)
      expect(plan.map((p) => p.material)).toEqual(parts);
      expect(new Set(plan.map((p) => p.cut))).toEqual(new Set([cut]));
      // (and the same finish at every level: the lacquer coated, the leather and the wool not)
      expect(Object.fromEntries(plan.map((p) => [p.material, p.coat]))).toEqual({ mat_helmet: true, mat_body: true, mat_beltEmGreen: false, mat_glove: false, mat_cape: false, mat_innercape: false, mat_innercape1: false });
      expect(plan.find((p) => p.material === 'mat_cape').look.sheen).toBe(0.35); // (a third of full: black cloth reads black under a lamp)
    }
    // (a limit under the smallest cut: the model's own maps)
    expect(paintPlan('vader', 'low', 256)).toEqual([]);
    const ultra = Object.fromEntries(paintPlan('vader', 'ultra', 16384).map((p) => [p.material, p.cut]));
    expect(ultra).toMatchObject({ mat_helmet: 8192, mat_body: 8192, mat_cape: 8192, mat_glove: 4096, mat_innercape: 4096 });
  });
  it('has nothing for a kind without paint', () => {
    expect(paintPlan('stormtrooper', 'ultra', 16384)).toEqual([]);
  });
});

describe('PAINT', () => {
  const CUT = { 8192: '8k', 4096: '4k', 1024: '1k', 512: '512' };
  const files = Object.entries(PAINT).flatMap(([kind, paint]) =>
    Object.values(paint.parts).flatMap((p) => p.sizes.flatMap((size) => ['color', 'normal', 'orm', ...(p.coat ? ['coat'] : [])].map((map) => [kind, `public${paint.dir}${map === 'orm' ? (p.orm ?? p.set) : p.set}-${map}.${CUT[size]}.webp`]))),
  );
  it('names only maps that are in the site, none over a static file’s 25 MiB', () => {
    const missing = files.filter(([, file]) => !existsSync(file)).map(([, file]) => file);
    expect(missing).toEqual([]);
    const heavy = files.filter(([, file]) => statSync(file).size >= 25 * 1024 * 1024).map(([, file]) => file);
    expect(heavy).toEqual([]);
  });
  it('paints the heroes’ costumes as the baker’s list has them', () => {
    const heroes = JSON.parse(readFileSync('scripts/crew-paint/heroes.json', 'utf8'));
    for (const [kind, { parts }] of Object.entries(heroes)) {
      const baked = Object.fromEntries(Object.entries(parts).map(([set, p]) => [p.material, set]));
      const painted = Object.fromEntries(Object.entries(PAINT[kind].parts).map(([material, p]) => [material, p.set]));
      expect(painted, kind).toEqual(baked);
    }
    expect(Object.keys(PAINT).sort()).toEqual([...Object.keys(heroes), 'vader'].sort());
  });
  it('gives a hero’s 1,024 part its 4,096 cut at Ultra and its 2,048 parts their 8,192', () => {
    const lando = Object.fromEntries(paintPlan('lando', 'ultra', 16384).map((p) => [p.set, p.cut]));
    expect(lando).toEqual({ body: 8192, cape: 4096 });
  });
});

describe('paintCrew', () => {
  it('lays the cut’s maps on each part, coats the lacquer, and leaves the rest', async () => {
    const model = vader();
    const eyes = wears(model, 'mat_eyes');
    const loadTexture = load();
    const n = await paintCrew(model, 'vader', { tier: 'ultra', most: 8192, loadTexture, cache: new Map() });
    expect(n).toBe(6);
    const helmet = wears(model, 'mat_helmet');
    expect(helmet.isMeshPhysicalMaterial).toBe(true);
    expect(helmet.map.url).toBe('/models/galaxy/paint/vader/helmet-color.8k.webp');
    expect(helmet.map.srgb).toBe(true);
    expect(helmet.normalMap.url).toBe('/models/galaxy/paint/vader/helmet-normal.8k.webp');
    expect(helmet.roughnessMap.url).toBe('/models/galaxy/paint/vader/helmet-orm.8k.webp');
    expect(helmet.aoMap).toBe(helmet.roughnessMap);
    expect(helmet.clearcoat).toBe(1);
    expect(helmet.clearcoatMap.url).toBe('/models/galaxy/paint/vader/helmet-coat.8k.webp');
    expect(wears(model, 'mat_cape').sheen).toBe(0.35);
    expect(wears(model, 'mat_glove').map.url).toBe('/models/galaxy/paint/vader/glove-color.4k.webp');
    expect(wears(model, 'mat_beltEmGreen').map.url).toBe('/models/galaxy/paint/vader/body-color.8k.webp');
    expect(wears(model, 'mat_beltEmGreen').metalnessMap.url).toBe('/models/galaxy/paint/vader/belt-orm.8k.webp');
    expect(wears(model, 'mat_eyes')).toBe(eyes);
  });

  it('paints the clear coat on every level, on the parts that are lacquered', async () => {
    for (const tier of ['low', 'mid', 'high', 'ultra']) {
      const model = vader();
      await paintCrew(model, 'vader', { tier, most: 4096, loadTexture: load(), cache: new Map() });
      const helmet = wears(model, 'mat_helmet');
      expect(helmet.map.url).toBe('/models/galaxy/paint/vader/helmet-color.4k.webp');
      expect(helmet.clearcoat).toBe(1);
      expect(helmet.clearcoatRoughness).toBe(0.06);
      expect(helmet.clearcoatMap.url).toBe('/models/galaxy/paint/vader/helmet-coat.4k.webp');
      expect(wears(model, 'mat_body').clearcoat).toBe(0.5);
      expect(wears(model, 'mat_body').clearcoatMap.url).toBe('/models/galaxy/paint/vader/body-coat.4k.webp');
      expect(wears(model, 'mat_glove').clearcoat).toBe(0);
      expect(wears(model, 'mat_glove').clearcoatMap).toBe(null);
    }
    // High by its own limit, no `most` handed in
    const model = vader();
    await paintCrew(model, 'vader', { tier: 'high', loadTexture: load(), cache: new Map() });
    expect(wears(model, 'mat_helmet').clearcoat).toBe(1);
    expect(wears(model, 'mat_helmet').clearcoatMap.url).toBe('/models/galaxy/paint/vader/helmet-coat.4k.webp');
  });

  it('lays the small cuts by their own names on Mid and Low, on the lighter body those levels load', async () => {
    for (const [tier, cut] of [['mid', '1k'], ['low', '512']]) {
      // (every material of the lighter cut, its cape among them: none left in the model's own maps)
      const light = vader(LIGHT);
      expect(await paintCrew(light, 'vader', { tier, loadTexture: load(), cache: new Map() })).toBe(LIGHT.length);
      expect(wears(light, 'mat_innercape1').map.url).toBe(`/models/galaxy/paint/vader/cape-color.${cut}.webp`);
      expect(wears(light, 'mat_innercape').map.url).toBe(`/models/galaxy/paint/vader/innercape-color.${cut}.webp`);
      expect(wears(light, 'mat_innercape1').sheen).toBe(0.35);
      const model = vader();
      expect(await paintCrew(model, 'vader', { tier, loadTexture: load(), cache: new Map() })).toBe(6);
      const helmet = wears(model, 'mat_helmet');
      expect(helmet.isMeshPhysicalMaterial).toBe(true);
      expect(helmet.map.url).toBe(`/models/galaxy/paint/vader/helmet-color.${cut}.webp`);
      expect(helmet.normalMap.url).toBe(`/models/galaxy/paint/vader/helmet-normal.${cut}.webp`);
      expect(helmet.roughnessMap.url).toBe(`/models/galaxy/paint/vader/helmet-orm.${cut}.webp`);
      expect(wears(model, 'mat_beltEmGreen').metalnessMap.url).toBe(`/models/galaxy/paint/vader/belt-orm.${cut}.webp`);
      expect(wears(model, 'mat_cape').sheen).toBe(0.35);
    }
  });

  it('has a file for every map of every cut a part names', () => {
    const dir = path.resolve('public/models/galaxy/paint/vader');
    const name = { 8192: '8k', 4096: '4k', 1024: '1k', 512: '512' };
    for (const p of Object.values(PAINT.vader.parts))
      for (const size of p.sizes) {
        const maps = [`${p.set}-color`, `${p.set}-normal`, `${p.orm ?? p.set}-orm`].concat(p.coat ? `${p.set}-coat` : []);
        for (const map of maps) expect(existsSync(path.join(dir, `${map}.${name[size]}.webp`)), `${map}.${name[size]}`).toBe(true);
      }
  });

  it('keeps the lamps’ glow', async () => {
    const model = vader();
    const lamps = wears(model, 'mat_beltEmGreen');
    lamps.emissiveMap = new THREE.Texture();
    lamps.emissive.set(0x00ff00);
    await paintCrew(model, 'vader', { tier: 'high', loadTexture: load(), cache: new Map() });
    const now = wears(model, 'mat_beltEmGreen');
    expect(now.emissiveMap).toBe(lamps.emissiveMap);
    expect(now.emissive.getHex()).toBe(0x00ff00);
  });

  it('keeps the model’s own material when a map does not come', async () => {
    const model = vader();
    const helmet = wears(model, 'mat_helmet');
    const loadTexture = vi.fn(async (url) => (url.includes('helmet-normal') ? null : new THREE.Texture()));
    const n = await paintCrew(model, 'vader', { tier: 'high', loadTexture, cache: new Map() });
    expect(n).toBe(5);
    expect(wears(model, 'mat_helmet')).toBe(helmet);
  });

  it('makes one painted material for a material two figures share, and paints once', async () => {
    const cache = new Map();
    const a = vader();
    const b = new THREE.Group();
    b.add(new THREE.Mesh(new THREE.BoxGeometry(), wears(a, 'mat_helmet')));
    const loadTexture = load();
    await paintCrew(a, 'vader', { tier: 'high', loadTexture, cache });
    const calls = loadTexture.mock.calls.length;
    await paintCrew(b, 'vader', { tier: 'high', loadTexture, cache });
    expect(b.children[0].material).toBe(wears(a, 'mat_helmet'));
    expect(await paintCrew(a, 'vader', { tier: 'high', loadTexture, cache })).toBe(0);
    expect(loadTexture.mock.calls.length).toBe(calls);
  });
});

describe('a hero’s face', () => {
  // a head as the game's rig has it: the two eyeball joints under the head's, a pupil joint ahead of one
  function head(names = ['mat_eyes', 'mat_teeth', 'mat_head']) {
    const model = new THREE.Group();
    const top = new THREE.Bone();
    const bone = (name, x, z) => {
      const b = new THREE.Bone();
      b.name = name;
      b.position.set(x, 0, z);
      top.add(b);
      return b;
    };
    const L = bone('FACIAL_LOD1_L_Eyeball', 1, 0);
    const R = bone('FACIAL_LOD1_R_Eyeball', -1, 0);
    const pupil = bone('FACIAL_LOD1_L_Pupil', 1, 0.5);
    model.add(top);
    model.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton([top, L, R, pupil]);
    for (const name of names) {
      // (two balls, one an eye, with no texture coordinates)
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([1, 0, 0.5, 1.5, 0, 0, 1, 0.5, 0, 0.5, 0, 0, 1, -0.5, 0, -1, 0, 0.5, -0.5, 0, 0, -1.5, 0, 0, -1, 0.5, 0, -1, -0.5, 0], 3));
      const mesh = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ name }));
      mesh.bind(skeleton, new THREE.Matrix4());
      model.add(mesh);
    }
    return { model, L, R };
  }

  it('is its hero’s, whichever outfit the kind is', () => {
    expect(faceOf('han')).toBe(FACES.han);
    expect(faceOf('hanhoth')).toBe(FACES.han);
    expect(faceOf('obiwan2')).toBe(FACES.obiwan);
    expect(faceOf('stormtrooper')).toBe(null);
    expect(faceOf('vader')).toBe(null);
  });

  it('has its eye map on every tier, the 512 one on Low', () => {
    expect(facePlan('luke', 'low')).toEqual({ iris: 'blue', cut: 512, aim: 0, uv: false });
    expect(facePlan('lando', 'mid').cut).toBe(1024);
    expect(facePlan('lando', 'ultra', 16384)).toMatchObject({ iris: 'dark', cut: 1024, aim: FACES.lando.aim });
    expect(facePlan('stormtrooper', 'ultra')).toBe(null);
    expect(wearsPaint('hanhoth', 'low')).toBe(true);
    expect(wearsPaint('vader', 'low')).toBe(true);
    expect(wearsPaint('stormtrooper', 'ultra')).toBe(false);
  });

  it('names only eye maps that are in the site', () => {
    const files = [...new Set(Object.values(FACES).map((f) => f.iris))].flatMap((iris) => ['1k', '512'].map((cut) => `public/models/galaxy/paint/eyes/${iris}.${cut}.webp`));
    expect(files.filter((f) => !existsSync(f))).toEqual([]);
  });

  it('gives the eyes their iris and a gloss, the teeth ivory, and leaves the skin', async () => {
    const { model } = head();
    const skin = wears(model, 'mat_head');
    const loadTexture = load();
    const n = await paintCrew(model, 'hanhoth', { tier: 'mid', loadTexture, cache: new Map() });
    expect(n).toBe(2);
    const eyes = wears(model, 'mat_eyes');
    expect(eyes.map.url).toBe('/models/galaxy/paint/eyes/hazel.1k.webp');
    expect(eyes.map.srgb).toBe(true);
    expect(eyes.roughness).toBeLessThan(0.1);
    expect(eyes.userData.painted).toBe(true);
    const teeth = wears(model, 'mat_teeth');
    expect(teeth.color.g).toBeLessThan(0.6);
    expect(teeth.userData.painted).toBe(true);
    expect(wears(model, 'mat_head')).toBe(skin);
    expect(await paintCrew(model, 'hanhoth', { tier: 'mid', loadTexture, cache: new Map() })).toBe(0);
  });

  it('leaves the eyes as they were when their map does not come', async () => {
    const { model, L } = head(['mat_eyes']);
    const eyes = wears(model, 'mat_eyes');
    const was = L.quaternion.clone();
    expect(await paintCrew(model, 'lando', { tier: 'mid', loadTexture: vi.fn(async () => null), cache: new Map() })).toBe(0);
    expect(wears(model, 'mat_eyes')).toBe(eyes);
    expect(L.quaternion.equals(was)).toBe(true);
  });

  it('turns an eye that rests rolled up down to look ahead, once', async () => {
    const { model, L, R } = head(['mat_eyes']);
    await paintCrew(model, 'lando', { tier: 'mid', loadTexture: load(), cache: new Map() });
    // (ahead is +z here and the left eye is at +x: down is a turn about +x)
    const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(L.quaternion);
    expect(ahead.y).toBeCloseTo(-Math.sin(FACES.lando.aim), 5);
    expect(ahead.z).toBeCloseTo(Math.cos(FACES.lando.aim), 5);
    expect(R.quaternion.angleTo(L.quaternion)).toBeCloseTo(0, 5);
    const was = L.quaternion.clone();
    expect(aimEyes(model, 0.4)).toBe(false);
    expect(L.quaternion.equals(was)).toBe(true);
  });

  it('gives an eye mesh without texture coordinates a disc about the way each eye looks', () => {
    const { model } = head(['m_eyes']);
    const mesh = model.children.find((o) => o.isSkinnedMesh);
    expect(eyeUv(mesh)).toBe(true);
    const uv = mesh.geometry.attributes.uv;
    // (each ball's front, the vertex toward its pupil, is the middle of the map)
    expect([uv.getX(0), uv.getY(0)]).toEqual([0.5, 0.5]);
    expect([uv.getX(5), uv.getY(5)]).toEqual([0.5, 0.5]);
    // (its edge is 0.46 out, the same on both eyes)
    expect(Math.hypot(uv.getX(1) - 0.5, uv.getY(1) - 0.5)).toBeCloseTo(0.46, 5);
    expect(Math.hypot(uv.getX(8) - 0.5, uv.getY(8) - 0.5)).toBeCloseTo(0.46, 5);
    expect(eyeUv(mesh)).toBe(false);
  });
});

describe('the crew’s dressing, with paint', () => {
  it('does not dress a painted material in the game’s', async () => {
    const model = vader();
    const make = vi.fn(() => new THREE.MeshBasicMaterial());
    const fetchJson = vi.fn(async () => ({ materials: { mat_helmet: { family: 'character', maps: {}, params: {} } }, maps: {}, tex: {} }));
    const paint = (m, kind, o) => paintCrew(m, kind, { ...o, loadTexture: load(), cache: new Map() });
    const n = await dressCrew(model, 'vader', { tier: 'high', cache: new Map(), fetchJson, loadTexture: vi.fn(), make, paint });
    expect(n).toBe(6);
    expect(make).not.toHaveBeenCalled();
    expect(wears(model, 'mat_helmet').userData.painted).toBe(true);
  });

  it('is asked on the classic renderer for a kind with paint, and not for one without', () => {
    const draw = (kind, tier) => {
      const model = vader();
      const dress = vi.fn();
      watchCrew(model, kind, { dress, tierOf: () => tier });
      model.children[0].onBeforeRender({ isWebGLRenderer: true });
      return dress;
    };
    // (every level has a cut of his paint, so every level asks)
    for (const tier of ['low', 'mid', 'high', 'ultra']) expect(draw('vader', tier)).toHaveBeenCalledTimes(1);
    expect(draw('stormtrooper', 'high')).not.toHaveBeenCalled();
    // (a hero's eyes are mended on every tier)
    expect(draw('luke', 'low')).toHaveBeenCalledTimes(1);
  });
});
