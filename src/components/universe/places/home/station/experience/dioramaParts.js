// The helpers the Experience station’s working models share (./dioramas.js,
// ./dioramasMore.js): his runner’s, from the head of his
// stations/experience_dioramas.js, on the site’s kit. A canvas redrawn while
// running is redrawn only while the eye is near (his ctx.camera within 24 m
// is the stage’s ctx.eye, in the station’s own frame).
//
//   live(w, h) → { c, tex, w, h };  every(ctx, Z, g, hz, fn);  lit(tex, boost);  soft(colour, opacity, k);
//   fx(ctx, mesh) → mesh, kept out of the contact shade;  lathe(points);  table(b, top, leg, w, d, h, x, z, ry);
//   monitor(g, b, M, tex, x, y, z, ry, w, h, boost) → the screen;  hash(n) → [0, 1)

import * as THREE from 'three';
import { mesh } from '../../../../../../lib/three/built/kit';

const V = new THREE.Vector3();
export const live = (w, h) => {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const c = cv.getContext('2d'),
    tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { c, tex, w, h };
};
// (near the eye: his camera within 24 m, in the station’s own frame)
const near = (ctx, g, d = 24) => !!ctx.eye && ctx.scene.worldToLocal(g.getWorldPosition(V)).distanceToSquared(ctx.eye) < d * d;
/** Run fn `hz` times a second while the eye is near. */
export const every = (ctx, Z, g, hz, fn) => {
  let last = -1;
  Z.tick.push((t) => {
    const k = Math.floor(t * hz);
    if (k === last) return;
    last = k;
    if (near(ctx, g)) fn(t, k);
  });
};
export const lit = (tex, boost = 1.2) =>
  new THREE.MeshBasicMaterial({
    map: tex,
    color: new THREE.Color(boost, boost, boost),
  });
export const soft = (c, op, k = 1) =>
  new THREE.MeshBasicMaterial({
    color: new THREE.Color(c).multiplyScalar(k),
    transparent: true,
    opacity: op,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
export const fx = (ctx, m) => {
  ctx.noAO.push(m);
  return m;
};
export const lathe = (pts) =>
  new THREE.LatheGeometry(
    pts.map((p) => new THREE.Vector2(p[0], p[1])),
    24,
  );
export const table = (b, top, leg, w, d, h, x, z, ry = 0) => {
  b.box(top, w, 0.045, d, x, h - 0.022, z, { ry });
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const lx = sx * (w / 2 - 0.06),
        lz = sz * (d / 2 - 0.06);
      b.cyl(leg, 0.02, h - 0.045, x + Math.cos(ry) * lx + Math.sin(ry) * lz, (h - 0.045) / 2, z - Math.sin(ry) * lx + Math.cos(ry) * lz, { seg: 8 });
    }
};
/** A flat screen on a stand, standing on a surface at height y. Returns the screen mesh. */
export function monitor(g, b, M, tex, x, y, z, ry, w, h, boost) {
  const fx_ = Math.sin(ry),
    fz = Math.cos(ry);
  b.box(M.ink, w + 0.04, h + 0.04, 0.03, x, y + 0.14 + h / 2, z, {
    ry,
    round: 0.008,
  })
    .cyl(M.ink, 0.015, 0.16, x - fx_ * 0.03, y + 0.08, z - fz * 0.03, {
      seg: 8,
    })
    .box(M.ink, 0.2, 0.012, 0.14, x, y + 0.006, z, { ry });
  return mesh(g, new THREE.PlaneGeometry(w, h), lit(tex, boost), x + fx_ * 0.017, y + 0.14 + h / 2, z + fz * 0.017, { ry, cast: false });
}
export const hash = (n) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};
