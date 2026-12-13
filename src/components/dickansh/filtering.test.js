import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ANISO, anisoFor, filterable } from './filtering';

describe('anisoFor', () => {
  it('gives every kind its floor on a tier with none', () => {
    expect(anisoFor('ground', 1)).toBe(ANISO.ground);
    expect(anisoFor('text', 1)).toBe(ANISO.text);
    expect(anisoFor('any', 1)).toBe(ANISO.any);
    expect(anisoFor('nonsense', 1)).toBe(ANISO.any);
  });
  it('keeps the tier’s own where it is more', () => {
    expect(anisoFor('any', 16)).toBe(16);
    expect(anisoFor('ground', 16)).toBe(16);
  });
  it('never asks for more than the chip has, nor under 1', () => {
    expect(anisoFor('ground', 16, 4)).toBe(4);
    expect(anisoFor('any', NaN, NaN)).toBe(ANISO.any);
    expect(anisoFor('any', 1, 1)).toBe(1);
  });
});

describe('filterable', () => {
  it('takes a mipmapped, linearly filtered picture', () => {
    expect(filterable(new THREE.Texture())).toBe(true);
    expect(filterable(new THREE.CanvasTexture({ width: 4, height: 4 }))).toBe(true);
  });
  it('leaves crisp pixels, targets, data and the unmipmapped alone', () => {
    const nearest = new THREE.Texture();
    nearest.magFilter = THREE.NearestFilter;
    const flat = new THREE.Texture();
    flat.minFilter = THREE.LinearFilter;
    const unmipped = new THREE.Texture();
    unmipped.generateMipmaps = false;
    expect(filterable(nearest)).toBe(false);
    expect(filterable(flat)).toBe(false);
    expect(filterable(unmipped)).toBe(false);
    expect(filterable(new THREE.DataTexture(new Uint8Array(4), 1, 1))).toBe(false);
    expect(filterable(new THREE.WebGLRenderTarget(4, 4).texture)).toBe(false);
    expect(filterable(new THREE.CubeTexture())).toBe(false);
    expect(filterable(null)).toBe(false);
  });
});
