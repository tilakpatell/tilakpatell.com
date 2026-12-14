import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeRenderer } from './fixtures/renderer';
import { device } from '../../../lib/device';
import { createBand } from './index';
import { vantageAt, HEART, BAND_DRIFT } from './place';
import { canSurvey, createSurvey, surveyGain, surveyPlan } from './survey';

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

  it('plans the map’s survey by tier: Astra’s 8192 and the strip on High and Ultra, the 4096 on Mid', () => {
    const r = renderer();
    for (const level of ['high', 'ultra']) {
      expect(surveyPlan(r, false, level, {})).toEqual({ wide: 8192, strip: true });
      expect(surveyPlan(r, false, level, { memory: 8 })).toEqual({ wide: 8192, strip: true });
      // (a browser that reports under 8 GB keeps the smaller all-sky map)
      expect(surveyPlan(r, false, level, { memory: 4 })).toEqual({ wide: 4096, strip: true });
      expect(surveyPlan({ capabilities: { maxTextureSize: 4096 } }, false, level, {})).toEqual({ wide: 4096, strip: false });
    }
    expect(surveyPlan(r, false, 'mid', {})).toEqual({ wide: 4096, strip: false });
    for (const level of [null, 'low']) expect(surveyPlan(r, false, level, {})).toBeNull();
    for (const level of ['mid', 'high', 'ultra']) {
      expect(surveyPlan(r, true, level, {})).toBeNull();
      for (const dev of [{ saveData: true }, { phone: true }, { memory: 2 }]) expect(surveyPlan(r, false, level, dev)).toBeNull();
      expect(surveyPlan({ capabilities: { maxTextureSize: 2048 } }, false, level, {})).toBeNull();
    }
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

  it('gives Mid the 4096 survey in the observer sky, and leaves Low on the baked path without another sampler', () => {
    const spy = vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(() => {});
    const mid = createBand({ renderer: renderer(), level: 'mid' });
    expect(mid.mesh.material.defines.SKY_SURVEY).toBe(1);
    expect(mid.mesh.material.defines.DISC_STEPS).toBe(5);
    mid.bake();
    mid.setVantage(home);
    expect(spy.mock.calls.map((call) => call[0])).toEqual(['/astra/sky/milky-way-4k.webp']);
    mid.dispose();
    const low = createBand({ renderer: renderer(), level: 'low' });
    const m = low.mesh.material;
    expect(m.defines.SKY_SURVEY).toBeUndefined();
    expect(m.defines.SKY_STABLE).toBeUndefined();
    expect(m.uniforms.uSurvey).toBeUndefined();
    low.dispose();
  });
});
