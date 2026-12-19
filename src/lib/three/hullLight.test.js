import { describe, expect, it } from 'vitest';
import { HULL_LIGHT, bakeFits, hullLightFiles } from './hullLight';

const sheet = (o = {}) => ({ version: 1, signature: 'abc123', uv: 1, sizes: [8192, 4096, 2048, 1024], ...o });

describe("the Star Destroyer's baked light: which maps a level draws", () => {
  it('gives each level the one bake at its own size, the same picture smaller', () => {
    expect(hullLightFiles('ultra')).toEqual({ light: '/ship-light/destroyer/hull-light-8192.webp', bent: '/ship-light/destroyer/hull-bent-8192.webp', size: 8192 });
    expect(hullLightFiles('high').size).toBe(4096);
    expect(hullLightFiles('mid').size).toBe(2048);
    expect(hullLightFiles('low').size).toBe(1024);
  });

  it('takes a level it does not know as High', () => {
    expect(hullLightFiles('potato')).toEqual(hullLightFiles('high'));
    expect(hullLightFiles()).toEqual(hullLightFiles('high'));
  });

  it('names its sheet once, beside the maps', () => {
    expect(HULL_LIGHT.sheet).toBe('/ship-light/destroyer/hull-light.json');
  });
});

describe('a bake is used only on the model it was made for', () => {
  it('fits when its signature is the model’s and it is laid on the second UVs at this size', () => {
    expect(bakeFits(sheet(), { signature: 'abc123', size: 4096 })).toBe(true);
    expect(bakeFits({ version: 1, signature: 'abc123', uv: 'TEXCOORD_1', levels: { ultra: { size: 8192 }, high: { size: 4096 } } }, { signature: 'abc123', size: 8192 })).toBe(true);
  });

  it('is refused for another model, another UV channel, a size it lacks or a version it does not know', () => {
    expect(bakeFits(sheet(), { signature: 'zzz', size: 4096 })).toBe(false);
    expect(bakeFits(sheet({ uv: 0 }), { signature: 'abc123', size: 4096 })).toBe(false);
    expect(bakeFits(sheet({ uv: 'TEXCOORD_0' }), { signature: 'abc123', size: 4096 })).toBe(false);
    expect(bakeFits(sheet({ sizes: [8192] }), { signature: 'abc123', size: 4096 })).toBe(false);
    expect(bakeFits({ version: 1, signature: 'abc123', uv: 'TEXCOORD_1', levels: { high: { size: 4096 } } }, { signature: 'abc123', size: 8192 })).toBe(false);
    expect(bakeFits(sheet({ version: 2 }), { signature: 'abc123', size: 4096 })).toBe(false);
  });

  it('is refused with nothing to check it against', () => {
    expect(bakeFits(null, { signature: 'abc123', size: 4096 })).toBe(false);
    expect(bakeFits(sheet(), { signature: null, size: 4096 })).toBe(false);
    expect(bakeFits(sheet({ signature: undefined }), { signature: undefined, size: 4096 })).toBe(false);
  });
});
