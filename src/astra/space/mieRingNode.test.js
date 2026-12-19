import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { RING_PRESETS, createMieRingMaterial, createPlanetaryRing, miePhase, planetShadowFactor, ringGeometryUV, ringOpticalDepth, ringTransmittance } from './mieRingNode.js';

describe('ring scattering', () => {
  it('stays positive and finite, strongest forward, with a surge straight back', () => {
    for (const preset of Object.values(RING_PRESETS)) {
      for (let c = -1; c <= 1; c += 0.05) {
        const p = miePhase(c, preset);
        expect(p).toBeGreaterThan(0);
        expect(Number.isFinite(p)).toBe(true);
      }
      expect(miePhase(1, preset)).toBeGreaterThan(miePhase(0, preset));
      expect(miePhase(-1, preset)).toBeGreaterThan(miePhase(-0.7, preset));
    }
  });

  it('has Saturn’s bands: B thickest, Cassini and Encke thin', () => {
    const p = RING_PRESETS.saturn;
    const b = ringOpticalDepth(0.45, p);
    const a = ringOpticalDepth(0.8, p);
    expect(b).toBeGreaterThan(a);
    expect(a).toBeGreaterThan(ringOpticalDepth(0.14, p));
    expect(ringOpticalDepth(0.686, p)).toBeLessThan(0.15);
    expect(ringOpticalDepth(0.895, p)).toBeLessThan(0.1);
    expect(ringOpticalDepth(0.986, p)).toBeGreaterThan(ringOpticalDepth(0.965, p));
    expect(ringOpticalDepth(-0.1, p)).toBe(0);
    expect(ringOpticalDepth(1.1, p)).toBe(0);
    for (const preset of Object.values(RING_PRESETS)) {
      for (let u = 0; u <= 1; u += 0.001) expect(ringOpticalDepth(u, preset)).toBeGreaterThanOrEqual(0);
    }
  });

  it('turns depth into opacity, more at grazing views', () => {
    expect(ringTransmittance(0, 0.5)).toBe(0);
    expect(ringTransmittance(0.5, 0.1)).toBeGreaterThan(ringTransmittance(0.5, 1));
    expect(ringTransmittance(5, 0)).toBeLessThanOrEqual(1);
  });
});

describe('the planet’s shadow', () => {
  const shadow = (pos, angle = 0.02, soft) => planetShadowFactor(pos, [1, 0, 0], [0, 0, 0], 1, angle, soft);

  it('is total behind the planet and absent in front and beside', () => {
    expect(shadow([-2, 0, 0])).toBe(0);
    expect(shadow([2, 0, 0])).toBe(1);
    expect(shadow([-2, 0, 2])).toBe(1);
    expect(shadow([0.1, 0, 0])).toBe(0);
  });

  it('has a smooth penumbra that widens with distance and softness', () => {
    expect(shadow([-2, 0, 1])).toBeCloseTo(0.5, 6);
    expect(shadow([-2, 0, 0.99])).toBeLessThan(shadow([-2, 0, 1.01]));
    expect(shadow([-20, 0, 1.2])).toBeLessThan(1);
    expect(shadow([-2, 0, 1.06])).toBe(1);
    expect(shadow([-2, 0, 1.06], 0.02, 4)).toBeLessThan(1);
  });
});

describe('the ring', () => {
  it('has radial UVs, upward normals and faces that wind up', () => {
    const g = ringGeometryUV(2, 5, 32, 4);
    const pos = g.getAttribute('position');
    const uv = g.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getZ(i));
      expect(uv.getX(i)).toBeCloseTo((r - 2) / 3, 5);
      expect(pos.getY(i)).toBe(0);
      expect(g.getAttribute('normal').getY(i)).toBe(1);
    }
    const [a, b, c, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let t = 0; t < g.index.count; t += 3) {
      a.fromBufferAttribute(pos, g.index.getX(t));
      b.fromBufferAttribute(pos, g.index.getX(t + 1));
      c.fromBufferAttribute(pos, g.index.getX(t + 2));
      n.subVectors(b, a).cross(c.sub(a));
      expect(n.y).toBeGreaterThan(0);
    }
  });

  it('makes a see-through two-sided node material and updates it', () => {
    const { material, uniforms, update } = createMieRingMaterial();
    expect(material).toBeInstanceOf(THREE.MeshBasicNodeMaterial);
    expect(material.transparent).toBe(true);
    expect(material.depthWrite).toBe(false);
    expect(material.side).toBe(THREE.DoubleSide);
    expect(material.colorNode.isNode).toBe(true);
    expect(material.opacityNode.isNode).toBe(true);
    update({ sunDir: [0, 0, 3], planetCenter: [1, 2, 3], sunAngularRadius: 0.1 });
    expect(uniforms.sunDir.value.toArray()).toEqual([0, 0, 1]);
    expect(uniforms.planetCenter.value.toArray()).toEqual([1, 2, 3]);
    expect(uniforms.sunTan.value).toBeCloseTo(Math.tan(0.1), 10);
  });

  it('scales its radii with the planet, and takes a radial map', () => {
    const map = new THREE.DataTexture(new Uint8Array([200, 180, 160, 120]), 1, 1);
    const ring = createPlanetaryRing({ planetRadius: 10, radialMap: map });
    ring.geometry.computeBoundingSphere();
    expect(ring.geometry.boundingSphere.radius).toBeCloseTo(RING_PRESETS.saturn.outerRadius * 10, 3);
    expect(ring.uniforms.planetRadius.value).toBe(10);
    expect(ring.mesh.material).toBe(ring.material);
    ring.dispose();
  });
});
