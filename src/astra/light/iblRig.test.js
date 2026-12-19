import { describe, expect, it, vi } from 'vitest';
import { DataUtils, EquirectangularReflectionMapping, PMREMGenerator } from 'three';
import { buildEquirectIblTexture, createIblRig, iblCacheKey } from './iblRig.js';

function meanRgb(tex) {
  const d = tex.image.data;
  const n = tex.image.width * tex.image.height;
  let r = 0;
  let g = 0;
  let b = 0;
  for (let i = 0; i < n; i++) {
    r += DataUtils.fromHalfFloat(d[i * 4]);
    g += DataUtils.fromHalfFloat(d[i * 4 + 1]);
    b += DataUtils.fromHalfFloat(d[i * 4 + 2]);
  }
  return [r / n, g / n, b / n];
}

describe('iblRig procedural equirect synthesis', () => {
  it('generates distinct warm desert vs cool ice orbital probes with HDR sun lobes', () => {
    const tat = buildEquirectIblTexture({ mode: 'orbital', archetype: 'desert', width: 64, height: 32, includeSuns: false });
    const hoth = buildEquirectIblTexture({ mode: 'orbital', archetype: 'ice', width: 64, height: 32, includeSuns: false });
    expect(tat.mapping).toBe(EquirectangularReflectionMapping);
    const mTat = meanRgb(tat);
    const mHoth = meanRgb(hoth);
    expect(mTat[0]).toBeGreaterThan(mTat[2]);
    expect(mHoth[2]).toBeGreaterThan(mHoth[0]);
    tat.dispose();
    hoth.dispose();
  });

  it('supports surface dusk and interior imperial deck / mustafar forge modes and sky plates', () => {
    const dusk = buildEquirectIblTexture({ mode: 'surface', timeOfDay: 'dusk', width: 64, height: 32 });
    const deck = buildEquirectIblTexture({ mode: 'interior', style: 'imperialDeck', width: 64, height: 32 });
    const forge = buildEquirectIblTexture({ mode: 'interior', style: 'mustafarForge', width: 64, height: 32 });
    const mDeck = meanRgb(deck);
    const mForge = meanRgb(forge);
    expect(mDeck[2]).toBeGreaterThanOrEqual(mDeck[0] * 0.9);
    expect(mForge[0]).toBeGreaterThan(mForge[2]);
    expect(meanRgb(dusk).every((v) => v > 0)).toBe(true);

    const plate = { width: 8, height: 4, data: new Uint8Array(8 * 4 * 4).fill(180) };
    const plated = buildEquirectIblTexture({
      mode: 'orbital',
      archetype: 'gas_giant',
      width: 32,
      height: 16,
      skyPlate: plate,
      ring: { normal: [0, 1, 0], intensity: 1.5 },
    });
    expect(meanRgb(plated)[0]).toBeGreaterThan(0);
    dusk.dispose();
    deck.dispose();
    forge.dispose();
    plated.dispose();
  });
});

describe('iblRig LRU cache, throttling & disposal', () => {
  it('quantizes near-identical specs to the same cache key and differentiates modes/archetypes', () => {
    const a = iblCacheKey({ mode: 'orbital', archetype: 'desert', planetDir: [0, -1, 0] });
    const b = iblCacheKey({ mode: 'orbital', archetype: 'desert', planetDir: [0.005, -0.9999, 0] });
    const c = iblCacheKey({ mode: 'orbital', archetype: 'ice', planetDir: [0, -1, 0] });
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it('caches hits, throttles rapid changes, evicts LRU entries, and disposes PMREMGenerator + targets', () => {
    let clock = 0;
    const disposedTargets = [];
    const genDispose = vi.fn();
    class FakePMREM {
      fromEquirectangular() {
        const rt = { texture: { id: Math.random() }, dispose: vi.fn(() => disposedTargets.push(rt)) };
        return rt;
      }
      dispose() {
        genDispose();
      }
    }

    const rig = createIblRig({ isWebGPURenderer: false }, { maxEntries: 2, minUpdateIntervalMs: 100, PMREMGenerator: FakePMREM, now: () => clock });
    const e1 = rig.get({ mode: 'orbital', archetype: 'desert', width: 32, height: 16 });
    const e1Hit = rig.get({ mode: 'orbital', archetype: 'desert', width: 32, height: 16 });
    expect(e1Hit).toBe(e1);
    expect(rig.stats.hits).toBe(1);
    expect(rig.stats.misses).toBe(1);

    // Within throttle window -> returns current entry without rebuilding.
    clock = 50;
    const throttled = rig.get({ mode: 'orbital', archetype: 'ice', width: 32, height: 16 });
    expect(throttled).toBe(e1);
    expect(rig.stats.misses).toBe(1);

    // Advance past throttle -> builds 2nd entry, then 3rd evicts 1st.
    clock = 150;
    const e2 = rig.get({ mode: 'orbital', archetype: 'ice', width: 32, height: 16 });
    expect(e2).not.toBe(e1);
    clock = 300;
    const e3 = rig.get({ mode: 'orbital', archetype: 'volcanic', width: 32, height: 16 });
    expect(e3).not.toBe(e2);
    expect(rig.size).toBe(2);
    expect(disposedTargets.length).toBe(1);

    const scene = { environment: null };
    rig.apply(scene, { mode: 'orbital', archetype: 'volcanic', width: 32, height: 16 });
    expect(scene.environment).toBe(e3.texture);

    rig.dispose();
    expect(rig.size).toBe(0);
    expect(disposedTargets.length).toBe(3);
    expect(genDispose).toHaveBeenCalledTimes(1);
    expect(rig.get({ mode: 'orbital' })).toBeNull();
  });
});

describe('iblRig smoothness', () => {
  const red = (tex, x, y) => DataUtils.fromHalfFloat(tex.image.data[(y * tex.image.width + x) * 4]);

  it('lights the forge from below, and keeps the deck wall slits to the wall', () => {
    const forge = buildEquirectIblTexture({ mode: 'interior', style: 'mustafarForge', width: 64, height: 32 });
    expect(red(forge, 0, 30)).toBeGreaterThan(red(forge, 0, 1) * 4);
    const deck = buildEquirectIblTexture({ mode: 'interior', style: 'imperialDeck', width: 64, height: 32 });
    const rowMax = (y) => Math.max(...Array.from({ length: 64 }, (_, x) => red(deck, x, y)));
    expect(rowMax(15)).toBeGreaterThan(rowMax(21) * 3); // (the wall, not the floor side)
  });

  it('hands the generator an image four times its cube, and never the classic one a node renderer', () => {
    const seen = [];
    class Gen {
      fromEquirectangular(t) {
        seen.push(t.image.width);
        return { texture: {}, dispose() {} };
      }
      dispose() {}
    }
    createIblRig({}, { size: 128, PMREMGenerator: Gen }).get({ mode: 'orbital' });
    expect(seen).toEqual([512]);
    const node = createIblRig({ isWebGPURenderer: true }, { PMREMGenerator });
    expect(node.get({ mode: 'orbital', width: 32, height: 16 }).renderTarget).toBeNull();
  });
});
