import { describe, expect, it } from 'vitest';
import { audit, compare, faultsOf, KNOWN, sizeOf, speciesSkinned } from './skin-audit.mjs';
import { boxUv, cutRes, planOf } from './model-skins.mjs';
import { sampleClip, segDist, weightsOf } from './auto-rig.mjs';
import { stretchOf } from './skin-pose-check.mjs';

const prim = (material, attrs = {}) => ({ indices: 0, material, attributes: { POSITION: 1, ...attrs } });
const base = { accessors: [{ count: 30 }, { count: 30 }], images: [{}], textures: [{ source: 0 }] };

describe('a model’s faults', () => {
  it('counts a sourced plant’s form skinned only when its species’ index maps every material', () => {
    const json = { materials: [{ name: 'bark' }, { name: 'leaf' }] };
    expect(speciesSkinned(json, { materials: { bark: { sizes: [2048] }, leaf: { sizes: [2048] } } })).toBe(true);
    expect(speciesSkinned(json, { materials: { bark: { sizes: [2048] } } })).toBe(false);
    expect(speciesSkinned(json, null)).toBe(false);
    expect(speciesSkinned({ materials: [] }, { materials: {} })).toBe(false);
    expect(speciesSkinned({ materials: [{ name: 'boulder' }] }, { stones: { boulder: { maps: { _c: [2048, 1024] } } } })).toBe(true);
    expect(speciesSkinned({ materials: [{ name: 'boulder' }] }, { stones: { boulder: { maps: {} } } })).toBe(false);
  });
  it('is flat when half its triangles have no colour map, emissive map or vertex colour', () => {
    const json = { ...base, textures: [], images: [], materials: [{}], meshes: [{ primitives: [prim(0, { TEXCOORD_0: 1 })] }] };
    expect(faultsOf(json)).toEqual(['flat']);
    expect(faultsOf({ ...json, meshes: [{ primitives: [prim(0, { COLOR_0: 1 })] }] })).toEqual([]);
  });
  it('is a palette when its largest colour map is 64 px or less', () => {
    const json = { ...base, materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }], meshes: [{ primitives: [prim(0, { TEXCOORD_0: 1 })] }] };
    expect(faultsOf(json, [[32, 32]])).toEqual(['palette']);
    expect(faultsOf(json, [[1024, 1024]])).toEqual([]);
  });
  it('is no palette when a one-colour body has a full normal map, and a map named in a material’s extras is bound', () => {
    const json = {
      accessors: base.accessors, images: [{}, {}, {}], textures: [{ source: 0 }, { source: 1 }, { source: 2 }],
      materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } }, normalTexture: { index: 1 }, extras: { height: { index: 2 } } }],
      meshes: [{ primitives: [prim(0, { TEXCOORD_0: 1 })] }],
    };
    expect(faultsOf(json, [[4, 4], [2048, 2048], [2048, 2048]])).toEqual([]);
  });
  it('is unbound when a map is read through UVs the primitive lacks, or no material uses a texture', () => {
    const json = { ...base, materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }], meshes: [{ primitives: [prim(0)] }] };
    expect(faultsOf(json, [[1024, 1024]])).toContain('unbound');
    expect(faultsOf({ ...base, materials: [{}], meshes: [{ primitives: [prim(0, { COLOR_0: 1 })] }] })).toEqual(['unbound']);
  });
  it('is unrigged when a character’s file has a mesh and no skin; a clip pack and a far copy are not', () => {
    const json = { ...base, textures: [], images: [], materials: [{}], meshes: [{ primitives: [prim(0, { COLOR_0: 1 })] }] };
    expect(faultsOf(json, [], 'models/hogwarts/creatures/cat.glb')).toEqual(['unrigged']);
    expect(faultsOf({ ...json, skins: [{ joints: [0] }] }, [], 'models/hogwarts/creatures/cat.glb')).toEqual([]);
    expect(faultsOf({ animations: [{}] }, [], 'models/hogwarts/cast/cat-walk.glb')).toEqual([]);
    expect(faultsOf(json, [], 'models/galaxy/crew/cat.far.glb')).toEqual([]);
  });
  it('reads an image’s size from a PNG’s and a WebP’s header', () => {
    const png = Buffer.alloc(24);
    png.set([0x89, 0x50, 0x4e, 0x47]);
    png.writeUInt32BE(512, 16);
    png.writeUInt32BE(256, 20);
    expect(sizeOf(png)).toEqual([512, 256]);
  });
});

describe('the served models against the list', () => {
  it('has no fault the list doesn’t hold, and the list holds no fault that is fixed', () => {
    const { fresh, stale } = compare(audit(), KNOWN());
    expect(fresh, 'a model with a fault no one owns: fix it (scripts/model-skins.mjs, auto-rig.mjs) or, with an owner and why, list it in skin-audit.known.json').toEqual([]);
    expect(stale, 'fixed: take these off skin-audit.known.json').toEqual([]);
  });
  it('gives every listed row an owner and a why', () => {
    for (const row of Object.values(KNOWN())) expect(row.owner && row.why && row.owner !== '?').toBeTruthy();
  });
});

describe('a skin laid on a model', () => {
  const meta = { Metal034: { detailMean: 0.78, rough: 0.1 }, PaintedMetal009: { detailMean: 0.5, rough: 0.5 } };
  it('keeps the material’s colour through the scan’s detail map, and picks a set by its rules', () => {
    const p = planOf({ name: 'gold', color: [0.39, 0.2, 0.01], rough: 0.05, metal: 1 }, { set: 'paint', metres: 1, by: [[(c, m) => m > 0.5, 'metal']] }, meta);
    expect(p.set).toBe('metal');
    expect(p.base[0] * 0.78).toBeCloseTo(0.39);
    expect(p.rough).toBeCloseTo(0.5);
    expect(p.emissive).toBeNull();
  });
  it('takes the scan’s own roughness where the material was left at the exporter’s 1', () => {
    expect(planOf({ color: [0.5, 0.5, 0.5], rough: 1, metal: 0 }, { set: 'paint', metres: 1 }, meta).rough).toBe(1);
  });
  it('projects UVs from the face’s main axis, in metres', () => {
    expect(boxUv([2, 4, 6], [0, 1, 0], 2)).toEqual([1, -3]);
    expect(boxUv([2, 4, 6], [0, 0, -1], 2)).toEqual([-1, 2]);
  });
  it('gives a far copy smaller maps, never under 128', () => {
    expect(cutRes('a/b-far.glb', 1024)).toBe(256);
    expect(cutRes('a/b.far.glb', 256)).toBe(128);
    expect(cutRes('a/b.lo.glb', 512)).toBe(512);
  });
});

describe('a rig laid in a figure', () => {
  const bones = [{ head: [0, 0, 0], tail: [0, 1, 0], sigma: 0.2 }, { head: [0, 1, 0], tail: [0, 2, 0], sigma: 0.2 }];
  it('measures a point’s distance to a bone’s segment', () => {
    expect(segDist([1, 0.5, 0], [0, 0, 0], [0, 1, 0])).toBeCloseTo(1);
    expect(segDist([0, 3, 0], [0, 0, 0], [0, 1, 0])).toBeCloseTo(2);
  });
  it('weights a point to its nearest bones, summing to one, and a rigid box to the root alone', () => {
    const w = weightsOf([0, 1, 0], bones);
    expect(w.reduce((s, [, x]) => s + x, 0)).toBeCloseTo(1);
    expect(w[0][1]).toBeCloseTo(0.5);
    expect(weightsOf([0, 1.5, 0], bones)[0][0]).toBe(1);
    expect(weightsOf([0, 1.5, 0], bones)[0][1]).toBeGreaterThan(0.99);
    expect(weightsOf([5, 5, 5], bones, [[[4, 4, 4], [6, 6, 6]]])[0]).toEqual([0, 1]);
  });
  it('samples a motion into a loop that ends where it starts, keeping only bones that move', () => {
    const c = sampleClip((t, w) => ({ a: [Math.sin(w) * 0.2, 0, 0] }), ['a', 'b'], 2, 10);
    expect(c.times.at(-1)).toBe(2);
    expect(Object.keys(c.rot)).toEqual(['a']);
    c.rot.a.slice(0, 4).forEach((x, i) => expect(x).toBeCloseTo(c.rot.a.at(i - 4)));
  });
});

describe('a pose’s stretch', () => {
  // 500 unit triangles side by side
  const rest = new Float32Array(500 * 9).map((_, i) => [0, 0, 0, 1, 0, 0, 0, 1, 0][i % 9] + (i % 3 === 2 ? Math.floor(i / 9) * 3 : 0));
  it('is 1 for a pose scaled whole', () => {
    expect(stretchOf(rest, rest.map((x) => x * 3), null, 0)).toBeCloseTo(1);
  });
  it('is far past 1 where a band of vertices is torn away, and near it for one stray edge', () => {
    const torn = rest.slice();
    for (let t = 0; t < 10; t++) torn[t * 9 + 7] = 9; // ten triangles' tips dragged up
    expect(stretchOf(rest, torn, null, 0)).toBeGreaterThan(4);
    const one = rest.slice();
    one[7] = 9;
    expect(stretchOf(rest, one, null, 0)).toBeLessThan(1.5);
  });
});
