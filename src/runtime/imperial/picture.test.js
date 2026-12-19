import { describe, expect, it, vi } from 'vitest';
import { LEVELS } from '../../lib/device';
import * as T from 'three';
import { MSAA_MAX, PICTURE, SHOCK, createPicture, msaaFor, pictureFor, sharpen, shockAt, smaaFor } from './picture';

describe('the tour’s picture, every level', () => {
  it('has the occlusion and the bloom on each level, cheaper going down', () => {
    for (const level of LEVELS) {
      const row = pictureFor(level);
      expect(row.occlusion.samples).toBeGreaterThan(0);
      expect(row.occlusion.share).toBeGreaterThan(0);
      expect(row.bloom).toBeGreaterThan(0);
    }
    const down = [...LEVELS].reverse();
    for (let i = 1; i < down.length; i++) {
      expect(PICTURE[down[i]].occlusion.samples).toBeLessThanOrEqual(PICTURE[down[i - 1]].occlusion.samples);
      expect(PICTURE[down[i]].occlusion.share).toBeLessThanOrEqual(PICTURE[down[i - 1]].occlusion.share);
    }
    expect(pictureFor('nonsense')).toBe(PICTURE.high);
  });
});

describe('a power’s shock in the air', () => {
  it('runs out from nothing and thins as it goes, gone at its life', () => {
    expect(shockAt(0).radius).toBe(0);
    expect(shockAt(SHOCK.life / 2).radius).toBeGreaterThan(0);
    expect(shockAt(SHOCK.life * 0.9).radius).toBeGreaterThan(shockAt(SHOCK.life / 2).radius);
    expect(shockAt(SHOCK.life * 0.9).bend).toBeLessThan(shockAt(SHOCK.life * 0.1).bend);
    expect(shockAt(SHOCK.life)).toEqual({ radius: 0, bend: 0 });
  });
  it('bends no more than its strength allows', () => {
    expect(shockAt(0.01, 0.5).bend).toBeLessThan(shockAt(0.01, 1).bend);
    expect(shockAt(0, 1).bend).toBeLessThanOrEqual(SHOCK.bend);
  });
});

describe('the picture’s edges', () => {
  it('runs SMAA over the finished picture on High and Ultra', () => {
    expect([PICTURE.ultra.smaa, PICTURE.high.smaa]).toEqual([true, true]);
    expect([PICTURE.mid.smaa, PICTURE.low.smaa]).toEqual([false, false]);
  });
  it('filters every map under a room at the anisotropy asked, once a map, and says how many it changed', () => {
    const root = new T.Group();
    const shared = new T.Texture();
    shared.image = { width: 4, height: 4 };
    const normal = new T.Texture();
    const a = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial({ map: shared, normalMap: normal }));
    const b = new T.Mesh(new T.BoxGeometry(), [new T.MeshBasicMaterial({ map: shared }), new T.MeshBasicMaterial()]);
    root.add(a, b);
    const before = shared.version;
    expect(sharpen(root, 16)).toBe(2);
    expect([shared.anisotropy, normal.anisotropy]).toEqual([16, 16]);
    // (a map with its picture is sent again; one still loading is left to its own upload)
    expect(shared.version).toBe(before + 1);
    expect(normal.version).toBe(0);
    expect(sharpen(root, 16)).toBe(0);
    expect(sharpen(null, 16)).toBe(0);
  });
});

// (a renderer as far as the chain reads one while it is made and sized: no drawing under a test)
const fakeRenderer = () => ({
  getPixelRatio: () => 1,
  getSize: (v) => v.set(1, 1),
  toneMapping: T.NoToneMapping,
  toneMappingExposure: 1,
  outputColorSpace: T.SRGBColorSpace,
});
const eye = () => new T.PerspectiveCamera(60, 16 / 9, 0.05, 400);
const beam = (x) => ({ at: [x, 6, 0], size: [1.2, 0.6], drop: 5.5, spread: 1.1, colour: [1, 0.95, 0.9], strength: 0.4 });
const airOf = (n = 2) => ({ beams: Array.from({ length: n }, (_, i) => beam(i * 3)), haze: [0.0105, 0.011, 0.012], sigma: 0.03, reach: 24 });

describe('the picture’s samples', () => {
  it('draws the scene with at most four samples', () => {
    expect(MSAA_MAX).toBe(4);
    expect([0, 1, 2, 4, 8, 16].map(msaaFor)).toEqual([0, 1, 2, 4, 4, 4]);
    expect([undefined, null, 'x', -2, 3.7].map(msaaFor)).toEqual([0, 0, 0, 0, 3]);
  });

  it('runs SMAA only where a level asks for it and the samples leave edges to it', () => {
    expect([0, 2, 4, 8].map((n) => smaaFor(PICTURE.ultra, n))).toEqual([true, true, false, false]);
    expect([0, 2, 4, 8].map((n) => smaaFor(PICTURE.mid, n))).toEqual([false, false, false, false]);
    expect(smaaFor(null, 0)).toBe(false);
  });

  it('is made at the samples it draws with, eight asked for at 4K Ultra drawn with four', () => {
    const p = createPicture(fakeRenderer(), { level: 'ultra', samples: 8 });
    expect(p.effectiveSamples).toBe(4);
    expect(p.composer.renderTarget1.samples).toBe(4);
    expect(p.smaa).toBe(false);
    p.dispose();
  });

  it('drops Ultra’s occlusion to twelve samples, High’s own', () => {
    expect(PICTURE.ultra.occlusion.samples).toBe(12);
    expect(PICTURE.ultra.occlusion).toEqual(PICTURE.high.occlusion);
  });
});

describe('one chain for the visit', () => {
  it('turns one occlusion on each room walked into, aimed at its scene and its eye', () => {
    const p = createPicture(fakeRenderer(), { level: 'high', samples: 4 });
    const a = new T.Scene(), b = new T.Scene();
    const eyeA = eye(), eyeB = new T.PerspectiveCamera(70, 1.5, 0.1, 900);
    p.room(a, eyeA, airOf());
    const occlusion = p.passes.occlusion;
    expect(occlusion.scene).toBe(a);
    p.room(b, eyeB, { ...airOf(), hide: ['hull'] });
    expect(p.passes.occlusion).toBe(occlusion);
    expect(occlusion.scene).toBe(b);
    expect(occlusion.camera).toBe(eyeB);
    expect(occlusion.hide).toEqual(['hull']);
    expect(occlusion.depthRenderMaterial.uniforms.cameraNear.value).toBe(0.1);
    expect(occlusion.depthRenderMaterial.uniforms.cameraFar.value).toBe(900);
    p.dispose();
  });

  it('keeps each room’s air with its scene, its motes hidden while another room is drawn', () => {
    const p = createPicture(fakeRenderer(), { level: 'high' });
    const a = new T.Scene(), b = new T.Scene();
    const airA = airOf(), airB = airOf(3);
    p.room(a, eye(), airA);
    const { air, motes } = p.passes;
    expect(motes.parent).toBe(a);
    expect(p.composer.passes).toContain(air);
    p.room(b, eye(), airB);
    expect(p.passes.air).not.toBe(air);
    expect(p.composer.passes).not.toContain(air);
    expect(motes.visible).toBe(false);
    // (back in the first room: the same air and motes, nothing made again)
    p.room(a, eye(), airA);
    expect(p.passes.air).toBe(air);
    expect(p.passes.motes).toBe(motes);
    expect(motes.visible).toBe(true);
    p.dispose();
  });

  it('makes a room’s air again only when its spec is another', () => {
    const p = createPicture(fakeRenderer(), { level: 'high' });
    const a = new T.Scene();
    p.room(a, eye(), airOf());
    const { air } = p.passes;
    const dispose = vi.spyOn(air, 'dispose');
    p.room(a, eye(), airOf(4));
    expect(p.passes.air).not.toBe(air);
    expect(dispose).toHaveBeenCalledTimes(1);
    p.dispose();
  });

  it('frees a room let go, and leaves nothing of the chain aimed at its scene', () => {
    const p = createPicture(fakeRenderer(), { level: 'high' });
    const a = new T.Scene(), b = new T.Scene();
    p.room(a, eye(), airOf());
    const { air, motes, occlusion } = p.passes;
    const dispose = vi.spyOn(air, 'dispose');
    p.forget(a);
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(motes.parent).toBe(null);
    expect(occlusion.scene).not.toBe(a);
    expect(p.composer.passes[0].scene).not.toBe(a);
    expect(p.passes.air).toBe(null);
    // (a room never drawn: nothing to free)
    expect(() => p.forget(b)).not.toThrow();
    p.dispose();
  });

  it('sizes the chain again only when the frame’s size or sharpness has changed', () => {
    const p = createPicture(fakeRenderer(), { level: 'high' });
    // (three's composer sizes itself again inside its setPixelRatio: a sizing is counted by its ratio)
    const setRatio = vi.spyOn(p.composer, 'setPixelRatio');
    const a = new T.Scene(), b = new T.Scene();
    const airA = airOf(), airB = airOf(3);
    p.setSize(3840, 2160, 1);
    expect(setRatio).toHaveBeenCalledTimes(1);
    p.setSize(3840, 2160, 1);
    p.room(a, eye(), airA);
    const occlusionSize = vi.spyOn(p.passes.occlusion, 'setSize');
    const airSize = vi.spyOn(p.passes.air, 'setSize');
    p.room(b, eye(), airB);
    p.room(a, eye(), airA);
    expect(setRatio).toHaveBeenCalledTimes(1);
    expect(occlusionSize).not.toHaveBeenCalled();
    expect(airSize).not.toHaveBeenCalled();
    p.setSize(2560, 1440, 1);
    expect(setRatio).toHaveBeenCalledTimes(2);
    p.setSize(2560, 1440, 1.5);
    expect(setRatio).toHaveBeenCalledTimes(3);
    // (a room's air put back into a chain sized while it was out of it: sized as it is put back, once)
    airSize.mockClear();
    p.room(b, eye(), airB);
    p.setSize(1920, 1080, 1);
    expect(airSize).not.toHaveBeenCalled();
    p.room(a, eye(), airA);
    expect(airSize).toHaveBeenCalledTimes(1);
    expect(airSize).toHaveBeenLastCalledWith(1920, 1080);
    p.dispose();
  });
});
