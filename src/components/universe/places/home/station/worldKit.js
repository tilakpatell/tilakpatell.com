// What the Projects station’s rooms share: the sun’s direction, the bay
// layout, the walkable rectangles, and the floor, decal and sign helpers. Part
// of the owner’s reference station’s world.js, converted one for one onto the
// site’s kit.

import * as THREE from 'three';
import { mesh, screenMat } from '../../../../../lib/three/built/kit';

export const SUN = new THREE.Vector3(-0.3, 0.3, -0.9).normalize();

// Bay layout: centre x, which side of the promenade, accent colour.
export const BAYS = {
  bayA: { cx: 36, front: true, accent: 0x9bbc0f, code: 'A', name: 'GAME BOY EMULATOR' },
  bayB: { cx: 58, front: true, accent: 0xffc35a, code: 'B', name: 'OPEN SOURCE' },
  bayC: { cx: 36, front: false, accent: 0x3ee6b0, code: 'C', name: 'GPU CHECKPOINT-RESTART' },
  bayD: { cx: 58, front: false, accent: 0x6aa8ff, code: 'D', name: 'DEVSPACE' },
};

// Walkable rectangles [x0, x1, z0, z1]; the camera must stay inside their union.
export const WALK = [
  [-21, 21, -29.2, 29],
  [20.5, 24, 9.1, 14.9],
  [23.5, 74.5, 8.7, 15.3],
  [31.7, 40.3, 6.8, 9],
  [28.7, 43.3, -5.3, 7.0],
  [53.7, 62.3, 6.8, 9],
  [50.7, 65.3, -5.3, 7.0],
  [31.7, 40.3, 15, 17.2],
  [28.7, 43.3, 17.0, 29.3],
  [53.7, 62.3, 15, 17.2],
  [50.7, 65.3, 17.0, 29.3],
  [73, 75, 9.1, 14.9],
  [74.7, 99.3, -1.3, 25.3],
  [-14.8, 14.8, -36.2, -29],
];

// ── helpers ──
export function floor(ctx, Z, mat, x0, x1, z0, z1) {
  const w = x1 - x0,
    d = z1 - z0,
    g = new THREE.PlaneGeometry(w, d),
    t = mat.userData.tile || 2,
    uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 + uv.getX(i) * w) / t, (z0 + (1 - uv.getY(i)) * d) / t);
  const m = mesh(Z.group, g, mat, (x0 + x1) / 2, 0, (z0 + z1) / 2, { rx: -Math.PI / 2, cast: false, recv: true });
  ctx.floors.push(m);
  return m;
}
export function decal(Z, tex, w, d, x, z, ry = 0, y = 0.006, opts = {}) {
  const m = new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    roughness: opts.rough ?? 0.62,
    metalness: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    opacity: opts.opacity ?? 1,
  });
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-Math.PI / 2);
  const o = mesh(Z.group, g, m, x, y, z, { ry, cast: false, recv: true });
  o.renderOrder = 2;
  return o;
}
// Self-lit sign on a dark backing plate. ry = 0 faces +z.
export function sign(ctx, Z, w, h, x, y, z, ry, tex, boost = 1.5, frame = true) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  Z.group.add(g);
  if (frame) mesh(g, new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.08), ctx.L.blackMetal, 0, 0, -0.05, { cast: false });
  const s = mesh(g, new THREE.PlaneGeometry(w, h), screenMat(tex, boost, { transparent: false, side: THREE.FrontSide }), 0, 0, 0);
  s.material.depthWrite = true;
  return g;
}
export const hex = (c) => '#' + new THREE.Color(c).getHexString();
