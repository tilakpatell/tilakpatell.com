import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { basisAbout, decodeNormal, dilate, encodeNormal, hemisphere, rasterize, tangentFrame } from './bake-surface.mjs';

describe('rasterize', () => {
  it('visits each texel centre inside a triangle once, with weights that rebuild its UV', () => {
    const uv = new Float32Array([0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1]); // two triangles: the whole square
    const seen = new Map();
    rasterize(uv, 8, 8, (x, y, t, b0, b1, b2) => {
      const k = y * 8 + x;
      seen.set(k, (seen.get(k) ?? 0) + 1);
      const u = b0 * uv[6 * t] + b1 * uv[6 * t + 2] + b2 * uv[6 * t + 4];
      const v = b0 * uv[6 * t + 1] + b1 * uv[6 * t + 3] + b2 * uv[6 * t + 5];
      expect(u * 8).toBeCloseTo(x + 0.5, 6);
      expect(v * 8).toBeCloseTo(y + 0.5, 6);
    });
    expect(seen.size).toBe(64);
  });
});

describe('the tangent frame, as three’s shader makes it', () => {
  // a quad in the xy plane, facing +z, with u along x and v along −y (glTF's v runs down the image)
  const p = [[0, 0, 0], [1, 0, 0], [0, 1, 0]];
  const uv = [[0, 1], [1, 1], [0, 0]];
  const n = [0, 0, 1];

  it('matches three’s getTangentFrame from screen derivatives', () => {
    const [T, B] = tangentFrame(p, uv, n);
    // three: T = q1perp * st0.x + q0perp * st1.x with q0 = dp/dx, q1 = dp/dy on screen; a camera on +z
    // looking down −z sees x to the right and y up, so dp/dx = (1,0,0) per unit and dp/dy = (0,1,0)
    const q0 = new THREE.Vector3(1, 0, 0), q1 = new THREE.Vector3(0, 1, 0), N = new THREE.Vector3(...n);
    const st0 = new THREE.Vector2(1, 0), st1 = new THREE.Vector2(0, -1); // d(uv)/dx, d(uv)/dy
    const q1perp = q1.clone().cross(N), q0perp = N.clone().cross(q0);
    const t3 = q1perp.clone().multiplyScalar(st0.x).add(q0perp.clone().multiplyScalar(st1.x));
    const b3 = q1perp.clone().multiplyScalar(st0.y).add(q0perp.clone().multiplyScalar(st1.y));
    const s = 1 / Math.sqrt(Math.max(t3.dot(t3), b3.dot(b3)));
    expect(T.map((v) => +v.toFixed(6))).toEqual(t3.multiplyScalar(s).toArray().map((v) => +v.toFixed(6) + 0));
    expect(B.map((v) => +v.toFixed(6))).toEqual(b3.multiplyScalar(s).toArray().map((v) => +v.toFixed(6) + 0));
  });

  it('encodes a world normal that the shader decodes back', () => {
    const [T, B] = tangentFrame(p, uv, n);
    for (const w of [[0.3, 0.2, 0.93], [-0.5, 0.1, 0.86], [0, -0.6, 0.8], [0, 0, 1]]) {
      const world = new THREE.Vector3(...w).normalize().toArray();
      const back = decodeNormal(encodeNormal(world, T, B, n), T, B, n);
      for (let i = 0; i < 3; i++) expect(back[i]).toBeCloseTo(world[i], 5);
    }
    expect(encodeNormal(n, T, B, n).map((v) => +v.toFixed(6) + 0)).toEqual([0, 0, 1]);
  });

  it('decodes a texel tilted to +x as a normal leaning along the UV’s u', () => {
    const [T, B] = tangentFrame(p, uv, n);
    expect(decodeNormal([0.5, 0, 0.866], T, B, n)[0]).toBeGreaterThan(0.4);
  });
});

describe('dilate', () => {
  it('spreads a filled texel’s value into its empty neighbours, pass by pass', () => {
    const rgba = new Uint8ClampedArray(4 * 9);
    rgba.set([100, 120, 140, 255], 4 * 4);
    const filled = new Uint8Array(9);
    filled[4] = 1;
    const mask = dilate(rgba, filled, 3, 3, 1);
    expect(Array.from(rgba.slice(4, 8))).toEqual([100, 120, 140, 255]);
    expect(mask[0]).toBe(0);
    dilate(rgba, mask, 3, 3, 1);
    expect(Array.from(rgba.slice(0, 4))).toEqual([100, 120, 140, 255]);
  });
});

describe('the hemisphere', () => {
  it('is unit directions above the plane, the same each time, cosine-weighted', () => {
    const a = hemisphere(64);
    expect(a).toEqual(hemisphere(64));
    let z = 0;
    for (const d of a) {
      expect(Math.hypot(...d)).toBeCloseTo(1, 6);
      expect(d[2]).toBeGreaterThan(0);
      z += d[2];
    }
    expect(z / a.length).toBeCloseTo(2 / 3, 1); // the mean cosine of a cosine-weighted hemisphere
  });

  it('turns onto any normal', () => {
    for (const n of [[0, 0, 1], [1, 0, 0], [0, -1, 0], [0.6, 0, 0.8]]) {
      const [t, b, z] = basisAbout(n);
      expect(t[0] * n[0] + t[1] * n[1] + t[2] * n[2]).toBeCloseTo(0, 6);
      expect(b[0] * n[0] + b[1] * n[1] + b[2] * n[2]).toBeCloseTo(0, 6);
      expect(z).toEqual(n);
    }
  });
});
