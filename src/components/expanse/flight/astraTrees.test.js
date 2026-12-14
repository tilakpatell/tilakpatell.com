import { describe, expect, it, vi } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Texture } from 'three';
import { FLORA_TRUNKS } from '../../../lib/land/flight/landmarkTables';
import { astraCoverKit, astraTreeKit, coverFormFor, treeFormFor } from './astraTrees';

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
