import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeRenderer } from './fixtures/renderer';
import { device } from '../../../lib/device';
import { createBand } from './index';
import { vantageAt, HEART, BAND_DRIFT } from './place';
import { STAR_WIDTH, canSurvey, createSurvey, surveyGain, surveyPlan } from './survey';
import { lookFrag } from './shaders';

vi.mock('../../../lib/device', () => ({ device: vi.fn(() => ({})), budget: () => ({ aniso: 8 }) }));
vi.mock('../../../lib/three/renderer', () => ({ precompile: vi.fn() }));
afterEach(() => vi.restoreAllMocks());

const home = vantageAt([0, 0, 0]);
const renderer = () => ({ ...fakeRenderer(), capabilities: { maxTextureSize: 8192, getMaxAnisotropy: () => 4 } });

describe('Astra’s Galactic survey', () => {
  it('keeps the smaller skies, data saver, phones and small texture limits free of the atlas', () => {
    const r = renderer();
    for (const level of [null, 'low', 'mid']) expect(canSurvey(r, false, level, {})).toBe(false);
    for (const level of ['high', 'ultra']) {
      expect(canSurvey(r, false, level, {})).toBe(true);
      expect(canSurvey(r, true, level, {})).toBe(false);
      for (const dev of [{ saveData: true }, { phone: true }, { memory: 2 }]) expect(canSurvey(r, false, level, dev)).toBe(false);
      expect(canSurvey({ capabilities: { maxTextureSize: 2048 } }, false, level, {})).toBe(false);
    }
  });

  it('plans the map’s survey by tier: Astra’s 8192 and the strip on High and Ultra, the 4096 on Mid, 2048 on Low', () => {
    const r = renderer();
    for (const level of ['high', 'ultra']) {
      expect(surveyPlan(r, false, level, {})).toEqual({ wide: 8192, strip: true });
      expect(surveyPlan(r, false, level, { memory: 8 })).toEqual({ wide: 8192, strip: true });
      // (a browser that reports under 8 GB keeps the smaller all-sky map)
      expect(surveyPlan(r, false, level, { memory: 4 })).toEqual({ wide: 4096, strip: true });
      expect(surveyPlan({ capabilities: { maxTextureSize: 4096 } }, false, level, {})).toEqual({ wide: 4096, strip: false });
    }
    expect(surveyPlan(r, false, 'mid', {})).toEqual({ wide: 4096, strip: false });
    // (Low, a small screen, a browser that reports under 4 GB and a card under 4096 draw the same sky from a 2048 map)
    const fitted = { wide: 4096, strip: false, fit: 2048 };
    expect(surveyPlan(r, false, 'low', {})).toEqual(fitted);
    for (const level of ['low', 'mid', 'high', 'ultra']) {
      expect(surveyPlan(r, true, level, {})).toEqual(fitted);
      expect(surveyPlan(r, false, level, { memory: 2 })).toEqual(fitted);
      expect(surveyPlan({ capabilities: { maxTextureSize: 2048 } }, false, level, {})).toEqual(fitted);
      // (none with data saver, which the visitor asked for, on a phone or a card under 2048)
      for (const dev of [{ saveData: true }, { phone: true }]) expect(surveyPlan(r, false, level, dev)).toBeNull();
      expect(surveyPlan({ capabilities: { maxTextureSize: 1024 } }, false, level, {})).toBeNull();
    }
    expect(surveyPlan(r, false, null, {})).toBeNull();
  });

  it('uses a 4K survey alone when the atlas cannot fit on the card', () => {
    const spy = vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(() => {});
    const r = renderer();
    r.capabilities.maxTextureSize = 4096;
    const band = createBand({ renderer: r, level: 'high' });
    band.bake();
    band.setVantage(home);
    expect(spy.mock.calls.map(call => call[0])).toEqual(['/astra/sky/milky-way-4k.webp']);
    band.dispose();
  });

  it('loads the 8K sky on Ultra when RAM is unreported and tries 4K once if the image is missing', () => {
    const spy = vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(() => {});
    const band = createBand({ renderer: renderer(), level: 'ultra' });
    band.bake();
    band.setVantage(home);
    expect(spy.mock.calls[1][0]).toBe('/astra/sky/milky-way-8k.webp');
    spy.mock.calls[1][3]();
    expect(spy.mock.calls[2][0]).toBe('/astra/sky/milky-way-4k.webp');
    const fallback = new THREE.Texture({ width: 4096, height: 2048 });
    spy.mock.calls[2][1](fallback);
    expect(band.mesh.material.uniforms.uAllSky.value).toBe(fallback);
    band.dispose();
  });

  it('keeps the 4K plate at Ultra if the device reports limited memory', () => {
    device.mockReturnValue({ memory: 4 });
    const spy = vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(() => {});
    const band = createBand({ renderer: renderer(), level: 'ultra' });
    band.bake();
    band.setVantage(home);
    expect(spy.mock.calls[1][0]).toBe('/astra/sky/milky-way-4k.webp');
    band.dispose();
    device.mockReset();
  });

  it('falls back from the 8K map to the 4K one on High too, when a proxy hands back another size', () => {
    const spy = vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(() => {});
    const band = createBand({ renderer: renderer(), level: 'high' });
    band.bake();
    band.setVantage(home);
    const wide = spy.mock.calls.find((call) => call[0] === '/astra/sky/milky-way-8k.webp');
    const shrunk = new THREE.Texture({ width: 4096, height: 2048 });
    const freed = vi.spyOn(shrunk, 'dispose');
    wide[1](shrunk);
    expect(freed).toHaveBeenCalledOnce();
    expect(spy.mock.calls.at(-1)[0]).toBe('/astra/sky/milky-way-4k.webp');
    const plain = new THREE.Texture({ width: 4096, height: 2048 });
    spy.mock.calls.at(-1)[1](plain);
    expect(band.mesh.material.uniforms.uAllSky.value).toBe(plain);
    band.dispose();
  });

  it('counts a browser that does not report its memory as roomy, on a landing’s own tier too', () => {
    const spy = vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(() => {});
    // (the map’s plan, and a landing, which hands createSurvey its tier: device() here reports no memory)
    expect(surveyPlan(renderer(), false, 'ultra', { memory: null }).wide).toBe(8192);
    const landing = createSurvey(renderer(), 'ultra');
    landing.update(home);
    expect(spy.mock.calls.map((call) => call[0])).toContain('/astra/sky/milky-way-8k.webp');
    landing.dispose();
    spy.mockClear();
    const high = createSurvey(renderer(), 'high');
    high.update(home);
    expect(spy.mock.calls.map((call) => call[0])).toEqual(['/astra/galactic16.webp', '/astra/sky/milky-way-4k.webp']);
    high.dispose();
  });

  it('yields to the model on the journey to the heart and stays out of other galaxies', () => {
    expect(surveyGain(home)).toBe(1);
    expect(surveyGain(vantageAt(HEART))).toBe(0);
    expect(surveyGain({ ...home, galaxy: 'elsewhere' })).toBe(0);
    expect(surveyGain({ ...home, band: 0 })).toBe(0);
    let previous = 1;
    for (let i = 0; i <= 200; i++) {
      const gain = surveyGain(vantageAt([BAND_DRIFT * i / 200, 0, 0]));
      expect(gain).toBeLessThanOrEqual(previous);
      expect(previous - gain).toBeLessThan(.04);
      previous = gain;
    }
    expect(previous).toBe(0);
  });

  it('waits until a home sky is drawn, then loads once and releases its mip chain', () => {
    const spy = vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(() => {});
    const band = createBand({ renderer: renderer(), level: 'high' });
    const { uniforms: u, defines } = band.mesh.material;
    expect(defines.SKY_SURVEY).toBe(1);
    band.setVantage(home);
    band.bake();
    band.setVantage(vantageAt(HEART));
    expect(spy).not.toHaveBeenCalled();
    band.setVantage(home);
    band.setVantage(home);
    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy.mock.calls[0][0]).toBe('/astra/galactic16.webp');
    expect(spy.mock.calls[1][0]).toBe('/astra/sky/milky-way-8k.webp');
    const texture = new THREE.Texture({ width: 8192, height: 5504 });
    const dispose = vi.spyOn(texture, 'dispose');
    const clock = vi.spyOn(performance, 'now').mockReturnValue(200);
    spy.mock.calls[0][1](texture);
    const base = new THREE.Texture({ width: 8192, height: 4096 });
    const freeBase = vi.spyOn(base, 'dispose');
    spy.mock.calls[1][1](base);
    expect(u.uAllSky.value).toBe(base);
    expect(base.wrapS).toBe(THREE.RepeatWrapping);
    expect(base.wrapT).toBe(THREE.ClampToEdgeWrapping);
    expect(u.uSurvey.value).toBe(texture);
    expect(texture.minFilter).toBe(THREE.LinearMipmapLinearFilter);
    expect(texture.wrapS).toBe(THREE.ClampToEdgeWrapping);
    expect(texture.anisotropy).toBe(4);
    clock.mockReturnValue(2200);
    band.setVantage(home);
    expect(u.uSurveyGain.value).toBe(1);
    expect(u.uAllSkyGain.value).toBe(1);
    band.setVantage(vantageAt(HEART));
    expect(u.uSurveyGain.value).toBe(0);
    expect(u.uAllSkyGain.value).toBe(0);
    band.dispose();
    expect(dispose).toHaveBeenCalledOnce();
    expect(freeBase).toHaveBeenCalledOnce();
  });

  it('never binds a late texture to a discarded sky', () => {
    const spy = vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(() => {});
    const band = createBand({ renderer: renderer(), level: 'ultra' });
    band.bake();
    band.setVantage(home);
    band.dispose();
    const t = new THREE.Texture({ width: 8192, height: 5504 });
    const dispose = vi.spyOn(t, 'dispose');
    spy.mock.calls[0][1](t);
    expect(dispose).toHaveBeenCalledOnce();
    expect(band.mesh.material.uniforms.uSurvey.value).toBeNull();
  });

  it('retains the model if a proxy substitutes a resized image', () => {
    const spy = vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(() => {});
    const band = createBand({ renderer: renderer(), level: 'high' });
    band.bake();
    band.setVantage(home);
    const t = new THREE.Texture({ width: 2048, height: 1376 });
    const dispose = vi.spyOn(t, 'dispose');
    spy.mock.calls[0][1](t);
    band.setVantage(home);
    const u = band.mesh.material.uniforms;
    expect([u.uLit.value, u.uSurvey.value, u.uSurveyGain.value]).toEqual([1, null, 0]);
    expect(dispose).toHaveBeenCalledOnce();
    band.dispose();
  });

  it('gives every level and a small screen the observer sky with the survey, only its samples and its plate smaller', () => {
    const spy = vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(() => {});
    for (const [opts, steps] of [[{ level: 'mid' }, 5], [{ level: 'low' }, 3], [{ level: 'high', small: true }, 3], [{ level: 'low', small: true }, 3]]) {
      spy.mockClear();
      const band = createBand({ renderer: renderer(), ...opts });
      expect(band.live).toBe(true);
      expect(band.mesh.material.defines.SKY_SURVEY).toBe(1);
      expect(band.mesh.material.defines.DISC_STEPS).toBe(steps);
      band.bake();
      band.setVantage(home);
      expect(spy.mock.calls.map((call) => call[0])).toEqual(['/astra/sky/milky-way-4k.webp']);
      band.dispose();
    }
    // (the baked sky is for a caller with no level alone: a test, a tool)
    const bare = createBand({ renderer: renderer() });
    expect(bare.live).toBeUndefined();
    expect(bare.mesh.material.defines.SKY_SURVEY).toBeUndefined();
    bare.dispose();
  });

  it('draws Low’s survey down to 2048 once, and lets the full image go', () => {
    const spy = vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(() => {});
    const drawImage = vi.fn();
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage }) }) });
    const band = createBand({ renderer: renderer(), level: 'low' });
    band.bake();
    band.setVantage(home);
    const full = new THREE.Texture({ width: 4096, height: 2048 });
    const freed = vi.spyOn(full, 'dispose');
    spy.mock.calls[0][1](full);
    const drawn = band.mesh.material.uniforms.uAllSky.value;
    expect(drawn).not.toBe(full);
    expect([drawn.image.width, drawn.image.height]).toEqual([2048, 1024]);
    expect(drawImage).toHaveBeenCalledWith(full.image, 0, 0, 2048, 1024);
    expect(freed).toHaveBeenCalledOnce();
    expect(drawn.wrapS).toBe(THREE.RepeatWrapping);
    band.dispose();
    vi.unstubAllGlobals();
  });

  it('hands the baked sky its unresolved stars’ width, a number in its shader', () => {
    // (a name the shader imports and this file forgot to export reads as "undefined" in the GLSL and the map never comes up)
    expect(STAR_WIDTH).toBe(0.98);
    const frag = typeof lookFrag === 'function' ? lookFrag({}) : String(lookFrag);
    expect(frag).toContain('footprint * 0.98');
    expect(frag).not.toContain('undefined');
  });

  it('fetches plates through assetPool at priority 2 and decodes via createImageBitmap in browsers', async () => {
    const { useAssetPool } = await import('../../../lib/assetLoad');
    const calls = [];
    useAssetPool({
      fetch: vi.fn((url, opts) => {
        calls.push({ url, priority: opts?.priority });
        return Promise.resolve(new ArrayBuffer(8));
      }),
    });
    const closed = vi.fn();
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 4096, height: 2048, close: closed })));
    try {
      const band = createBand({ renderer: renderer(), level: 'mid' });
      await band.ahead();
      expect(calls).toEqual([{ url: '/astra/sky/milky-way-4k.webp', priority: 2 }]);
      expect(band.mesh.material.uniforms.uAllSky.value?.isTexture).toBe(true);
      expect(band.mesh.material.uniforms.uAllSky.value.flipY).toBe(false);
      expect(band.mesh.material.uniforms.uAllSky.value.version).toBeGreaterThan(0);
      band.dispose();
      expect(closed).toHaveBeenCalledOnce();

      const { createGalaxyTurbulence } = await import('./galaxyVolume');
      const turb = createGalaxyTurbulence();
      await turb.load();
      expect(turb.uniform.value?.isTexture).toBe(true);
      expect(turb.uniform.value.flipY).toBe(false);
      expect(turb.uniform.value.version).toBeGreaterThan(0);
      turb.dispose();
    } finally {
      useAssetPool(null);
      vi.unstubAllGlobals();
    }
  });
});
