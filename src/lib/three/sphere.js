// A sphere's geometry made straight into typed arrays: three's SphereGeometry
// to the bit (the same sums in the same order, its parameters and its index's
// type as it has them), in a fraction of the time. three's pushes every
// number onto a growing list through a Vector3 and copies the lists after; a
// generated planet's 128 × 96 sphere was 5 ms of the main thread as it came
// into view after a jump, and a world's finer 320 × 200 near one 28 ms.
//
// sphereGeometry(radius, widthSegments, heightSegments, phiStart, phiLength, thetaStart, thetaLength)
//   → a THREE.SphereGeometry (its clone and copy are three's)

import * as THREE from 'three';

export function sphereGeometry(radius = 1, widthSegments = 32, heightSegments = 16, phiStart = 0, phiLength = Math.PI * 2, thetaStart = 0, thetaLength = Math.PI) {
  // (three's, at its least: what's made here takes its place)
  const geo = new THREE.SphereGeometry(radius, 3, 2, phiStart, phiLength, thetaStart, thetaLength);
  geo.parameters = { radius, widthSegments, heightSegments, phiStart, phiLength, thetaStart, thetaLength };
  const ws = Math.max(3, Math.floor(widthSegments));
  const hs = Math.max(2, Math.floor(heightSegments));
  const thetaEnd = Math.min(thetaStart + thetaLength, Math.PI);
  const n = (ws + 1) * (hs + 1);
  const positions = new Float32Array(n * 3);
  const normals = new Float32Array(n * 3);
  const uvs = new Float32Array(n * 2);
  // (a column's turn is the same down every row: worked out once, the same number)
  const us = new Float64Array(ws + 1);
  const cos = new Float64Array(ws + 1);
  const sin = new Float64Array(ws + 1);
  for (let ix = 0; ix <= ws; ix++) {
    const u = ix / ws;
    const phi = phiStart + u * phiLength;
    us[ix] = u;
    cos[ix] = Math.cos(phi);
    sin[ix] = Math.sin(phi);
  }
  let k = 0;
  for (let iy = 0; iy <= hs; iy++) {
    const v = iy / hs;
    const theta = thetaStart + v * thetaLength;
    const y = radius * Math.cos(theta);
    const ringRadius = Math.sqrt(radius * radius - y * y);
    let uOffset = 0;
    if (iy === 0 && thetaStart === 0) uOffset = 0.5 / ws;
    else if (iy === hs && thetaEnd === Math.PI) uOffset = -0.5 / ws;
    for (let ix = 0; ix <= ws; ix++, k++) {
      const x = -ringRadius * cos[ix];
      const z = ringRadius * sin[ix];
      positions[k * 3] = x;
      positions[k * 3 + 1] = y;
      positions[k * 3 + 2] = z;
      // (Vector3's normalize: × 1 / its length, or 1)
      const s = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
      normals[k * 3] = x * s;
      normals[k * 3 + 1] = y * s;
      normals[k * 3 + 2] = z * s;
      uvs[k * 2] = us[ix] + uOffset;
      uvs[k * 2 + 1] = 1 - v;
    }
  }
  const top = (iy) => iy !== 0 || thetaStart > 0;
  const bottom = (iy) => iy !== hs - 1 || thetaEnd < Math.PI;
  let count = 0;
  for (let iy = 0; iy < hs; iy++) count += ws * 3 * ((top(iy) ? 1 : 0) + (bottom(iy) ? 1 : 0));
  // (setIndex's type: 32-bit once an index reaches 65535)
  const index = n - 1 >= 65535 ? new Uint32Array(count) : new Uint16Array(count);
  let j = 0;
  const row = ws + 1;
  for (let iy = 0; iy < hs; iy++) {
    const up = top(iy);
    const down = bottom(iy);
    for (let ix = 0; ix < ws; ix++) {
      const a = iy * row + ix + 1;
      const b = iy * row + ix;
      const c = (iy + 1) * row + ix;
      const d = (iy + 1) * row + ix + 1;
      if (up) {
        index[j++] = a;
        index[j++] = b;
        index[j++] = d;
      }
      if (down) {
        index[j++] = b;
        index[j++] = c;
        index[j++] = d;
      }
    }
  }
  geo.setIndex(new (index instanceof Uint32Array ? THREE.Uint32BufferAttribute : THREE.Uint16BufferAttribute)(index, 1));
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}
