import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { CLUTTER_KINDS } from '../../../lib/land/flight/leafMesh';
import { clutterKitOf, TREE_HEIGHT } from '../../../lib/land/flight/landmarkTables';
import { floraLookOf } from '../../../lib/land/flight/floraLook';
import { createKitClutter, dimsOf, STANDS } from './kitClutter';
import { FORM_HEIGHT, TREE_FORMS } from './woodlandRules';

const ROCK = CLUTTER_KINDS.indexOf('rock');
const TREE = CLUTTER_KINDS.indexOf('trunk');
const DEBRIS = CLUTTER_KINDS.indexOf('debris');
const row = (x, kind, scale = 1) => [x, 5, 0, 0.5, scale, kind];
const rows = (...r) => new Float32Array(r.flat());

// a kit whose manifest is in at once, and pools that keep what they're set
function fakes({ fail = false } = {}) {
  const made = [];
  const load = vi.fn((pack) => ({ pack, manifest: Promise.resolve({}), dispose: vi.fn() }));
  const makePool = vi.fn((kit, name) => {
    const keys = new Map();
    const p = {
      name,
      keys,
      group: new THREE.Group(),
      ready: fail ? Promise.reject(new Error('gone')) : Promise.resolve(),
      set: vi.fn((k, items) => keys.set(k, items)),
      free: vi.fn((k) => keys.delete(k)),
      update: vi.fn(),
      dispose: vi.fn(),
    };
    p.ready.catch(() => {});
    made.push(p);
    return p;
  });
  return { load, makePool, made };
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const forest = { id: 'e:1,0:0:0', type: 'forest' };

describe('createKitClutter', () => {
  it('sends a leaf’s rows to the kit’s pools once they’re in, the rest to the code-built ones', async () => {
    const f = fakes();
    const root = new THREE.Group();
    const kc = createKitClutter(root, { spec: forest, tier: 'mid', load: f.load, makePool: f.makePool });
    const leaf = rows(row(1, ROCK), row(2, TREE, 1.2), row(3, DEBRIS));
    // (nothing in yet: all of it to the code-built shapes)
    expect(kc.add(leaf)).toEqual({ key: null, rest: leaf, kitted: 0 });
    await flush();
    const got = kc.add(leaf);
    expect(got.kitted).toBe(2);
    expect(Array.from(got.rest)).toEqual(row(3, DEBRIS));
    const spire = f.made.find((p) => p.name === clutterKitOf(forest).trunk.name);
    const [item] = spire.keys.get(got.key);
    expect(item).toEqual({ x: 2, y: 5, z: 0, yaw: 0.5, scale: expect.closeTo(1.2 * clutterKitOf(forest).trunk.size, 5) });
    expect(root.children).toContain(spire.group);
    // and back when the leaf goes
    kc.free(got.key);
    for (const p of f.made) expect(p.keys.has(got.key)).toBe(false);
  });

  it('moves its epoch on as each kind comes in, so the ground can put stand-ins right', async () => {
    const f = fakes();
    const kc = createKitClutter(new THREE.Group(), { spec: forest, tier: 'mid', load: f.load, makePool: f.makePool });
    expect(kc.epoch()).toBe(0);
    await flush();
    expect(kc.epoch()).toBe(kc.stats().ready);
    expect(kc.epoch()).toBeGreaterThan(0);
  });

  it('keeps its epoch still where no model comes in, and is settled all the same', async () => {
    const f = fakes({ fail: true });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const kc = createKitClutter(new THREE.Group(), { spec: forest, tier: 'mid', load: f.load, makePool: f.makePool });
    await kc.settled;
    expect(kc.epoch()).toBe(0);
    warn.mockRestore();
  });

  it('is settled once every kind is in', async () => {
    const f = fakes();
    const kc = createKitClutter(new THREE.Group(), { spec: forest, tier: 'mid', load: f.load, makePool: f.makePool });
    expect(kc.stats().ready).toBe(0);
    await kc.settled;
    expect(kc.stats().ready).toBe(Object.keys(clutterKitOf(forest)).length);
  });

  it('gives each kind’s size as drawn once its model is in, a row’s scale 1, and none before', async () => {
    const f = fakes();
    const info = vi.fn(() => ({ radius: 2, height: 5 }));
    const load = vi.fn((pack) => ({ pack, info, manifest: Promise.resolve({}), dispose: vi.fn() }));
    const kc = createKitClutter(new THREE.Group(), { spec: forest, tier: 'mid', load, makePool: f.makePool });
    expect(kc.extent(ROCK)).toBe(null);
    await kc.settled;
    const size = clutterKitOf(forest).rock.size;
    expect(kc.extent(ROCK)).toEqual({ r: expect.closeTo(2 * size, 5), h: expect.closeTo(5 * size, 5) });
    // (a kind with no model: the ground measures its code-built shape)
    expect(kc.extent(DEBRIS)).toBe(null);
  });

  it('makes a rock solid from its foot, and a tree only at its trunk and in its crown', () => {
    expect(dimsOf({ radius: 2, height: 3 }, 2)).toEqual({ r: 4, h: 6 });
    // (a pine 40 m tall, its crown 6 m round: from 28 m up; its trunk 1 m round)
    expect(dimsOf({ radius: 6, height: 40, trunk: 1 })).toEqual({ r: 6, h: 40, b: 28, core: 1 });
    // (a bush: its crown to the ground, its "trunk" no more than 0.3 of it)
    expect(dimsOf({ radius: 2, height: 3, trunk: 2 })).toEqual({ r: 2, h: 3, b: 0, core: expect.closeTo(0.6, 5), cone: true });
  });

  it('loads each pack once', async () => {
    const f = fakes();
    createKitClutter(new THREE.Group(), { spec: forest, tier: 'mid', load: f.load, makePool: f.makePool });
    expect(f.load).toHaveBeenCalledTimes(1);
    expect(f.load.mock.calls[0][0]).toBe('naturemega');
  });

  it('keeps the code-built shapes on low, and for a kind the planet has no model for', async () => {
    const f = fakes();
    const kc = createKitClutter(new THREE.Group(), { spec: forest, tier: 'low', load: f.load, makePool: f.makePool });
    await flush();
    expect(f.load).not.toHaveBeenCalled();
    const leaf = rows(row(1, ROCK));
    expect(kc.add(leaf).rest).toBe(leaf);
    const gas = createKitClutter(new THREE.Group(), { spec: { id: 'bespin', type: 'gas' }, tier: 'mid', load: f.load, makePool: f.makePool });
    expect(gas.add(leaf).kitted).toBe(0);
  });

  it('keeps the code-built shapes where a model won’t load, and says so once', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const f = fakes({ fail: true });
    const kc = createKitClutter(new THREE.Group(), { spec: forest, tier: 'mid', load: f.load, makePool: f.makePool });
    await flush();
    expect(kc.add(rows(row(1, ROCK), row(2, TREE))).kitted).toBe(0);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('sorts its pools by where the ship is, and frees them all', async () => {
    const f = fakes();
    const root = new THREE.Group();
    const kc = createKitClutter(root, { spec: forest, tier: 'mid', load: f.load, makePool: f.makePool });
    await flush();
    kc.update({ x: 100, y: 50, z: -30 });
    for (const p of f.made) expect(p.update.mock.calls[0][0].position).toMatchObject({ x: 100, z: -30 });
    kc.dispose();
    for (const p of f.made) expect(p.dispose).toHaveBeenCalled();
    expect(f.load.mock.results[0].value.dispose).toHaveBeenCalled();
  });
});

describe('the ground with kit clutter', () => {
  it('sends a leaf’s rows to the kit and takes them back when it drops', async () => {
    const { createGround } = await import('./ground');
    const { fakeWorkers } = await import('./fixtures/ground');
    const { createOrigin } = await import('../../../runtime/origin');
    const { planetSpecOf } = await import('./planets');
    const { LOOK } = await import('./look');
    const workers = fakeWorkers();
    const request = workers.request.bind(workers);
    workers.request = (name, msg) => {
      const p = request(name, msg);
      setTimeout(() => workers.answerAll(), 0);
      return p;
    };
    workers.define = () => {};
    const f = fakes();
    const spec = { ...planetSpecOf('endor'), id: 'g' };
    const scene = new THREE.Scene();
    const ground = createGround(scene, { rt: { workers, origin: createOrigin() }, spec, tier: 'ultra', palette: LOOK.palette ?? [], kits: (root, o) => createKitClutter(root, { ...o, load: f.load, makePool: f.makePool }) });
    await flush();
    const fly = async (x, z) => {
      for (let i = 0; i < 300; i++) {
        ground.update({ x, z });
        await flush();
        const s = ground.stats();
        if (!s.flying && !s.pending && i > 2) break;
      }
    };
    await fly(10, 10);
    const held = () => f.made.reduce((n, p) => n + [...p.keys.values()].reduce((m, items) => m + items.length, 0), 0);
    expect(held()).toBeGreaterThan(0);
    expect(f.made.every((p) => p.update.mock.calls.length > 0)).toBe(true);
    const first = new Set(f.made.flatMap((p) => [...p.keys.keys()]));
    await fly(300000, 300000);
    // (far off: the first place's leaves are gone, and every kit item they held with them)
    const still = f.made.flatMap((p) => [...p.keys.keys()]).filter((k) => first.has(k));
    expect(still).toEqual([]);
    expect(held()).toBeGreaterThan(0);
    ground.dispose();
    for (const p of f.made) expect(p.dispose).toHaveBeenCalled();
  });

  describe('a generated planet’s growth in its own colours', () => {
    const palette = { low: '#5a3f7a', high: '#9a7fc0', rock: '#40304c', accent: '#b060d0', deep: '#2a1840' };
    const violet = { id: 'e:9,9:0:1', type: 'forest', round: { radius: 20000, at: [0, 1, 0] }, palette, ground: { palette }, flora: { family: 'forest', density: 1, pick: 0.1 } };

    it('keeps mineral tones and readable shadows on generated rocks across devices', async () => {
      const palette = { ...violet.palette, rock: '#1e2f2f' };
      const spec = { ...violet, astra: { seed: 29 }, ground: { palette } };
      const colours = [];
      for (const [tier, touch] of [['mid', true], ['high', false], ['ultra', false]]) {
        const f = fakes();
        const kc = createKitClutter(new THREE.Group(), { spec, tier, touch, load: f.load, makePool: f.makePool });
        await kc.settled;
        const [, { tint }] = f.load.mock.calls.find(([pack]) => pack === 'naturemega');
        colours.push(tint.Rocks.recolour);
        expect(tint.Grass).toEqual(floraLookOf(spec).tints.naturemega.Grass);
        kc.dispose();
      }
      expect(new Set(colours).size).toBe(1);
      const mineral = new THREE.Color(colours[0]);
      expect(mineral.r).toBeGreaterThan(mineral.g);
      expect(mineral.b).toBeGreaterThan(0.08);
      expect(floraLookOf(spec).tints.naturemega.Rocks.recolour).toBe(palette.rock);
    });

    it('keeps the detailed rock on approach and smooths its UV seam without touching the kit or collision', async () => {
      const spec = { ...violet, type: 'rock', flora: null, astra: { seed: 45 } };
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute([
        0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0,
      ], 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute([
        0, 0, 1, 0, 0, 1, 0, 0, 1, 0.6, 0, 0.8, -1, 0, 0,
      ], 3));
      geometry.setIndex([0, 1, 2, 3, 2, 1, 4, 1, 2]);
      const material = new THREE.MeshLambertMaterial({ map: new THREE.Texture() });
      const original = vi.spyOn(material, 'dispose');
      const source = vi.spyOn(geometry, 'dispose');
      material.onBeforeCompile = (sh) => { sh.uniforms.tint = { value: 1 }; };
      material.customProgramCacheKey = () => 'kit-recolour';
      const part = { geometry, material, local: new THREE.Matrix4() };
      const info = () => ({ radius: 4, height: 3 });
      const load = () => ({ info, manifest: Promise.resolve({}), model: async () => ({ parts: [part] }), lod1: async () => [part] });
      const root = new THREE.Group();
      const kc = createKitClutter(root, { spec, tier: 'ultra', load });
      await kc.settled;
      kc.add(rows(row(40, ROCK), row(480, ROCK), row(700, ROCK)));
      kc.update({ x: 0, z: 0 });
      expect(kc.stats().drawn).toEqual([2, 1, 0]);
      const [near, far] = root.children[0].children;
      expect(near.castShadow).toBe(true);
      expect(far.castShadow).toBe(false);
      expect(near.geometry.index.array).toEqual(geometry.index.array);
      expect(near.geometry.attributes.position.array).toEqual(geometry.attributes.position.array);
      const normals = near.geometry.attributes.normal;
      expect(normals.getX(0)).toBeGreaterThan(0);
      expect(normals.getX(0)).toBe(normals.getX(3));
      expect(normals.getX(4)).toBe(-1);
      expect(geometry.attributes.normal.getX(0)).toBe(0);
      expect(near.material).not.toBe(material);
      expect(near.material.map).toBe(material.map);
      const sh = { ...THREE.ShaderLib.lambert, uniforms: {} };
      near.material.onBeforeCompile(sh);
      expect(sh.uniforms.tint.value).toBe(1);
      expect(near.material.customProgramCacheKey()).toContain('kit-recolour');
      expect(far.geometry).toBe(geometry);
      expect(far.material).toBe(material);
      expect(kc.extent(ROCK)).toEqual(dimsOf(info(), clutterKitOf(spec).rock.size));
      const dispose = vi.spyOn(near.material, 'dispose');
      const free = vi.spyOn(near.geometry, 'dispose');
      kc.dispose();
      expect(dispose).toHaveBeenCalledOnce();
      expect(free).toHaveBeenCalledOnce();
      expect(original).not.toHaveBeenCalled();
      expect(source).not.toHaveBeenCalled();
    });

    it('stands a wood on every tier, by touch too, in the tier’s own ranges', async () => {
      const spec = { ...violet, astra: { seed: 29 } };
      for (const tier of ['ultra', 'high', 'mid', 'low']) for (const touch of [false, true]) {
        const f = fakes();
        const kc = createKitClutter(new THREE.Group(), { spec, tier, touch, load: f.load, makePool: f.makePool });
        await kc.settled;
        const trees = f.makePool.mock.calls.filter(([, , options]) => options.puff);
        expect(trees.length).toBeGreaterThan(2);
        // (a generated world's near rocks stay full for longer on a High or Ultra desktop: ./rockKit.js)
        if (tier !== 'low') {
          const native = !touch && (tier === 'high' || tier === 'ultra');
          const [, , rocks] = f.makePool.mock.calls.find(([, name]) => name === clutterKitOf(spec).rock.name);
          expect(rocks.bands).toEqual(native ? [tier === 'ultra' ? 540 : 380, 900] : [150, 900]);
          expect(rocks.shadows).toBe(native);
        }
        for (const [, , options] of trees) {
          expect(options.bands).toEqual(STANDS[tier].bands);
          expect(options.reach).toBe(STANDS[tier].reach);
          expect(options.shadows).toBe(STANDS[tier].shadows);
          expect(options.lod1).toBe(true);
        }
        // (Low stands the wood and nothing else of the kit's: no pack is fetched for it)
        if (tier === 'low') expect(f.load).not.toHaveBeenCalled();
        kc.dispose();
      }
      expect(STANDS.ultra.reach).toBeGreaterThan(STANDS.high.reach);
      expect(STANDS.high.bands[0]).toBeGreaterThan(STANDS.mid.bands[0]);
    });

    it('stands Astra’s forms where their climate puts them, each at its own height, with shaded distant crowns', async () => {
      const f = fakes();
      const spec = { ...violet, astra: { seed: 29 } };
      const lead = clutterKitOf(spec).trunk;
      const scale = (TREE_HEIGHT[lead.name] * lead.size) / FORM_HEIGHT;
      const kc = createKitClutter(new THREE.Group(), { spec, tier: 'high', load: f.load, makePool: f.makePool });
      await kc.settled;
      const trees = f.makePool.mock.calls.filter(([, , options]) => options.puff);
      expect(trees.length).toBeGreaterThan(2);
      // (the kit's own tree is not asked for: every tree is one of the eighteen)
      expect(f.makePool.mock.calls.some(([, name]) => name === lead.name)).toBe(false);
      const form = (name) => TREE_FORMS.find((t) => t.slug === name);
      const disposals = [];
      for (const [kit, name, { puff }] of trees) {
        expect(form(name)).toBeTruthy();
        expect(kit.info(name).height).toBeCloseTo(form(name).h * scale, 4);
        expect(puff.material.vertexColors).toBe(true);
        expect(puff.material.alphaToCoverage).toBe(true);
        // The native leaf maps stay green on this planet with violet skies.
        const colour = puff.geometry.attributes.color;
        let green = 0, blue = 0;
        for (let i = 0; i < colour.count; i++) {
          green += colour.getY(i);
          blue += colour.getZ(i);
        }
        expect(green).toBeGreaterThan(blue * 2);
        const map = puff.material.map;
        expect(map.image.width).toBeGreaterThanOrEqual(256);
        expect(map.generateMipmaps).toBe(true);
        expect(puff.material.alphaTest).toBeGreaterThan(0);
        const sh = { ...THREE.ShaderLib.lambert };
        puff.material.onBeforeCompile(sh);
        expect(sh.vertexShader).toContain('transformed.xz = crownTurn');
        expect(sh.fragmentShader).toContain('normal *= faceDirection');
        expect(puff.geometry.attributes.uv.count).toBe(puff.geometry.attributes.position.count);
        const alpha = map.image.data.filter((_, i) => i % 4 === 3);
        const coverage = alpha.reduce((count, value) => count + Number(value > 0), 0) / alpha.length;
        expect(coverage).toBeGreaterThan(0.18);
        expect(coverage).toBeLessThan(0.85);
        disposals.push(vi.spyOn(map, 'dispose'));
        expect(puff.geometry.index.count / 3).toBeLessThan(160);
        puff.geometry.computeBoundingBox();
        expect(puff.geometry.boundingBox.max.y).toBeCloseTo(form(name).h * scale, 3);
        disposals.push(vi.spyOn(puff.geometry, 'dispose'), vi.spyOn(puff.material, 'dispose'));
      }
      const leaf = rows(...Array.from({ length: 100 }, (_, i) => row(i * 37, TREE)));
      const { key, kitted } = kc.add(leaf);
      expect(kitted).toBe(100);
      const groups = trees.map(([, name]) => f.made.find((p) => p.name === name).keys.get(key) ?? []);
      // (a mixed wood: no one form is every tree, and each tree is as tall as its own form)
      expect(groups.filter((g) => g.length).length).toBeGreaterThan(2);
      expect(Math.max(...groups.map((g) => g.length))).toBeLessThan(80);
      for (const [i, group] of groups.entries()) for (const { x, z, scale: size } of group) {
        expect(size).toBeCloseTo(1, 6);
        expect(kc.extent(TREE, x, z).h).toBeCloseTo(form(trees[i][1]).h * scale, 4);
      }
      kc.free(key);
      for (const made of f.made) expect(made.keys.size).toBe(0);
      kc.dispose();
      for (const dispose of disposals) expect(dispose).toHaveBeenCalledOnce();
    });

    it('loads the kit with the look’s recolours, and stands a tree’s puff in the crown’s tones', async () => {
      const f = fakes();
      const info = vi.fn(() => ({ tones: [[0, 0.1, 0], [0, 0.2, 0]], radius: 9, height: 16, trunk: 1 }));
      const load = vi.fn((pack, opts) => ({ pack, opts, info, manifest: Promise.resolve({}), dispose: vi.fn() }));
      const puff = { geometry: { dispose: vi.fn() }, material: { dispose: vi.fn() } };
      const makePuff = vi.fn(() => puff);
      const kc = createKitClutter(new THREE.Group(), { spec: violet, tier: 'mid', load, makePool: f.makePool, makePuff });
      await flush();
      const look = floraLookOf(violet);
      const nature = load.mock.calls.find(([pack]) => pack === 'naturemega');
      expect(nature[1]).toEqual({ tint: look.tints.naturemega });
      expect(nature[1].tint.Leaves_GiantPine).toEqual({ recolour: look.crown });
      // one puff, the tree's, in the look's tones and the model's size; the rock's pool has none
      expect(makePuff).toHaveBeenCalledTimes(1);
      expect(makePuff.mock.calls[0][0]).toBe(look.tones);
      expect(makePuff.mock.calls[0][1]).toMatchObject({ radius: 9, height: 16, trunk: 1 });
      const tree = f.makePool.mock.calls.find(([, name]) => name === clutterKitOf(violet).trunk.name);
      const rock = f.makePool.mock.calls.find(([, name]) => name === clutterKitOf(violet).rock.name);
      expect(tree[2].puff).toBe(puff);
      expect(rock[2].puff).toBeUndefined();
      // and its own puff freed with it
      kc.dispose();
      expect(puff.geometry.dispose).toHaveBeenCalled();
      expect(puff.material.dispose).toHaveBeenCalled();
    });

    it('leaves the fifty’s kits as they were: no recolour, the kit’s own puff', async () => {
      const f = fakes();
      const makePuff = vi.fn();
      createKitClutter(new THREE.Group(), { spec: forest, tier: 'mid', load: f.load, makePool: f.makePool, makePuff });
      await flush();
      for (const [, opts] of f.load.mock.calls) expect(opts).toEqual({});
      for (const [, , opts] of f.makePool.mock.calls) expect(opts.puff).toBeUndefined();
      expect(makePuff).not.toHaveBeenCalled();
    });
  });
});

