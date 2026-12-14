import { describe, expect, it, vi } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Texture } from 'three';
import { FLORA_TRUNKS } from '../../../lib/land/flight/landmarkTables';
import { astraCoverKit, astraFormKit, astraTreeKit, barkCut, OWN_BARK, coverFormFor, treeFormFor } from './astraTrees';
import { TREE_FORMS } from './woodlandRules';

function treeScene() {
  const root = new Group();
  for (const level of ['near', 'mid']) for (const part of ['bark', 'pine']) {
    const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
    mesh.name = level + '_' + part;
    root.add(mesh);
  }
  return { scene: root };
}

describe('Astra woodland', () => {
  const spec = { astra: { seed: 28 }, type: 'forest' };
  const row = { radius: 3, height: 14, tones: [[.1,.2,.1],[.2,.4,.2]] };
  const kit = { info: () => row, model: vi.fn(async () => ({ parts: ['kit tree'] })), lod1: vi.fn(async () => ['kit LOD']) };

  it('keeps the generated tree families consistent across visits and quality settings', () => {
    for (const tree of FLORA_TRUNKS) {
      const a = treeFormFor(tree.name, spec);
      expect(a).toEqual(treeFormFor(tree.name, structuredClone(spec)));
      expect(a.leaf === 'pine').toBe(tree.name.includes('Pine'));
    }
    expect(treeFormFor('Pine_1', { astra: { seed: 28 }, weather: { kind: 'rain', amount: .95 } }).leaf).toBe('pine');
  });

  it('shares one 4K bark pair per forest climate while preserving the two tree forms', () => {
    for (const [temp, kind, bark] of [[273, 'snow', 'pine_bark'], [291, 'rain', 'bark_willow'], [301, 'rain', 'metasequoia_bark'], [289, 'none', null]]) {
      const climate = { astra: { seed: 42, temp }, weather: { kind, amount: .92 } };
      for (const name of ['Pine_1', 'Oak_2']) expect(treeFormFor(name, climate).bark).toBe(bark);
    }
  });

  it('loads one tree with both geometry levels and uses the saved world footprint', async () => {
    const file = vi.fn(async () => treeScene());
    const image = vi.fn(async () => new Texture());
    const proto = astraTreeKit(kit, 'Pine_1', spec, row.tones, { file, image });
    const [full, mid] = await Promise.all([proto.model('Pine_1'), proto.lod1('Pine_1')]);
    expect(file).toHaveBeenCalledTimes(1);
    expect(image).toHaveBeenCalledTimes(3);
    expect(full.parts).toHaveLength(2);
    expect(mid).toHaveLength(2);
    expect(full.parts[0].geometry).not.toBe(mid[0].geometry);
    expect(full.parts[0].local.elements.filter((_, i) => [0,5,10].includes(i))).toEqual([3,14,3]);
    expect(full.parts[0].material.normalMap).toBeTruthy();
    expect(full.parts[1].material.alphaTest).toBeGreaterThan(0);
    expect(full.parts[1].material).toBe(mid[1].material);
    const drop = vi.spyOn(full.parts[1].material, 'dispose');
    proto.dispose();
    expect(drop).toHaveBeenCalledOnce();
  });

  it('retains the original kit on a missing texture and during an interrupted download', async () => {
    const fallback = astraTreeKit(kit, 'Pine_1', spec, row.tones, { file: async () => treeScene(), image: async () => null });
    expect((await fallback.model('Pine_1')).parts).toEqual(['kit tree']);
    expect(await fallback.lod1('Pine_1')).toEqual(['kit LOD']);
    const late = astraTreeKit(kit, 'Pine_1', spec, row.tones, { file: async () => treeScene(), image: async () => new Texture() });
    const coming = late.model('Pine_1');
    late.dispose();
    await expect(coming).resolves.toMatchObject({ parts: [] });
  });

  it('draws a form at its own height and spread, swaying, and in its own bark with the scan’s occlusion and roughness once that is turned on', async () => {
    const cedar = TREE_FORMS.find((f) => f.slug === 'cedar');
    const oak = TREE_FORMS.find((f) => f.slug === 'red-oak');
    for (const [form, tier, files] of [
      [cedar, 'ultra', ['/astra/bark/metasequoia_bark_diff.webp', '/astra/bark/metasequoia_bark_nor_gl.webp', '/astra/bark/metasequoia_bark_arm.webp']],
      [cedar, 'mid', ['/astra/bark/metasequoia_bark_diff.2k.webp', '/astra/bark/metasequoia_bark_nor_gl.2k.webp', '/astra/bark/metasequoia_bark_arm.2k.webp']],
      [oak, 'high', ['/astra/woodland/bark.webp', '/astra/woodland/barknormal.webp', '/astra/bark/bark_brown_01_arm.webp']],
      [oak, 'low', ['/astra/bark/bark_brown_01_diff.1k.webp', '/astra/bark/bark_brown_01_nor_gl.1k.webp', '/astra/bark/bark_brown_01_arm.1k.webp']],
    ]) {
      const scene = treeScene();
      for (const mesh of scene.scene.children) mesh.name = mesh.name.replace('pine', form.leaf);
      const file = vi.fn(async () => scene);
      const image = vi.fn(async () => new Texture());
      const time = { value: 0 };
      const proto = astraFormKit({ pack: 'astra/woodland' }, form, row.tones, { scale: 4, tier, wind: { time, strength: 1.5 }, ownBark: true, loaders: { file, image } });
      expect(proto.info(form.slug)).toMatchObject({ radius: form.r * 4, height: form.h * 4, trunk: form.trunk * 4 });
      const [full, mid] = await Promise.all([proto.model(form.slug), proto.lod1(form.slug)]);
      expect(file).toHaveBeenCalledWith(`/astra/woodland/${form.slug}.glb`);
      expect(image.mock.calls.map(([url]) => url)).toEqual([files[0], files[1], `/astra/woodland/${form.leaf}.webp`, files[2]]);
      const fit = full.parts[0].local.elements;
      expect([fit[0], fit[5], fit[10]]).toEqual([form.r * 4, form.h * 4, form.r * 4].map((v) => expect.closeTo(v, 4)));
      const bark = full.parts[0].material, leaves = full.parts[1].material;
      expect(bark.aoMap).toBe(bark.roughnessMap);
      expect(bark.aoMap).toBeTruthy();
      expect(bark.roughness).toBe(1);
      expect(leaves.aoMap).toBeNull();
      expect(mid).toHaveLength(2);
      // (bark and leaves bend by the one clock, a storm further)
      for (const m of [bark, leaves]) {
        expect(m.userData.wind.uWindTime).toBe(time);
        expect(m.userData.wind.uWindStrength.value).toBeCloseTo(0.026 * 1.5, 6);
        const sh = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '' };
        m.onBeforeCompile(sh);
        expect(sh.vertexShader).toContain('uWindTime');
      }
      proto.dispose();
    }
    expect(['ultra', 'high', 'mid', 'low', 'other'].map(barkCut)).toEqual(['', '', '.2k', '.1k', '.2k']);
  });

  it('wears Astra’s one bark on every form while the planets match Astra, in the tier’s cut', async () => {
    expect(OWN_BARK).toBe(false);
    const cedar = TREE_FORMS.find((f) => f.slug === 'cedar');
    for (const [tier, files] of [
      ['high', ['/astra/woodland/bark.webp', '/astra/woodland/barknormal.webp']],
      ['low', ['/astra/bark/bark_brown_01_diff.1k.webp', '/astra/bark/bark_brown_01_nor_gl.1k.webp']],
    ]) {
      const scene = treeScene();
      const image = vi.fn(async () => new Texture());
      const proto = astraFormKit({ pack: 'astra/woodland' }, cedar, row.tones, { tier, loaders: { file: async () => scene, image } });
      const full = await proto.model(cedar.slug);
      expect(image.mock.calls.map(([url]) => url)).toEqual([...files, '/astra/woodland/pine.webp']);
      expect(full.parts[0].material.aoMap).toBeNull();
      expect(full.parts[0].material.roughness).toBeCloseTo(0.94, 6);
      // (a cutout's edge by coverage only where the tier multisamples)
      expect(full.parts[1].material.alphaToCoverage).toBe(tier === 'high');
      expect(full.parts[1].material.alphaTest).toBeGreaterThan(0);
      proto.dispose();
    }
  });

  it('leaves a form that won’t load to whatever drew its trees before: no kit tree stands in at its size', async () => {
    const form = TREE_FORMS[0];
    const proto = astraFormKit({ pack: 'astra/woodland' }, form, row.tones, { loaders: { file: async () => null, image: async () => new Texture() } });
    await expect(proto.model(form.slug)).rejects.toThrow(/did not load/);
    await expect(proto.lod1(form.slug)).rejects.toThrow(/did not load/);
  });

  it('loads the vertex-coloured meadow once for dense tufts and scattered plants without any scan', async () => {
    const group = new Group();
    group.userData.heightMetres = .42;
    for (const level of ['near', 'mid']) {
      const m = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
      m.name = level + '_cover';
      group.add(m);
    }
    const file = vi.fn(async () => ({ scene: group })), image = vi.fn();
    const proto = astraCoverKit(kit, 'Clover_1', spec, { file, image });
    const [full, mid] = await Promise.all([proto.model('Clover_1'), proto.lod1('Clover_1')]);
    expect(file).toHaveBeenCalledExactlyOnceWith('/astra/woodland/trillium.glb');
    expect(image).not.toHaveBeenCalled();
    expect(full.parts[0].material.vertexColors).toBe(true);
    expect(proto.tuftScale).toBeCloseTo(.42 / row.height);
    expect(mid[0].material).toBe(full.parts[0].material);
    proto.dispose();
  });

  it('takes its ground plants from the local climate', () => {
    expect(coverFormFor('Fern_1', spec)).toBe('fern');
    expect(coverFormFor('Plant_1', { ...spec, type: 'desert' })).toBe('poppy');
    expect(coverFormFor('Plant_1', { ...spec, type: 'ice' })).toBe('campion');
    expect(coverFormFor('Plant_1', { ...spec, astra: { seed: 0, temp: 302 }, weather: { kind: 'rain', amount: .8 } })).toBe('bromeliad');
  });
});
