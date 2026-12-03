// What the courtyard's builders share: a seeded random source, a canvas to
// paint a texture on, a lamp's flame, and the turned shapes (a pot, a bowl,
// a cushion) that a lathe makes.

import * as THREE from 'three';

export function rand(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}

// a painted picture as a colour map
export function painted(w, h, draw, { aniso = 1 } = {}) {
  const t = new THREE.CanvasTexture(canvas(w, h, draw));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}

// a flame: white at the wick, amber round it, gone at the edge
export const flameTexture = () =>
  new THREE.CanvasTexture(
    canvas(64, 64, (c) => {
      const g = c.createRadialGradient(32, 40, 2, 32, 36, 30);
      g.addColorStop(0, 'rgba(255,250,220,1)');
      g.addColorStop(0.25, 'rgba(255,190,90,0.9)');
      g.addColorStop(1, 'rgba(255,120,30,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
    }),
  );

// a soft round puff, for smoke
export const puffTexture = () =>
  new THREE.CanvasTexture(
    canvas(64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 1, 32, 32, 31);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.35)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
    }),
  );

// turned on a lathe from [radius, height] pairs, bottom to top
export const turned = (profile, segments = 20) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);

// A place for an instance: position, turn about y, scale (a number or [x, y, z]).
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const P = new THREE.Vector3();
const S = new THREE.Vector3();
export function placed(x, y, z, { turn = 0, tilt = 0, roll = 0, scale = 1 } = {}) {
  E.set(tilt, turn, roll, 'YXZ');
  Q.setFromEuler(E);
  P.set(x, y, z);
  if (Array.isArray(scale)) S.set(...scale);
  else S.setScalar(scale);
  return new THREE.Matrix4().compose(P, Q, S);
}

// Many of one thing: `spots` are matrices (placed()), `colours` one each or none.
export function many(geometry, material, spots, colours = null) {
  const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
  spots.forEach((m, i) => mesh.setMatrixAt(i, m));
  if (colours) {
    const c = new THREE.Color();
    spots.forEach((_, i) => mesh.setColorAt(i, c.set(colours[i % colours.length])));
    mesh.instanceColor.needsUpdate = true;
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
