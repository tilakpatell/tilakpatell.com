// The shapes Rick’s portal is drawn on: never a flat card. The face is a
// funnel, the liquid drawn down a drain throat in the middle and level at the
// rim, which its material heaves further by the fluid’s own relief; the drops
// it throws are round globules of the same goo; the tunnel is a tapered tube,
// softly uneven, open at the near end and capped at the far mouth so no dark
// ring shows between the wall and the portal down the end.
//
//   createPortalFunnelGeometry({ rings, segs, depth, radius }) → BufferGeometry:
//     x and y across [−radius, radius], uv mapping them to 0 … 1 (so the lip,
//     radius / PORTAL_HALF out, is where the atlas has it), the throat down −z
//   createPortalDroplets({ count, radius, seed, blue, material }) →
//     { mesh, update(t, open), dispose }: globules orbiting just in front of
//     the rim (one instanced draw); `material` is the face module’s
//     (./face.js or ./faceNodes.js hand theirs in), a plain lime without one
//   createPortalTunnelGeometry({ rad, len, segs, rings, taper, cap }) →
//     BufferGeometry: from z = 0 (radius `rad`) to z = −len (`rad · taper`),
//     u round it and v along it, both 0 … 1 with the seam’s texels matched;
//     drawn from inside (a BackSide material)

import * as THREE from 'three';
import { PORTAL_HALF } from './core';

const smooth = (a, b, x) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

// the throat’s depth at s (0 at the eye, 1 at the funnel’s edge), as a fraction of `depth`
export function funnelDepth(s) {
  const lip = 1 / PORTAL_HALF;
  const t = Math.min(1, s / lip);
  // (down the drain at the eye, rising to the lip, with a little rounded meniscus over it)
  return -Math.pow(1 - t, 2.2) + 0.08 * Math.exp(-(((s - lip) / 0.05) ** 2));
}

export function createPortalFunnelGeometry({ rings = 36, segs = 64, depth = 0.28, radius = 1.0 } = {}) {
  const n = 1 + rings * segs;
  const pos = new Float32Array(n * 3);
  const uv = new Float32Array(n * 2);
  pos.set([0, 0, funnelDepth(0) * depth * radius], 0);
  uv.set([0.5, 0.5], 0);
  for (let i = 1; i <= rings; i++) {
    // (rings closer together toward the eye, where the throat turns fastest)
    const s = Math.pow(i / rings, 1.12);
    const z = funnelDepth(s) * depth * radius;
    for (let j = 0; j < segs; j++) {
      const a = (j / segs) * Math.PI * 2;
      const x = Math.cos(a) * s * radius;
      const y = Math.sin(a) * s * radius;
      const k = 1 + (i - 1) * segs + j;
      pos.set([x, y, z], k * 3);
      uv.set([0.5 + x / (2 * radius), 0.5 + y / (2 * radius)], k * 2);
    }
  }
  const index = [];
  for (let j = 0; j < segs; j++) index.push(0, 1 + j, 1 + ((j + 1) % segs));
  for (let i = 1; i < rings; i++) {
    const a = 1 + (i - 1) * segs;
    const b = a + segs;
    for (let j = 0; j < segs; j++) {
      const j1 = (j + 1) % segs;
      index.push(a + j, b + j, b + j1, a + j, b + j1, a + j1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  // (room for the relief the material heaves it by, toward the eye and away)
  geo.boundingSphere.radius = Math.hypot(radius, depth * radius) * 1.08;
  geo.userData.portal = { radius, depth, lip: radius / PORTAL_HALF };
  return geo;
}

const hash = (i, k, seed) => {
  const x = Math.sin((i + 1) * (12.9898 + k * 78.233) + seed * 4.1) * 43758.5453;
  return x - Math.floor(x);
};

export function createPortalDroplets({ count = 16, radius = 1.0, seed = 1, blue = false, node = false, material = null } = {}) {
  void node; // (the material says which renderer it is for; a plain one draws on both)
  const geo = new THREE.SphereGeometry(1, 14, 10);
  const mat = material ?? new THREE.MeshBasicMaterial({ color: blue ? 0x3ad0ff : 0x8afa1a, transparent: true, depthWrite: false });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  const lip = radius / PORTAL_HALF;
  const drops = Array.from({ length: count }, (_, i) => ({
    a: hash(i, 1, seed) * Math.PI * 2,
    out: 1.02 + 0.3 * hash(i, 2, seed),
    z: 0.04 + 0.14 * hash(i, 3, seed),
    size: 0.022 + 0.04 * hash(i, 4, seed) ** 1.6,
    // (the way the swirl goes, some quicker than others)
    speed: 0.1 + 0.22 * hash(i, 5, seed),
    bob: hash(i, 6, seed) * Math.PI * 2,
    squash: 0.78 + 0.16 * hash(i, 7, seed),
  }));
  const o = new THREE.Object3D();
  const update = (t, open = 1) => {
    const k = smooth(0.2, 1, open);
    drops.forEach((d, i) => {
      const a = d.a + t * d.speed;
      const r = lip * (d.out + 0.05 * Math.sin(t * (0.9 + d.speed * 3) + d.bob)) * open;
      o.position.set(Math.cos(a) * r, Math.sin(a) * r, lip * d.z * (0.8 + 0.2 * Math.sin(t * 1.7 + d.bob)));
      // (drawn out a little along the way it goes, and breathing as it flies)
      o.rotation.set(0, 0, a + Math.PI / 2);
      const s = lip * d.size * k * (1 + 0.12 * Math.sin(t * 2.3 + d.bob * 2));
      o.scale.set(s * (2 - d.squash), s * d.squash, s * (0.9 + 0.1 * d.squash));
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  update(0, 1);
  return {
    mesh,
    update,
    dispose() {
      geo.dispose();
      if (!material) mat.dispose();
    },
  };
}

export function createPortalTunnelGeometry({ rad = 4.6, len = 150, segs = 64, rings = 32, taper = 0.28, cap = true } = {}) {
  const pos = [];
  const uv = [];
  const index = [];
  // the radius at v (0 the near end, 1 the far mouth) and angle a: narrowing, and softly uneven
  const radiusAt = (v, a) => rad * (1 + (taper - 1) * Math.pow(v, 0.85)) * (1 + 0.045 * Math.sin(v * Math.PI * 2 * 4 + 0.7) + 0.025 * Math.sin(a * 3 + v * 9));
  for (let i = 0; i <= rings; i++) {
    const v = i / rings;
    for (let j = 0; j <= segs; j++) {
      const u = j / segs;
      const a = u * Math.PI * 2;
      const r = radiusAt(v, a);
      pos.push(Math.cos(a) * r, Math.sin(a) * r, -v * len);
      uv.push(u, v);
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * (segs + 1) + j;
      const b = a + segs + 1;
      // (wound so its outside is the front: a BackSide material draws it from within)
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  if (cap) {
    // the far end closed, painted as the mouth’s own light (v = 1)
    // (on vertices of its own, so the wall’s normals are the wall’s)
    const c = pos.length / 3;
    pos.push(0, 0, -len);
    uv.push(0.5, 1);
    for (let j = 0; j <= segs; j++) {
      const a = (j / segs) * Math.PI * 2;
      const r = radiusAt(1, a);
      pos.push(Math.cos(a) * r, Math.sin(a) * r, -len);
      uv.push(j / segs, 1);
    }
    for (let j = 0; j < segs; j++) index.push(c, c + j + 2, c + j + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  // (the seam’s two columns are one: their normals the same, so no line runs down the wall)
  const nrm = geo.attributes.normal;
  for (let i = 0; i <= rings; i++) {
    const a = i * (segs + 1);
    const b = a + segs;
    const x = nrm.getX(a) + nrm.getX(b);
    const y = nrm.getY(a) + nrm.getY(b);
    const z = nrm.getZ(a) + nrm.getZ(b);
    const l = Math.hypot(x, y, z) || 1;
    nrm.setXYZ(a, x / l, y / l, z / l);
    nrm.setXYZ(b, x / l, y / l, z / l);
  }
  geo.computeBoundingSphere();
  geo.userData.portal = { rad, len, taper };
  return geo;
}
