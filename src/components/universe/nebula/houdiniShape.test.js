import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { BRICK_TUNE } from './brick.js';
import { createHoudiniShape, houdiniMember, shapeShare, shapeSize, shapeTier, shapeTune } from './houdiniShape.js';

describe('houdiniMember', () => {
  it('reads a member from the preview switch, and nothing else', () => {
    expect(houdiniMember('?houdini=pillars-1')).toBe('pillars-1');
    expect(houdiniMember('?quality=ultra&houdini=walls-12')).toBe('walls-12');
    expect(houdiniMember('')).toBeNull();
    expect(houdiniMember('?houdini=../../etc')).toBeNull();
    expect(houdiniMember('?houdini=pillars')).toBeNull();
  });

  it('takes every family a bake can be', () => {
    for (const family of ['pillars', 'walls', 'shells', 'globules']) expect(houdiniMember(`?houdini=${family}-3`)).toBe(`${family}-3`);
    expect(houdiniMember('?houdini=rings-3')).toBeNull();
  });
});

describe('shapeTune', () => {
  it('prefers the bake’s own look, and falls back to the brick’s', () => {
    expect(shapeTune({ tune: [300, 150, 2, 1.6] })).toEqual([300, 150, 2, 1.6]);
    expect(shapeTune({})).toBe(BRICK_TUNE);
    expect(shapeTune(null)).toBe(BRICK_TUNE);
    expect(shapeTune({ tune: [1, 2, 3] })).toBe(BRICK_TUNE);
    expect(shapeTune({ tune: [1, 2, '3', 4] })).toBe(BRICK_TUNE);
    expect(shapeTune({ tune: [1, 2, NaN, 4] })).toBe(BRICK_TUNE);
  });
});

describe('shapeTier', () => {
  const ultra = () => 'ultra';
  it('draws the brick at Ultra on an Ultra page, whose tier is High', () => {
    expect(shapeTier('pillars-4', 'high', ultra)).toBe('ultra');
    expect(shapeTier('pillars-4', 'high', () => 'high')).toBe('high');
    expect(shapeTier('pillars-4', 'mid', ultra)).toBe('mid');
  });
  it('changes nothing with the switch off', () => {
    const detail = vi.fn(ultra);
    expect(shapeTier(null, 'high', detail)).toBe('high');
    expect(detail).not.toHaveBeenCalled();
  });
  it('gives the brick Ultra’s slot and size there', () => {
    const tier = shapeTier('pillars-4', 'high', ultra);
    expect(shapeShare(1, tier, 0.37)).toBe(1);
    expect(shapeShare(0, tier, 0.37)).toBe(0.37);
    expect(shapeSize(tier)).toBe(384);
  });
});

describe('shapeSize', () => {
  it('is the same form on every level, smaller on the lighter ones', () => {
    expect([shapeSize('low'), shapeSize('mid'), shapeSize('high'), shapeSize('ultra')]).toEqual([64, 128, 256, 384]);
    expect(shapeSize('unknown')).toBe(128);
  });
});

describe('createHoudiniShape', () => {
  const meta = { layout: { star: [0, 2, 0] }, tiers: [{ size: 256, gasMax: 0.9, dustMax: 1.2 }, { size: 128, gasMax: 0.8, dustMax: 1.1 }] };

  it('loads the level’s cube once, then binds it with its scales', async () => {
    const made = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1);
    const load = vi.fn(() => ({ promise: Promise.resolve(made), cancel: vi.fn() }));
    const shape = createHoudiniShape('pillars-1', 'ultra', { load, fetchJson: async () => meta });
    expect(shape.uniforms.uShapeReady.value).toBe(0);
    await shape.load();
    expect(shape.load()).toBeNull();
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith('/houdini-space/pillars-1/atlas-256.webp', 256);
    expect(shape.uniforms.uShape.value).toBe(made);
    expect(shape.uniforms.uShapeStar.value.toArray()).toEqual([0, 1, 0]);
    expect(shape.uniforms.uShapeTune.value.toArray()).toEqual([...BRICK_TUNE]);
    expect(shape.uniforms.uShapeReady.value).toBe(1);
    shape.dispose();
    expect(shape.uniforms.uShapeReady.value).toBe(0);
  });

  it('takes the look a bake carries', async () => {
    const made = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1);
    const load = vi.fn(() => ({ promise: Promise.resolve(made), cancel: vi.fn() }));
    const shape = createHoudiniShape('walls-2', 'mid', { load, fetchJson: async () => ({ ...meta, tune: [300, 150, 2, 1.6] }) });
    await shape.load();
    expect(load).toHaveBeenCalledWith('/houdini-space/walls-2/atlas-128.webp', 128);
    expect(shape.uniforms.uShapeTune.value.toArray()).toEqual([300, 150, 2, 1.6]);
  });

  it('stays off with no member, and when the bake is missing', async () => {
    const load = vi.fn();
    expect(createHoudiniShape(null, 'high', { load }).load()).toBeNull();
    const missing = createHoudiniShape('walls-1', 'low', { load, fetchJson: async () => meta });
    await missing.load();
    expect(load).not.toHaveBeenCalled();
    expect(missing.uniforms.uShapeReady.value).toBe(0);
  });
});
