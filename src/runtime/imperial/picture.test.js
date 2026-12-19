import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../lib/device';
import * as T from 'three';
import { PICTURE, SHOCK, pictureFor, sharpen, shockAt } from './picture';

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
