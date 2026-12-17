import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { COMA_FRAG, COMET_PHOTO, cometMode, createCometPhoto, tailFrame } from './cometPhoto';

// (a tiny bake: grains along x, weights 1, 3)
const bake = new Float32Array([0.01, 0, 0, 1, 0.5, 1, 0.05, 0.01, 0, 3, 0.05, 10]);

describe('the photoreal comet', () => {
  it('is off unless the address asks for it', () => {
    expect(cometMode('', '')).toBe('current');
    expect(cometMode('?comets=photo', '')).toBe('photo');
    expect(cometMode('', '#/universe?comets=photo')).toBe('photo');
  });
  it('lays the tail from the star and behind the comet’s motion, square axes', () => {
    const { x, y, z } = tailFrame(new THREE.Vector3(2, 0, 0), new THREE.Vector3(0.3, 0, 1));
    expect(x.toArray()).toEqual([1, 0, 0]);
    expect(y.z).toBeCloseTo(-1, 6);
    expect(z.length()).toBeCloseTo(1, 6);
    expect(x.dot(y)).toBeCloseTo(0, 6);
    // (a comet moving straight from its star still gets a frame)
    const f = tailFrame(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, 1));
    expect(f.y.length()).toBeCloseTo(1, 6);
  });
  it('draws the coma alone till the bakes come, then the tail’s grains as shares of the whole and the nucleus', () => {
    const alone = createCometPhoto({ size: 10, tailLength: 100 });
    expect(alone.dust).toBe(null);
    expect(alone.coma.scale.x).toBe(10 * COMET_PHOTO.coma);
    const c = createCometPhoto({ size: 10, tailLength: 100, grains: bake, reach: 0.05, nucleus: new THREE.SphereGeometry(2, 8, 6) });
    const w = c.dust.geometry.getAttribute('grain');
    expect(w.count).toBe(2);
    expect(w.getX(0) + w.getX(1)).toBeCloseTo(1, 6);
    // (the bake's 95% reach is the tail's length)
    expect(c.dust.scale.x).toBeCloseTo(100 / 0.05, 6);
    // (the nucleus a speck in its coma)
    c.nucleus.geometry.computeBoundingSphere();
    expect(c.nucleus.scale.x * c.nucleus.geometry.boundingSphere.radius).toBeCloseTo(10 * COMET_PHOTO.nucleus, 6);
    const parent = new THREE.Group();
    parent.add(c.group);
    c.update({ head: new THREE.Vector3(5, 0, 0), dir: new THREE.Vector3(1, 0, 0), motion: new THREE.Vector3(0, 0, 1), colour: new THREE.Color(2, 2, 2) });
    expect(c.coma.material.uniforms.uSun.value.x).toBeCloseTo(-1, 6);
    expect(c.coma.material.uniforms.uColour.value.r).toBe(2);
    c.dispose();
    expect(c.group.parent).toBe(null);
  });
  it('sums the coma’s light from the shared sums, and reads no model matrix where three gives none', () => {
    expect(COMA_FRAG).toContain('comaColumn(');
    expect(COMA_FRAG).toContain('dustPhase(');
    expect(COMA_FRAG).not.toContain('modelMatrix');
  });
});
