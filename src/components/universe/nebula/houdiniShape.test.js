import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { BRICK_TUNE } from './brick.js';
import { CLOUD_FRAG, CLOUD_VERT } from './shaders.js';
import { BRICK_MARCH, SHAPE_MARCHES, shapeGlsl } from './houdiniShapeMarch.js';
import { NO_BRICKS, SHAPE_MOST, brickOf, createHoudiniShape, createHoudiniShapes, houdiniBricks, marchOf, shapeDefines, shapeShare, shapeSize, shapeTier, shapeTune } from './houdiniShape.js';

describe('houdiniBricks', () => {
  it('reads a bare member as every nursery’s, and nothing else', () => {
    expect(houdiniBricks('?houdini=pillars-1')).toEqual({ members: ['pillars-1'], every: 0, byCloud: new Map() });
    expect(houdiniBricks('?quality=ultra&houdini=walls-12').members).toEqual(['walls-12']);
    for (const off of ['', '?houdini=', '?houdini=../../etc', '?houdini=pillars', '?houdini=rings-3']) expect(houdiniBricks(off)).toEqual({ members: [], every: -1, byCloud: new Map() });
  });

  it('takes every family a bake can be', () => {
    for (const family of ['pillars', 'walls', 'shells', 'globules']) expect(houdiniBricks(`?houdini=${family}-3`).members).toEqual([`${family}-3`]);
  });

  it('gives a named cloud, hand-made or generated, a member of its own', () => {
    const b = houdiniBricks('?houdini=pillars-4@cradle,shells-2@-3:7:w1,pillars-4@veil');
    expect(b.members).toEqual(['pillars-4', 'shells-2']);
    expect(b.every).toBe(-1);
    expect([...b.byCloud]).toEqual([['cradle', 0], ['-3:7:w1', 1], ['veil', 0]]);
  });

  it('mixes the two, keeps the first word for a cloud, and skips what it cannot read', () => {
    const b = houdiniBricks(`?houdini=${encodeURIComponent('walls-2,pillars-1@cradle,pillars-1@cradle,globules-1@cradle,bad-1@veil,shells-1@a b,pillars-9@,pillars-3')}`);
    expect(b.members).toEqual(['walls-2', 'pillars-1']);
    expect(b.every).toBe(0);
    expect([...b.byCloud]).toEqual([['cradle', 1]]);
  });

  it(`holds to ${SHAPE_MOST} members at once`, () => {
    const b = houdiniBricks(`?houdini=${['pillars-1@a', 'pillars-2@b', 'pillars-3@c', 'pillars-4@d', 'pillars-5@e', 'pillars-2@f'].join(',')}`);
    expect(b.members).toEqual(['pillars-1', 'pillars-2', 'pillars-3', 'pillars-4']);
    expect([...b.byCloud]).toEqual([['a', 0], ['b', 1], ['c', 2], ['d', 3], ['f', 1]]);
  });
});

describe('brickOf', () => {
  const b = houdiniBricks('?houdini=walls-2,pillars-1@cradle,shells-1@x:1:w0');
  it('gives a named cloud its own, whatever its form, and every other nursery the bare member', () => {
    expect(brickOf(b, 'cradle', true)).toBe(1);
    expect(brickOf(b, 'x:1:w0', false)).toBe(2);
    expect(brickOf(b, 'somewhere', true)).toBe(0);
    expect(brickOf(b, 'somewhere', false)).toBe(-1);
  });
  it('gives nothing with the switch off', () => {
    expect(brickOf(NO_BRICKS, 'cradle', true)).toBe(-1);
    expect(brickOf(houdiniBricks('?houdini=pillars-1@cradle'), 'veil', true)).toBe(-1);
  });
});

describe('the marches', () => {
  it('gives every family a march, brick.js’s today', () => {
    for (const family of Object.keys(SHAPE_MARCHES)) expect(SHAPE_MARCHES[family]).toBe(BRICK_MARCH);
    expect(marchOf('globules-12')).toBe(BRICK_MARCH);
  });

  it('compiles nothing with the switch off', () => {
    expect(shapeDefines(NO_BRICKS, 'ultra')).toEqual({});
  });

  it('names each brick’s march for the shader', () => {
    expect(shapeDefines(houdiniBricks('?houdini=pillars-1,walls-2@cradle'), 'ultra')).toEqual({
      NEB_SHAPE: 8,
      NEB_SHAPE_AT0: 'nebBrickAt', NEB_SHAPE_NEAR0: 'nebBrickNear', NEB_SHAPE_HAZE0: 'nebBrickHaze',
      NEB_SHAPE_AT1: 'nebBrickAt', NEB_SHAPE_NEAR1: 'nebBrickNear', NEB_SHAPE_HAZE1: 'nebBrickHaze',
    });
    expect(shapeDefines(houdiniBricks('?houdini=pillars-1'), 'low').NEB_SHAPE).toBe(3);
  });

  it('leaves room for a family with a march of its own', () => {
    const own = { at: 'nebShellAt', near: 'nebShellNear', haze: 'nebShellHaze', glsl: 'bool nebShellNear(highp sampler3D shape, vec3 q) { return true; }', steps: { mid: 2 } };
    const glsl = shapeGlsl({ pillars: BRICK_MARCH, shells: own }, 2);
    expect(glsl).toContain('bool nebBrickNear(');
    expect(glsl).toContain('bool nebShellNear(');
    expect(glsl.match(/bool nebBrickNear\(/g)).toHaveLength(1);
    expect(glsl).toContain('NEB_SHAPE_AT1(uShape1, uShapeStar1, uShapeTune1, q,');
    expect(glsl).toContain('NEB_SHAPE_HAZE1(uShape1, uShapeStar1, uShapeTune1, q,');
    expect(glsl).not.toContain('uShape2');
  });

  it('is behind NEB_SHAPE in both stages', () => {
    const vert = CLOUD_VERT.replace(/#ifdef NEB_SHAPE\n[\s\S]*?#endif\n/g, '');
    expect(vert).not.toMatch(/aBrick|vBrick/);
    expect(CLOUD_FRAG).toContain('nebShapeAt(brick,');
    expect(CLOUD_FRAG).not.toMatch(/uShapeReady\b|uShapeTune\.w/);
  });
});

describe('createHoudiniShapes', () => {
  it('names each brick’s uniforms by its number, and loads each once', async () => {
    const made = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1);
    const load = vi.fn(() => ({ promise: Promise.resolve(made), cancel: vi.fn() }));
    const meta = { layout: { star: [1, 0, 0] }, tiers: [{ size: 128 }] };
    const shapes = createHoudiniShapes(houdiniBricks('?houdini=pillars-1,walls-2@cradle'), 'mid', { load, fetchJson: async () => meta });
    expect(Object.keys(shapes.uniforms).sort()).toEqual(['uShape0', 'uShape1', 'uShapeReady0', 'uShapeReady1', 'uShapeStar0', 'uShapeStar1', 'uShapeTune0', 'uShapeTune1']);
    expect(shapes.ready(1)).toBe(false);
    await shapes.load(1);
    expect(shapes.load(1)).toBeNull();
    expect(shapes.load(7)).toBeNull();
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith('/houdini-space/walls-2/atlas-128.webp', 128);
    expect(shapes.ready(1)).toBe(true);
    expect(shapes.ready(0)).toBe(false);
    expect(shapes.uniforms.uShape1.value).toBe(made);
    shapes.dispose();
    expect(shapes.ready(1)).toBe(false);
  });

  it('has nothing with the switch off', () => {
    const shapes = createHoudiniShapes(NO_BRICKS, 'high');
    expect(shapes.uniforms).toEqual({});
    expect(shapes.ready(0)).toBe(false);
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
