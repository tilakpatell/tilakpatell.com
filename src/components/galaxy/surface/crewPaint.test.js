import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { PAINT, cutOf, paintCrew, paintPlan } from './crewPaint.js';
import { dressCrew, watchCrew } from './crewSurface.js';

// Vader as his GLB has him: one mesh a material, the suit's shared by its lamps
function vader() {
  const model = new THREE.Group();
  for (const name of Object.keys(PAINT.vader.parts).concat('mat_eyes')) model.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name })));
  return model;
}
const load = () => vi.fn(async (url, srgb) => Object.assign(new THREE.Texture(), { url, srgb }));
const wears = (model, name) => model.children.find((m) => m.material.name === name).material;

describe('cutOf', () => {
  it('is the largest cut the limit holds', () => {
    expect(cutOf([8192, 4096], 16384)).toBe(8192);
    expect(cutOf([8192, 4096], 4096)).toBe(4096);
    expect(cutOf([8192, 4096], 1024)).toBe(null);
  });
});

describe('paintPlan', () => {
  it('gives Low and Mid nothing, High the 4096 cuts and a strong card the 8192 ones', () => {
    expect(paintPlan('vader', 'low')).toEqual([]);
    expect(paintPlan('vader', 'mid')).toEqual([]);
    expect(new Set(paintPlan('vader', 'high').map((p) => p.cut))).toEqual(new Set([4096]));
    const ultra = Object.fromEntries(paintPlan('vader', 'ultra', 16384).map((p) => [p.material, p.cut]));
    expect(ultra).toMatchObject({ mat_helmet: 8192, mat_body: 8192, mat_cape: 8192, mat_glove: 4096, mat_innercape: 4096 });
  });
  it('has nothing for a kind without paint', () => {
    expect(paintPlan('luke', 'ultra', 16384)).toEqual([]);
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
    expect(wears(model, 'mat_cape').sheen).toBe(1);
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
    expect(draw('vader', 'high')).toHaveBeenCalledTimes(1);
    expect(draw('vader', 'mid')).not.toHaveBeenCalled();
    expect(draw('luke', 'high')).not.toHaveBeenCalled();
  });
});
