import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ROOM_PROBE, probeSize, reflects } from './reflect';

describe('what a walked room’s polished things mirror', () => {
  it('takes its cube on every level, smaller on Low and Mid', () => {
    const gl = {};
    for (const tier of ['low', 'mid', 'high', 'ultra']) expect(probeSize(tier, gl)).toBeGreaterThan(0);
    expect(probeSize('low', gl)).toBeLessThan(probeSize('ultra', gl));
    expect(probeSize('unknown', gl)).toBe(ROOM_PROBE.size.high);
  });

  it('takes none with no renderer, or on the node renderer', () => {
    expect(probeSize('high', null)).toBeNull();
    expect(probeSize('high', { isWebGPURenderer: true })).toBeNull();
  });

  it('sees the stars past the glass', () => {
    expect(ROOM_PROBE.far).toBeGreaterThan(420);
  });

  it('is worn by a lit finish, and not by a glow, a finish with its own, a skipped one or a shader', () => {
    const steel = new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 1, roughness: 0.3 });
    const lamp = new THREE.MeshStandardMaterial({ color: 0x121315, emissive: 0xffe0c0, emissiveIntensity: 2 });
    const own = new THREE.MeshStandardMaterial({ envMap: new THREE.Texture() });
    const skipped = new THREE.MeshStandardMaterial();
    expect(reflects(steel)).toBe(true);
    expect(reflects(new THREE.MeshPhysicalMaterial({ transparent: true }))).toBe(true);
    expect(reflects(lamp)).toBe(false);
    expect(reflects(own)).toBe(false);
    expect(reflects(skipped, new Set([skipped]))).toBe(false);
    expect(reflects(new THREE.ShaderMaterial())).toBe(false);
    expect(reflects(new THREE.MeshBasicMaterial())).toBe(false);
  });
});
