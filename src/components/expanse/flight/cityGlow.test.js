import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GLOW, litWindows, windowLight } from './cityGlow';

const fill = (w, h, [r, g, b]) => {
  const a = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < a.length; i += 4) a.set([r, g, b, 255], i);
  return a;
};
const lit = (a) => {
  let n = 0;
  for (let i = 0; i < a.length; i += 4) if (a[i] + a[i + 1] + a[i + 2] > 0) n++;
  return n / (a.length / 4);
};

describe('a city building’s windows lit from inside', () => {
  const w = 120, h = 120;
  it('lights a share of the glass its maps show, a patch at a time, warm mostly and cool here and there', () => {
    // (glass: dark and smooth)
    const out = windowLight(fill(w, h, [30, 36, 44]), fill(w, h, [0, 40, 0]), w, h, { share: 0.5, seed: 3 });
    expect(lit(out)).toBeGreaterThan(0.35);
    expect(lit(out)).toBeLessThan(0.65);
    // (a patch is lit whole or not at all)
    for (let cy = 0; cy < 5; cy++)
      for (let cx = 0; cx < 5; cx++) {
        const on = new Set();
        for (let y = 0; y < GLOW.cell; y++) for (let x = 0; x < GLOW.cell; x++) on.add(out[((cy * GLOW.cell + y) * w + cx * GLOW.cell + x) * 4] > 0);
        expect(on.size).toBe(1);
      }
    let warm = 0, cool = 0;
    for (let i = 0; i < out.length; i += 4) {
      if (out[i] > out[i + 2] && out[i] > 0) warm++;
      if (out[i + 2] > out[i]) cool++;
    }
    expect(warm).toBeGreaterThan(cool);
    expect(cool).toBeGreaterThan(0);
    // (and the same map every time)
    expect(windowLight(fill(w, h, [30, 36, 44]), fill(w, h, [0, 40, 0]), w, h, { share: 0.5, seed: 3 })).toEqual(out);
  });

  it('leaves pale cladding and rough dark soot unlit', () => {
    expect(lit(windowLight(fill(w, h, [170, 165, 160]), fill(w, h, [0, 40, 0]), w, h))).toBe(0);
    expect(lit(windowLight(fill(w, h, [30, 36, 44]), fill(w, h, [0, 220, 0]), w, h))).toBe(0);
  });

  it('gives a material whose maps cannot be read back unchanged, and never a second emission map', () => {
    const bare = new THREE.MeshStandardMaterial();
    expect(litWindows(bare)).toBe(bare);
    expect(bare.emissiveMap).toBeNull();
    const own = new THREE.MeshStandardMaterial({ map: new THREE.Texture(), emissiveMap: new THREE.Texture() });
    const had = own.emissiveMap;
    expect(litWindows(own).emissiveMap).toBe(had);
    // (a map with no image: nothing to read)
    const blank = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
    expect(litWindows(blank).emissiveMap).toBeNull();
  });
});

describe('a building’s levels', () => {
  it('are clean at the crown and darker and browner by the level down, over the model’s own maps', async () => {
    const { GRIME, weatherDown } = await import('./cityGlow');
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0, 40, 0, 0, 90, 0, 0, 100, 0]), 3));
    const m = new THREE.MeshStandardMaterial();
    weatherDown(g, m);
    const c = g.attributes.color;
    expect(m.vertexColors).toBe(true);
    expect([c.getX(0), c.getY(0), c.getZ(0)].map((v) => +v.toFixed(2))).toEqual(GRIME.foot);
    expect(c.getX(1)).toBeGreaterThan(c.getX(0));
    expect(c.getX(1)).toBeLessThan(c.getX(2));
    expect([c.getX(3), c.getY(3), c.getZ(3)]).toEqual([1, 1, 1]);
    // (browner, not only darker: red holds more than blue at the foot)
    expect(c.getX(0)).toBeGreaterThan(c.getZ(0));
  });
});
