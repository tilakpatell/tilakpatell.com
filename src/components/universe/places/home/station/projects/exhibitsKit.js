// The pieces the Projects station’s exhibits share: each bay’s exhibit group,
// the live canvas, the plaque totem, the plinth, the standing screen, the
// hologram plane and the lamp rig. Part of the owner’s reference station’s
// exhibits.js, converted one for one onto the site’s kit.

import * as THREE from 'three';
import { makeCanvas } from '../../../../../../lib/canvas';
import { mesh, glow, screenMat, boxGeo, canvasTex, wrapText, FONT_D, FONT_M } from '../../../../../../lib/three/built/kit';
import { BAYS } from './world';
import { STOPS } from './data';

export const stop = (id) => STOPS.find((s) => s.id === id);

export function exGroup(ctx, key) {
  const B = BAYS[key],
    Z = ctx.zones[key],
    g = new THREE.Group(),
    zc = B.front ? 0.7 : 23.3;
  g.position.set(B.cx, 0, zc);
  g.rotation.y = B.front ? 0 : Math.PI;
  Z.group.add(g);
  g.userData.W = (x, y, z) => (B.front ? [B.cx + x, y, zc + z] : [B.cx - x, y, zc - z]);
  ctx.noProbe.push(g);
  return g;
}
// Canvas that redraws at a fixed rate while its zone is live.
export function live(Z, w, h, fps, draw, nearest = false) {
  const c = makeCanvas(w, h);
  const x = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (nearest) {
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
  } else tex.anisotropy = 4;
  let last = -9;
  draw(x, w, h, 0);
  Z.tick.push((t) => {
    if (t - last < (Z.slow || 1) / fps) return;
    last = t;
    draw(x, w, h, t);
    tex.needsUpdate = true;
  });
  return tex;
}
function drawPlaque(c, w, h, info) {
  c.fillStyle = '#060a0f';
  c.fillRect(0, 0, w, h);
  c.fillStyle = info.accent;
  c.fillRect(0, 0, w, 12);
  c.fillRect(56, 150, 8, 118);
  c.fillStyle = info.accent;
  c.font = `500 30px ${FONT_M}`;
  c.fillText(info.kicker.toUpperCase(), 56, 96);
  c.fillStyle = '#f2f6fa';
  c.font = `700 92px ${FONT_D}`;
  let size = 92;
  while (c.measureText(info.title).width > w - 150 && size > 50) {
    size -= 4;
    c.font = `700 ${size}px ${FONT_D}`;
  }
  c.fillText(info.title, 86, 240);
  c.font = `500 30px ${FONT_M}`;
  let x = 56;
  const y0 = 318;
  for (const s of info.stack) {
    const tw = c.measureText(s).width + 28;
    if (x + tw > w - 40) break;
    c.strokeStyle = info.accent;
    c.globalAlpha = 0.7;
    c.lineWidth = 2;
    c.strokeRect(x, y0, tw, 48);
    c.globalAlpha = 1;
    c.fillStyle = '#dfe8f0';
    c.fillText(s, x + 14, y0 + 34);
    x += tw + 12;
  }
  c.fillStyle = '#c6d2de';
  c.font = `500 35px ${FONT_D}`;
  let y = 440;
  for (const l of info.lines) {
    c.fillStyle = info.accent;
    c.fillRect(56, y - 22, 12, 12);
    c.fillStyle = '#c6d2de';
    y = wrapText(c, l, 88, y, w - 150, 46) + 20;
  }
}
export function totem(ctx, parent, info, x, z, ry, w = 2.5) {
  const L = ctx.L,
    lines = info.lines.reduce((n, l) => n + Math.ceil(l.length / 46), 0),
    ch = Math.max(640, 470 + lines * 46 + info.lines.length * 20),
    h = (w * ch) / 1024;
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  parent.add(g);
  mesh(g, boxGeo(w + 0.12, h + 0.12, 0.07), L.blackMetal, 0, 0.95 + h / 2, 0);
  for (const s of [-1, 1]) mesh(g, boxGeo(0.07, 0.95, 0.07), L.steel, s * (w / 2 - 0.25), 0.475, 0);
  mesh(g, boxGeo(w * 0.85, 0.04, 0.5), L.brushedDark, 0, 0.02, 0);
  mesh(g, new THREE.BoxGeometry(w + 0.12, 0.03, 0.03), glow(info.accent, 3), 0, 0.93, 0.03);
  const s = mesh(
    g,
    new THREE.PlaneGeometry(w, h),
    screenMat(
      canvasTex(1024, ch, (c) => drawPlaque(c, 1024, ch, info)),
      1.25,
      { transparent: false, side: THREE.FrontSide },
    ),
    0,
    0.95 + h / 2,
    0.04,
  );
  s.material.depthWrite = true;
  return g;
}
export function plinth(b, L, accent, r, h, x, z) {
  b.cyl(L.brushedDark, r, h, x, h / 2, z, { seg: 64, tile: 1 });
  b.cyl(L.blackGloss, r - 0.12, 0.02, x, h + 0.005, z, { seg: 64 });
  b.cyl(glow(accent, 3), r + 0.012, 0.035, x, h * 0.55, z, { seg: 64, open: true });
}
export function standScreen(ctx, parent, tex, w, h, x, y, z, ry, accent) {
  const L = ctx.L,
    g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  parent.add(g);
  mesh(g, boxGeo(w + 0.14, h + 0.14, 0.08), L.blackMetal, 0, y, 0);
  mesh(g, boxGeo(0.12, y - h / 2, 0.12), L.brushedDark, 0, (y - h / 2) / 2, -0.05);
  mesh(g, new THREE.CylinderGeometry(0.5, 0.56, 0.06, 32), L.brushedDark, 0, 0.03, -0.05);
  mesh(g, new THREE.BoxGeometry(w + 0.14, 0.03, 0.03), glow(accent, 3), 0, y - h / 2 - 0.09, 0.03);
  const s = mesh(g, new THREE.PlaneGeometry(w, h), screenMat(tex, 1.3, { transparent: false, side: THREE.FrontSide }), 0, y, 0.045);
  s.material.depthWrite = true;
  return g;
}
export const holo = (ctx, parent, tex, w, h, x, y, z, ry = 0, boost = 1.5) => {
  const m = mesh(parent, new THREE.PlaneGeometry(w, h), screenMat(tex, boost), x, y, z, { ry });
  ctx.noAO.push(m);
  return m;
};
export const rig = (g, spots, points = []) => ({
  spots: spots.map((s) => ({ ...s, p: g.userData.W(...s.p), t: g.userData.W(...s.t) })),
  points: points.map((p) => ({ ...p, p: g.userData.W(...p.p) })),
});
