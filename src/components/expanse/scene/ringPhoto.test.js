import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ringProfile } from '../../../lib/space/ringProfile';
import { RING_PHOTO, RING_PHOTO_FRAG, RING_SHADOW_FRAG, createRingPhoto, profileTexture, ringColours, ringMode, ringTilt } from './ringPhoto';

describe('the photoreal ring', () => {
  it('is off unless the address asks for it', () => {
    expect(ringMode('', '')).toBe('current');
    expect(ringMode('?rings=photo', '')).toBe('photo');
    expect(ringMode('', '#/universe?rings=photo')).toBe('photo');
    expect(ringMode('?rings=other', '')).toBe('current');
  });
  it('leans each ringed world its own way, the same every time, never past 40°', () => {
    const tilts = Array.from({ length: 500 }, (_, i) => ringTilt(i * 7919));
    expect(ringTilt(42)).toBe(ringTilt(42));
    expect(Math.min(...tilts)).toBeGreaterThanOrEqual(0.08);
    expect(Math.max(...tilts)).toBeLessThanOrEqual(0.7);
    expect(new Set(tilts.map((t) => t.toFixed(3))).size).toBeGreaterThan(300);
  });
  it('makes its strip at its own width, mipped as means of what blocks light, and box-filters it for a smaller card', () => {
    const p = ringProfile(9, { width: 1024 });
    const tex = profileTexture(p);
    expect(tex.image.width).toBe(1024);
    expect(tex.type).toBe(THREE.HalfFloatType);
    expect(tex.generateMipmaps).toBe(false);
    expect(tex.mipmaps.map((m) => m.width)).toEqual([1024, 512, 256, 128, 64, 32, 16, 8, 4, 2, 1]);
    // (the last level is the ring's mean α)
    const last = THREE.DataUtils.fromHalfFloat(tex.mipmaps.at(-1).data[0]);
    expect(last).toBeCloseTo(p.mean, 2);
    const small = profileTexture(p, 256);
    expect(small.image.width).toBe(256);
    expect(THREE.DataUtils.fromHalfFloat(small.mipmaps.at(-1).data[0])).toBeCloseTo(p.mean, 2);
  });
  it('wears Saturn’s tan where it is dense and grey where it is thin', () => {
    const p = ringProfile(6, { width: 64 });
    expect(p.family).toBe('icy'); // (seed 3 makes Uranus-like ringlets, grey by design)
    const { ice, grey } = ringColours(p);
    expect(ice.r).toBeGreaterThan(ice.b);
    expect(Math.abs(grey.r - grey.b)).toBeLessThan(0.05);
  });
  it('is one ring with its shadow on the planet and its grains, all let go with its material', () => {
    const r = createRingPhoto({ inner: 30, outer: 52, radius: 22, seed: 1234 });
    expect(r.mesh.geometry.parameters.thetaSegments).toBe(RING_PHOTO.segments);
    expect(r.material.premultipliedAlpha).toBe(true);
    expect(r.material.transparent).toBe(true);
    expect(r.material.depthWrite).toBe(false);
    expect(r.shadow.parent).toBe(r.mesh);
    expect(r.shadow.renderOrder).toBeLessThan(r.mesh.renderOrder);
    expect(r.shadow.material.blending).toBe(THREE.CustomBlending);
    expect(r.grains.mesh.parent).toBe(r.mesh);
    // (the wakes' cells meet themselves round the ring)
    expect(r.material.uniforms.uWakeN.value % 6).toBe(0);
    expect(Number.isInteger(r.material.uniforms.uWakeM.value)).toBe(true);
    const tex = r.material.uniforms.uProfile.value;
    let gone = false;
    tex.addEventListener('dispose', () => (gone = true));
    r.update({ sun: new THREE.Vector3(0, 0, 1), colour: new THREE.Color(2, 2, 2), disc: 0.01 });
    expect(r.material.uniforms.uSunColour.value.r).toBe(2);
    r.material.dispose();
    expect(gone).toBe(true);
  });
  it('draws its light from the shared sums, its shadow from the strip, the grains’ share given up', () => {
    expect(RING_PHOTO_FRAG).toContain('ringReflect(');
    expect(RING_PHOTO_FRAG).toContain('ringThroughSlant(');
    expect(RING_PHOTO_FRAG).toContain('grainSheet(');
    expect(RING_PHOTO_FRAG).toContain('planetLit(');
    expect(RING_PHOTO_FRAG).not.toContain('modelMatrix');
    expect(RING_SHADOW_FRAG).toContain('textureLod(uProfile');
    // (three gives modelMatrix to the vertex stage only: a fragment that reads it does not compile)
    expect(RING_SHADOW_FRAG).not.toContain('modelMatrix');
  });
});
