import { describe, expect, it } from 'vitest';
import { FLAG, flagsOf, frameLuma, kindOf, shadeOf, toCsv, worst } from './material-audit.mjs';

describe('a material’s kind, by its own name', () => {
  it('reads the words the files use', () => {
    expect(kindOf({ name: 'Painted alloy' })).toBe('paint');
    expect(kindOf({ name: 'hull_plating' })).toBe('paint');
    expect(kindOf({ name: 'Bare steel' })).toBe('metal');
    expect(kindOf({ name: 'Cockpit glass' })).toBe('glass');
    expect(kindOf({ name: 'concrete-wall' })).toBe('plaster');
    expect(kindOf({ name: 'Engine glow' })).toBe('emitter');
  });
  it('falls back on what the material does, then unknown', () => {
    expect(kindOf({ name: 'Material.004', transmission: 1 })).toBe('glass');
    expect(kindOf({ name: 'Material.004', emissive: 2 })).toBe('emitter');
    expect(kindOf({ name: 'Material.004' })).toBe('unknown');
  });
});

describe('the flags', () => {
  const good = {
    kind: 'paint',
    lit: true,
    metalness: 0,
    roughnessMap: true,
    env: 'pmrem 256',
    envIntensity: 1,
    envLevel: 0.02,
    shade: 0.05,
  };
  it('passes a dielectric paint with a roughness map, an environment and a legible shade', () => {
    expect(flagsOf(good)).toEqual([]);
  });
  it('names paint that is metal, by the factor and its map together', () => {
    expect(flagsOf({ ...good, metalness: 0.9 })).toEqual(['metal-paint']);
    expect(flagsOf({ ...good, metalness: 1, metalnessMapMean: 0.1 })).toEqual([]);
    expect(flagsOf({ ...good, kind: 'metal', metalness: 1 })).toEqual([]);
  });
  it('names one roughness over a whole surface, unless a hook varies it', () => {
    expect(flagsOf({ ...good, roughnessMap: false })).toEqual(['flat-rough']);
    expect(flagsOf({ ...good, roughnessMap: false, roughHook: 'hullSurface' })).toEqual([]);
  });
  it('names nothing reflected, a faint one and a black one', () => {
    expect(flagsOf({ ...good, env: null })).toEqual(['no-env']);
    expect(flagsOf({ ...good, envIntensity: FLAG.env / 2 })).toEqual(['no-env']);
    expect(flagsOf({ ...good, envLevel: 0 })).toEqual(['no-env']);
  });
  it('names a shade under 0.02 linear, and asks nothing of a light', () => {
    expect(flagsOf({ ...good, shade: 0.01 })).toEqual(['dark-shade']);
    expect(flagsOf({ ...good, kind: 'emitter', roughnessMap: false, env: null, shade: 0 })).toEqual([]);
  });
});

describe('the shade', () => {
  it('is the albedo by the probe over π and the environment’s diffuse', () => {
    expect(
      shadeOf({
        albedo: 0.5,
        probeMin: Math.PI * 0.04,
        envLevel: 0,
        envDiffuse: 0,
      }),
    ).toBeCloseTo(0.02, 12);
    expect(shadeOf({ albedo: 0.5, probeMin: 0, envLevel: 0.04, envDiffuse: 1 })).toBeCloseTo(0.02, 12);
    expect(shadeOf({ albedo: 0.5, probeMin: 0, envLevel: 0.04, envDiffuse: 0 })).toBe(0);
  });
});

describe('a frame’s luminance, over the pixels the subject changed', () => {
  it('counts only what moved, and its dark and clipped shares', () => {
    const without = new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const withIt = new Uint8Array([0, 0, 0, 255, 255, 255, 20, 20, 20, 188, 188, 188]);
    const f = frameLuma(withIt, without);
    expect(f.pixels).toBe(3);
    expect(f.share).toBeCloseTo(0.75, 12);
    expect(f.clipped).toBeCloseTo(1 / 3, 12);
    expect(f.dark).toBeCloseTo(1 / 3, 12); // (20 of 255 is 0.007 linear)
    expect(f.mean).toBeGreaterThan(0.4);
  });
  it('is empty where nothing changed', () => {
    const a = new Uint8Array([9, 9, 9]);
    expect(frameLuma(a, a)).toEqual({
      pixels: 0,
      share: 0,
      mean: 0,
      dark: 0,
      clipped: 0,
    });
  });
});

describe('the table', () => {
  it('ranks by flags, then by meshes', () => {
    const rows = [
      { id: 'a', flags: ['x'], meshes: 9 },
      { id: 'b', flags: ['x', 'y'], meshes: 1 },
      { id: 'c', flags: [], meshes: 99 },
      { id: 'd', flags: ['x'], meshes: 20 },
    ];
    expect(worst(rows, 3).map((r) => r.id)).toEqual(['b', 'd', 'a']);
  });
  it('quotes what must be quoted', () => {
    expect(toCsv([{ a: 'x, y', b: 0.123456, c: ['p', 'q'], d: null }], ['a', 'b', 'c', 'd'])).toBe('a,b,c,d\n"x, y",0.1235,p q,\n');
  });
});
