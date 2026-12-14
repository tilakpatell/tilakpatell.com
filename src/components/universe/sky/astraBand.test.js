import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { createBand } from './index';
import { vantageAt, HEART, HOME_GALAXY } from './place';
import { reservedIn } from '../__fixtures__/glsl';

describe('Astra observer sky', () => {
  it('projects the ship into the same disc as the galaxy seen from outside', () => {
    const band = createBand({ level: 'high', universe: 192n });
    const { uniforms: u, fragmentShader } = band.mesh.material;
    expect(band.live).toBe(true);
    expect(reservedIn(fragmentShader)).toEqual([]);
    band.setVantage(vantageAt(HEART));
    expect(u.uDiscEye.value.length()).toBeCloseTo(0);
    band.setVantage(vantageAt([0, 0, 0]));
    const eye = new Vector3(...HEART).multiplyScalar(-1 / HOME_GALAXY.reach).applyMatrix3(u.uSpace.value);
    expect(eye.distanceTo(u.uDiscEye.value)).toBeLessThan(1e-6);
    expect(u.uSpiral.value.z).toBe(HOME_GALAXY.arms);
    expect(u.uFieldA).toBeUndefined();
    band.dispose();
  });

  it('keeps a stable seeded dust volume as the observer moves, distinct in other universes', () => {
    const key = (universe) => {
      const band = createBand({ level: 'mid', universe });
      band.setVantage(vantageAt([0,0,0]));
      const u = band.mesh.material.uniforms;
      const first = u.uCloudKey.value.clone();
      band.setVantage(vantageAt([930,27,-18]));
      expect(u.uCloudKey.value.equals(first)).toBe(true);
      expect(u.uSurvey).toBeUndefined();
      band.dispose();
      return first;
    };
    expect(key(29n)).toEqual(key(29n));
    expect(key(29n)).not.toEqual(key(29n + (1n << 39n)));
  });

  it('the dust cone points at the key star and vanishes around a diffuse glow', () => {
    const band = createBand({ level: 'ultra' });
    const light = { dir: [0,0,-1], colour: [1,0.6,0.4] };
    const star = { at: [0,0,150], full: 300 };
    const sun = band.mesh.material.uniforms.uDustSun.value;
    band.setSun(light, star, [0,0,0]);
    expect(sun.z).toBe(1);
    expect(sun.w).toBeGreaterThan(0);
    band.setSun(light, { ...star, glow: true }, [0,0,0]);
    expect(sun.w).toBe(0);
    band.dispose();
  });
});
