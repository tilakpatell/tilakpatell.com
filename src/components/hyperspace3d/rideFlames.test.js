import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FLAME, engineFlames } from './rideFlames';

const back = (m) => {
  m.updateMatrixWorld(true);
  const pos = m.geometry.getAttribute('position');
  let least = Infinity;
  let most = -Infinity;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
    least = Math.min(least, v.z);
    most = Math.max(most, v.z);
  }
  return { least, most };
};

describe('the ride ship’s engine flames', () => {
  it('puts a plume at each good nozzle, pointing back out of it, a share of the ship long', () => {
    const root = new THREE.Group();
    const f = engineFlames(root, [[-0.1, 0, 0.5], [0.1, 0, 0.5], ['no'], [0, Number.NaN, 0]], [0.7, 0.85, 1], 2);
    expect(f.flames).toHaveLength(2);
    expect(root.children).toHaveLength(2);
    f.material.opacity = 1;
    f.update(1, 0.2);
    for (const m of f.flames) {
      const { least, most } = back(m);
      expect(least).toBeCloseTo(0.5, 5); // (it starts at the nozzle)
      expect(most).toBeGreaterThan(0.5); // (and goes back, the way the exhaust leaves)
      expect(most - 0.5).toBeGreaterThan(FLAME.long * 2 * 0.8);
      expect(most - 0.5).toBeLessThan(FLAME.long * 2 * 1.2);
      expect(m.renderOrder).toBeGreaterThan(1.5);
    }
    f.dispose();
    expect(root.children).toHaveLength(0);
  });

  it('burns longer as it pushes, to a stub as it brakes, and never past its most', () => {
    // (each settled: held at a push for 6 s, so its spool is done, and read at the same clock)
    const at = (push) => {
      const f = engineFlames(new THREE.Group(), [[0, 0, 0]], [1, 0.5, 0.2], 1);
      f.material.opacity = 1;
      for (let t = 0; t <= 6; t += 0.1) f.update(t, push);
      const z = f.flames[0].scale.z;
      f.dispose();
      return z;
    };
    expect(at(0)).toBeLessThan(at(0.2));
    expect(at(0.2)).toBeLessThan(at(0.6));
    expect(at(1)).toBe(at(5)); // (held at its most)
    expect(at(1)).toBeLessThan(1); // (shorter than the ship)
    expect(at(-1)).toBe(at(0));
  });

  it('spools to a new push in the drive’s own time, longer for a bigger ship', () => {
    // (the time from a cruise to the most, to most of the way there)
    const rise = (kind) => {
      const f = engineFlames(new THREE.Group(), [[0, 0, 0]], [1, 1, 1], 1, { kind });
      f.material.opacity = 1;
      f.update(0, 0);
      let t = 0;
      while (t < 20) {
        t += 0.02;
        f.update(t, 1);
        if (f.material.uniforms.uOpacity.value >= 0.35 + 0.9 * 0.65) break;
      }
      f.dispose();
      return t;
    };
    expect(rise('xwing')).toBeGreaterThan(0.05); // (not at once: a drive takes real time)
    expect(rise('xwing')).toBeLessThan(1);
    expect(rise('destroyer')).toBeGreaterThan(rise('xwing') * 3);
  });

  it('flickers in length as its clock runs, and fades with the ship', () => {
    const root = new THREE.Group();
    const f = engineFlames(root, [[0, 0, 0]], [1, 1, 1], 1);
    f.material.opacity = 1;
    const lengths = new Set();
    for (let t = 0; t < 1; t += 0.05) {
      f.update(t, 0.2);
      lengths.add(f.flames[0].scale.z.toFixed(4));
    }
    expect(lengths.size).toBeGreaterThan(10);
    f.update(0, 0.2);
    const full = f.material.uniforms.uOpacity.value;
    f.material.opacity = 0.5;
    f.update(0, 0.2);
    expect(f.material.uniforms.uOpacity.value).toBeCloseTo(full / 2, 6);
    f.material.opacity = 0;
    f.update(0, 0.2);
    expect(f.material.uniforms.uOpacity.value).toBe(0);
    // (light added, unlit, drawn from inside too)
    expect(f.material.depthWrite).toBe(false);
    expect(f.material.side).toBe(THREE.DoubleSide);
    expect(f.material.toneMapped).toBe(false);
    f.dispose();
  });
});
