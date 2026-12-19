import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ROOM_PROBE, probeSize, reflectRoom, reflects } from './reflect';

// (no GL here: three's PMREM stood in for by one that hands back a target and counts its freeing)
vi.mock('three', async (load) => {
  const three = await load();
  class PMREMGenerator {
    fromScene() {
      const texture = new three.Texture();
      return { texture, dispose: vi.fn() };
    }
    dispose() {}
  }
  return { ...three, PMREMGenerator };
});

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

  it('gives every finish back its own envMap and envMapIntensity as it is let go', () => {
    const steel = new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.3 });
    const pane = new THREE.MeshPhysicalMaterial({ transparent: true, envMapIntensity: 0.25 });
    const root = new THREE.Scene();
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), steel), new THREE.Mesh(new THREE.BoxGeometry(), pane));
    const probe = reflectRoom({}, root, { at: [0, 1.55, 0], intensity: 0.8 });
    expect(probe.count).toBe(2);
    expect(steel.envMap).toBe(probe.texture);
    expect(steel.envMapIntensity).toBeCloseTo(0.8);
    expect(pane.envMapIntensity).toBeCloseTo(0.2);
    probe.dispose();
    expect(steel.envMap).toBeNull();
    expect(steel.envMapIntensity).toBe(1);
    expect(pane.envMap).toBeNull();
    expect(pane.envMapIntensity).toBe(0.25);
  });
});
