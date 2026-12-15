// Furniture, fittings and plants shared by the home stations. Local +z is the front of a piece; ry turns it.
// Everything is built in metres from primitives and lathes, merged per material, and blocks the walker with a circle or two.
import * as THREE from 'three';
import { Builder, mesh, glow, screenMat, hot, TAU } from './kit.js';
import { canvasTex, FONT_D, FONT_M, rng } from './tex.js';

export function grp(parent, x, y, z, ry = 0) { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g); return g; }
const lathe = (pts, seg = 32) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg);
/** Circles along a piece's width so the walker goes round it. */
export function block(ctx, x, z, ry, w, r) { const n = Math.max(1, Math.round(w / (r * 1.4))); for (let i = 0; i < n; i++) { const k = n === 1 ? 0 : -w / 2 + r + (w - 2 * r) * i / (n - 1); ctx.blocks.push([x + Math.cos(ry) * k, 0, z - Math.sin(ry) * k, r]); } }

/** Materials the props share, made once per station. */
export function mats(ctx) {
  if (ctx.PM) return ctx.PM;
  const L = ctx.L, T = ctx.T, mr = { roughnessMap: T.micro.orm, normalMap: T.micro.normalMap, normalScale: new THREE.Vector2(.5, .5) };
  const cloth = c => L.std(T.cloth, { color: c }, .6), hide = c => L.plain({ color: c, metalness: 0, roughness: .5, ...mr }, 1);
  const PM = ctx.PM = {
    cream: cloth(0xd9cfba), sand: cloth(0xb7a688), navy: cloth(0x27344f), wine: cloth(0x6a2a2e), moss: cloth(0x4c5a3a), charcoal: cloth(0x3a3d44),
    tan: hide(0x9a6238), oxblood: hide(0x5a1e1c), black: hide(0x17171a),
    darkwood: L.std(T.planks, { color: 0x8a6a4c }, 1.2), bark: L.std(T.planks, { color: 0x6d5c4a }, .5), oak: L.std(T.planks, { color: 0xe6c9a0 }, 1.2),
    stonePot: L.plain({ color: 0xb9b2a4, metalness: 0, roughness: .78, ...mr }, 1), soil: L.plain({ color: 0x1c1611, metalness: 0, roughness: 1 }, 1),
    brassIn: L.plain({ color: 0xb08d57, metalness: 1, roughness: .3, side: THREE.DoubleSide, ...mr }, 1),
    shadeIn: L.plain({ color: 0xf3e6c8, metalness: 0, roughness: .7, side: THREE.DoubleSide, emissive: 0xffc98a, emissiveIntensity: .55 }, 1),
    paper: L.plain({ color: 0xe9e2d0, metalness: 0, roughness: .8 }, 1),
    mirror: L.plain({ color: 0xdfe3e6, metalness: 1, roughness: .04 }, 0),
    bottle: [0x1f4428, 0x55300f, 0x16283c, 0x7a5a18, 0x4a1018, 0xb4bcb8].map(c => L.phys({ color: c, metalness: 0, roughness: .08, clearcoat: 1, clearcoatRoughness: .04, emissive: c, emissiveIntensity: .04 }, 0)),
    water: L.phys({ color: 0x06181a, metalness: 0, roughness: .03, normalMap: T.micro.normalMap, normalScale: new THREE.Vector2(.25, .25), clearcoat: 1, clearcoatRoughness: .02 }, 0),
  };
  PM.mirror.userData.envI = 1.3; PM.water.userData.envI = 1.8; PM.water.userData.detail = false; PM.mirror.userData.detail = false;
  // plants: a sprig of leaves and a frond, cut out by alpha
  const leafTex = canvasTex(256, 256, c => {
    c.clearRect(0, 0, 256, 256); const R = rng(5);
    for (const [a, l, sh] of [[-1.05, 92, .78], [1.05, 92, .82], [-.5, 112, .95], [.5, 112, 1], [0, 124, 1.1]]) {
      c.save(); c.translate(128, 250); c.rotate(a); const g = c.createLinearGradient(-20, 0, 20, 0), k = sh * (.9 + R() * .2);
      g.addColorStop(0, `rgb(${30 * k | 0},${88 * k | 0},${34 * k | 0})`); g.addColorStop(.5, `rgb(${52 * k | 0},${124 * k | 0},${46 * k | 0})`); g.addColorStop(1, `rgb(${24 * k | 0},${74 * k | 0},${30 * k | 0})`);
      c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-l * .28, -l * .35, -l * .2, -l * .8, 0, -l); c.bezierCurveTo(l * .2, -l * .8, l * .28, -l * .35, 0, 0); c.fill();
      c.strokeStyle = 'rgba(12,40,14,.55)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -l * .94); c.stroke();
      c.strokeStyle = 'rgba(150,200,120,.22)'; c.lineWidth = 1; for (let q = .2; q < .9; q += .14) { c.beginPath(); c.moveTo(0, -l * q); c.lineTo(-l * .14, -l * (q + .1)); c.moveTo(0, -l * q); c.lineTo(l * .14, -l * (q + .1)); c.stroke(); }
      c.restore();
    }
  });
  const frondTex = canvasTex(128, 512, c => {
    c.clearRect(0, 0, 128, 512); c.strokeStyle = '#3c5a26'; c.lineWidth = 3; c.beginPath(); c.moveTo(64, 512); c.lineTo(64, 6); c.stroke();
    for (let y = 496; y > 10; y -= 11) { const t = 1 - y / 512, w = 58 * Math.sin(Math.PI * Math.min(1, .12 + t * .95)) ** .7, k = .75 + (y * 7 % 13) / 40;
      for (const s of [-1, 1]) { c.fillStyle = `rgb(${34 * k | 0},${104 * k | 0},${40 * k | 0})`; c.beginPath(); c.moveTo(64, y); c.quadraticCurveTo(64 + s * w * .5, y - 15, 64 + s * w, y - 9); c.quadraticCurveTo(64 + s * w * .5, y + 1, 64, y + 4); c.fill(); } }
  });
  const leaf = t => { const m = new THREE.MeshStandardMaterial({ map: t, alphaTest: .45, side: THREE.DoubleSide, roughness: .55, metalness: 0 }); m.userData.shared = true; m.userData.envI = .7; return m; };
  PM.leaf = leaf(leafTex); PM.frond = leaf(frondTex);
  return PM;
}

// ------------------------------------------------------------------ seating and tables
export function sofa(ctx, Z, x, z, ry, o = {}) {
  const L = ctx.L, PM = mats(ctx), g = grp(Z.group, x, 0, z, ry), b = new Builder(g), w = o.w || 2.3, d = o.d || .95, up = o.mat || PM.cream, base = o.base || L.walnut, n = Math.max(1, Math.round((w - .36) / .78)), sw = (w - .4) / n;
  b.box(base, w - .06, .1, d - .06, 0, .2, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl(L.brass, .022, .16, sx * (w / 2 - .14), .08, sz * (d / 2 - .14), { seg: 10 });
  for (let i = 0; i < n; i++) { const cx = -w / 2 + .2 + sw * (i + .5); b.box(up, sw - .015, .2, d - .3, cx, .37, .1, { round: .07 }); b.box(up, sw - .015, .44, .2, cx, .68, -d / 2 + .25, { round: .08, rx: -.16 }); }
  for (const s of [-1, 1]) b.box(up, .2, .4, d - .02, s * (w / 2 - .1), .45, 0, { round: .07 });
  b.box(up, w, .52, .17, 0, .51, -d / 2 + .085, { round: .06 });
  if (o.pillow) for (const s of [-1, 1]) b.box(o.pillow, .42, .42, .13, s * (w / 2 - .46), .62, -.02, { round: .06, rx: -.3, ry: s * .25 });
  b.finish(); block(ctx, x, z, ry, w, Math.min(.6, d * .6)); return g;
}
export const armchair = (ctx, Z, x, z, ry, o = {}) => sofa(ctx, Z, x, z, ry, { w: 1.02, d: .92, ...o });
export function roundTable(ctx, Z, x, z, o = {}) {
  const L = ctx.L, g = grp(Z.group, x, 0, z), b = new Builder(g), r = o.r || .55, h = o.h || .72, top = o.top || L.walnut, stem = o.stem || L.brass;
  b.cyl(top, r, .04, 0, h - .02, 0, { seg: 40, tile: 0 }); b.geo(stem, new THREE.TorusGeometry(r, .012, 8, 48), 0, h - .02, 0, { rx: Math.PI / 2 });
  b.geo(stem, lathe([[r * .5, 0], [r * .5, .02], [.06, .05], [.035, .12], [.035, h - .1], [.1, h - .04]], 24));
  b.finish(); ctx.blocks.push([x, 0, z, r + .1]); return g;
}
export function stool(ctx, Z, x, z, o = {}) {
  const L = ctx.L, PM = mats(ctx), g = grp(Z.group, x, 0, z), b = new Builder(g), h = o.h || .76;
  b.cyl(o.seat || PM.tan, .19, .07, 0, h - .035, 0, { seg: 24, tile: 0 }).geo(o.seat || PM.tan, new THREE.TorusGeometry(.165, .035, 8, 24), 0, h - .035, 0, { rx: Math.PI / 2 });
  b.geo(L.brass, lathe([[.2, 0], [.2, .02], [.04, .05], [.025, .1], [.025, h - .08], [.12, h - .07]], 20)).geo(L.brass, new THREE.TorusGeometry(.15, .012, 6, 24), 0, h * .38, 0, { rx: Math.PI / 2 });
  for (let k = 0; k < 3; k++) b.cyl(L.brass, .008, .15, Math.cos(k * TAU / 3) * .075, h * .38, Math.sin(k * TAU / 3) * .075, { rz: Math.PI / 2, ry: -k * TAU / 3, seg: 6 });
  b.finish(); ctx.blocks.push([x, 0, z, .26]); return g;
}
export function bench(ctx, Z, x, z, ry, o = {}) {
  const L = ctx.L, PM = mats(ctx), g = grp(Z.group, x, 0, z, ry), b = new Builder(g), w = o.w || 2.2, n = Math.round(w / .55);
  b.box(o.base || L.walnut, w, .1, .5, 0, .36, 0); for (const s of [-1, 1]) b.box(o.leg || L.brass, .05, .34, .44, s * (w / 2 - .18), .17, 0);
  for (let i = 0; i < n; i++) b.box(o.mat || PM.tan, w / n - .012, .1, .47, -w / 2 + w / n * (i + .5), .46, 0, { round: .04 });
  b.finish(); block(ctx, x, z, ry, w, .34); return g;
}
/** A rug lying on the floor. */
export function rug(ctx, Z, mat, x, z, w, d, ry = 0) { const g = grp(Z.group, x, 0, z, ry); mesh(g, new THREE.BoxGeometry(w, .016, d), mat, 0, .009, 0, { cast: false }).geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (i % 2 ? d : w) / (mat.userData.tile || 1); }); return g; }

// ------------------------------------------------------------------ lamps
/** A lamp hung from the ceiling at yTop down to y. Returns the bulb's position. */
export function pendant(ctx, Z, x, y, z, yTop, o = {}) {
  const L = ctx.L, PM = mats(ctx), g = grp(Z.group, x, y, z), b = new Builder(g), r = o.r || .2, c = o.c ?? 0xffc98a;
  b.cyl(L.blackMetal, .006, yTop - y - .1, 0, (yTop - y) / 2 + .1, 0, { seg: 6, cast: false }).cyl(L.brass, .05, .03, 0, yTop - y - .015, 0, { seg: 16 });
  b.geo(o.shade || PM.brassIn, lathe([[.03, .2], [.045, .14], [r * .7, .06], [r, -.06], [r * 1.02, -.08]], 28), 0, 0, 0, { cast: false });
  b.geo(glow(c, o.i ?? 9), new THREE.SphereGeometry(r * .3, 14, 10), 0, -.01, 0, { cast: false });
  b.finish(); return [x, y - .12, z];
}
export function floorLamp(ctx, Z, x, z, o = {}) {
  const L = ctx.L, PM = mats(ctx), g = grp(Z.group, x, 0, z), b = new Builder(g), h = o.h || 1.65;
  b.geo(L.brass, lathe([[.17, 0], [.17, .02], [.03, .045], [.014, .1], [.014, h - .3]], 20));
  b.geo(PM.shadeIn, new THREE.CylinderGeometry(.16, .22, .3, 28, 1, true), 0, h - .16, 0, { cast: false }).geo(glow(o.c ?? 0xffc98a, 5), new THREE.SphereGeometry(.05, 10, 8), 0, h - .16, 0, { cast: false });
  b.finish(); ctx.blocks.push([x, 0, z, .24]); return [x, h - .1, z];
}
/** A wall light: a brass arm with an upturned glowing cup. (x, y, z) is on the wall; ry faces into the room. */
export function sconce(ctx, b, x, y, z, ry, o = {}) {
  const L = ctx.L, dx = Math.sin(ry) * .16, dz = Math.cos(ry) * .16;
  b.box(L.brass, .1, .3, .03, x + dx * .1, y, z + dz * .1, { ry }).box(L.brass, .025, .025, .16, x + dx * .5, y - .06, z + dz * .5, { ry });
  b.geo(o.cup || L.brass, lathe([[.02, 0], [.07, .02], [.09, .16]], 16), x + dx, y - .06, z + dz).cyl(glow(o.c ?? 0xffd9a0, o.i ?? 6), .075, .01, x + dx, y + .09, z + dz, { seg: 16, cast: false });
}

// ------------------------------------------------------------------ plants
/** Leaf cards over an ellipsoid: [rx, ry, rz] radii, `n` sprigs of `size` metres. */
function foliage(R, rad, n, size, lift = .25) {
  const pos = [], nor = [], uv = [], v = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const th = R() * TAU, ph = Math.acos(1 - R() * 1.7), k = .55 + R() * .45; v.set(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th));
    const p = new THREE.Vector3(v.x * rad[0] * k, v.y * rad[1] * k, v.z * rad[2] * k);
    u.copy(v).addScaledVector(up, lift + R() * .5).add(q.set(R() - .5, R() - .5, R() - .5).multiplyScalar(.9)).normalize();   // the sprig grows out and up
    w.crossVectors(u, q.set(R() - .5, R() - .5, R() - .5)).normalize(); const nn = new THREE.Vector3().crossVectors(w, u).normalize(), s = size * (.7 + R() * .6), hw = s * .5;
    const a = p.clone().addScaledVector(w, -hw), b = p.clone().addScaledVector(w, hw), c = b.clone().addScaledVector(u, s), d = a.clone().addScaledVector(u, s);
    for (const [P, U] of [[a, [0, 0]], [b, [1, 0]], [c, [1, 1]], [a, [0, 0]], [c, [1, 1]], [d, [0, 1]]]) { pos.push(P.x, P.y, P.z); nor.push(nn.x * .4 + v.x * .6, nn.y * .4 + v.y * .6 + .25, nn.z * .4 + v.z * .6); uv.push(U[0], U[1]); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.normalizeNormals(); return g;
}
/** A frond: a ribbon that rises at `lift` and bends over by `arch` along its length. Grows along +x. */
function frondGeo(len, wid, lift, arch, twist = 0) {
  const n = 8, pos = [], uv = [], idx = []; let x = 0, y = 0;
  for (let i = 0; i <= n; i++) { const t = i / n, a = lift - arch * t * t, hw = wid * .5; if (i) { x += Math.cos(lift - arch * (t - .5 / n) ** 2) * len / n; y += Math.sin(lift - arch * (t - .5 / n) ** 2) * len / n; }
    const sag = Math.sin(t * Math.PI) * wid * .12; pos.push(x, y - sag + Math.sin(twist) * hw * t, -hw, x, y - sag - Math.sin(twist) * hw * t, hw); uv.push(0, t, 1, t); if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); void a; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function fronds(b, PM, R, x, y, z, n, len, wid, o = {}) {
  for (let i = 0; i < n; i++) { const ring = i / n < .45 ? 0 : 1; b.geo(PM.frond, frondGeo(len * (.75 + R() * .4) * (ring ? 1 : .8), wid, (ring ? .55 : 1.15) + R() * .3 + (o.lift || 0), (ring ? 1.5 : 1.0) + R() * .5, (R() - .5) * .5), x, y, z, { ry: i * TAU / n * 2.4 + R() * .5 }); }
}
function pot(b, PM, mat, r, h, y = 0, x = 0, z = 0) {
  b.geo(mat, lathe([[r * .62, 0], [r * .7, .03], [r * .98, h * .8], [r * 1.06, h * .9], [r * 1.06, h], [r * .92, h], [r * .9, h * .9]], 28), x, y, z); b.cyl(PM.soil, r * .9, .02, x, y + h * .9, z, { seg: 20, cast: false });
}
/** A potted plant. kind: 'palm' (trunk and fronds), 'fern' (fronds from the pot), 'bush' (clipped leaves). */
export function plant(ctx, Z, x, z, o = {}) {
  const L = ctx.L, PM = mats(ctx), g = grp(Z.group, x, o.y || 0, z, o.ry || 0), b = new Builder(g), R = rng(o.seed || (Math.abs(x * 31 + z * 17) | 0) + 3), kind = o.kind || 'palm', r = o.r || .34, h = o.h || .5, pm = o.pot || PM.stonePot;
  pot(b, PM, pm, r, h);
  if (kind === 'palm') {
    const th = o.trunk || 1.5, lean = (R() - .5) * .16; let px = 0, py = h * .9, pz = 0;
    for (let k = 0; k < 6; k++) { const hh = th / 6; b.cyl(PM.bark, .05 - k * .004, hh + .02, px, py + hh / 2, pz, { r2: .046 - k * .004, seg: 10, rz: lean * k * .35 }); px -= Math.sin(lean * k * .35) * hh; py += hh; }
    fronds(b, PM, R, px, py - .04, pz, o.n || 13, o.len || 1.25, .46);
  } else if (kind === 'fern') fronds(b, PM, R, 0, h * .85, 0, o.n || 16, o.len || .8, .3, { lift: .1 });
  else { const s = o.size || .7; b.geo(PM.leaf, foliage(R, [s * .62, s * .6, s * .62], o.n || 260, .26), 0, h + s * .45, 0); b.cyl(PM.bark, .03, s * .5, 0, h + s * .2, 0, { seg: 8 }); }
  b.finish(); if (o.block !== false) ctx.blocks.push([x, 0, z, r + .22]); return g;
}
/** A tree in the ground: trunk, limbs and a canopy of leaf cards. */
export function tree(ctx, Z, x, z, o = {}) {
  const PM = mats(ctx), g = grp(Z.group, x, o.y || 0, z, o.ry || 0), b = new Builder(g), R = rng(o.seed || 9), H = o.h || 4.6, r0 = o.r || .16;
  let p = new THREE.Vector3(0, 0, 0), dir = new THREE.Vector3((R() - .5) * .16, 1, (R() - .5) * .16).normalize(); const tips = [], q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const limb = (a, d, len, ra, rb) => { const m = a.clone().addScaledVector(d, len / 2); q.setFromUnitVectors(up, d); const e = new THREE.Euler().setFromQuaternion(q, 'YXZ'); b.cyl(PM.bark, ra, len * 1.04, m.x, m.y, m.z, { r2: rb, seg: 10, rx: e.x, ry: e.y, rz: e.z, tile: .5 }); return a.clone().addScaledVector(d, len); };
  b.geo(PM.bark, new THREE.ConeGeometry(r0 * 1.9, .34, 10, 1, true), 0, .15, 0);
  const th = H * .46; for (let k = 0; k < 3; k++) { p = limb(p, dir, th / 3, r0 * (1 - k * .14), r0 * (1 - (k + 1) * .14)); dir.add(new THREE.Vector3((R() - .5) * .22, 0, (R() - .5) * .22)).normalize(); }
  const nb = o.limbs || 5;
  for (let k = 0; k < nb; k++) { const a = k * TAU / nb + R() * .6, d = new THREE.Vector3(Math.cos(a) * .7, .62 + R() * .3, Math.sin(a) * .7).normalize(), e = limb(p.clone().addScaledVector(dir, -R() * th * .18), d, H * (.2 + R() * .1), r0 * .5, r0 * .26);
    tips.push(limb(e, d.clone().add(new THREE.Vector3(0, .5, 0)).normalize(), H * .14, r0 * .26, r0 * .12)); tips.push(e); }
  tips.push(limb(p, dir, H * .26, r0 * .56, r0 * .2));
  const cr = o.crown || H * .2; for (const t of tips) b.geo(PM.leaf, foliage(R, [cr * (.8 + R() * .4), cr * (.62 + R() * .25), cr * (.8 + R() * .4)], o.leaves || 150, o.leaf || .34), t.x, t.y + cr * .1, t.z);
  b.finish(); if (o.block !== false) ctx.blocks.push([x, 0, z, r0 + .25]); return g;
}
/** Ground cover inside a bed: ferns, low shrubs, rocks, flowers. Adds to the builder `b` (local coords). */
export function bedPlanting(ctx, b, R, cx, y, cz, r, o = {}) {
  const PM = mats(ctx), L = ctx.L;
  for (let k = 0; k < (o.ferns ?? 4); k++) { const a = R() * TAU, d = r * (.45 + R() * .4); fronds(b, PM, R, cx + Math.cos(a) * d, y, cz + Math.sin(a) * d, 11, .55 + R() * .25, .22, { lift: .15 }); }
  for (let k = 0; k < (o.shrubs ?? 2); k++) { const a = R() * TAU, d = r * (.4 + R() * .4), s = .34 + R() * .2; b.geo(PM.leaf, foliage(R, [s, s * .8, s], 130, .2), cx + Math.cos(a) * d, y + s * .55, cz + Math.sin(a) * d); }
  for (let k = 0; k < (o.rocks ?? 3); k++) { const a = R() * TAU, d = r * (.5 + R() * .42), s = .14 + R() * .2, gg = new THREE.IcosahedronGeometry(s, 1); const P = gg.attributes.position; for (let i = 0; i < P.count; i++) { const n = 1 + Math.sin(P.getX(i) * 31 + P.getY(i) * 17 + P.getZ(i) * 23 + k) * .16; P.setXYZ(i, P.getX(i) * n, P.getY(i) * n * .62, P.getZ(i) * n); } gg.computeVertexNormals(); b.geo(PM.stonePot, gg, cx + Math.cos(a) * d, y + s * .22, cz + Math.sin(a) * d, { ry: R() * 6 }); }
  const fl = o.flowers || [0xf2e9c8, 0xe8a8c0, 0xf4d06a], bloom = c => PM['fl' + c] || (PM['fl' + c] = L.plain({ color: c, roughness: .7, metalness: 0 }));
  for (let k = 0; k < (o.blooms ?? 26); k++) { const a = R() * TAU, d = r * (.2 + R() * .72), hh = .16 + R() * .2, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; b.cyl(PM.bark, .004, hh, x, y + hh / 2, z, { seg: 4, cast: false }); b.geo(bloom(fl[k % fl.length]), new THREE.SphereGeometry(.028 + R() * .014, 7, 5), x, y + hh, z, { sy: .6 }); }
}

// ------------------------------------------------------------------ fittings
export function barrel(ctx, Z, x, z, o = {}) {
  const L = ctx.L, PM = mats(ctx), g = grp(Z.group, x, o.y || 0, z, o.ry || 0), b = new Builder(g), h = o.h || .95, r = o.r || .32;
  const pr = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pr.push([r * (.8 + .2 * Math.sin(t * Math.PI)), t * h]); } pr.unshift([0, 0]); pr.push([r * .8 - .03, h - .03], [0, h - .03]);
  b.geo(PM.darkwood, lathe(pr, 24)); for (const t of [.1, .3, .7, .9]) b.geo(L.blackMetal, new THREE.TorusGeometry(r * (.8 + .2 * Math.sin(t * Math.PI)) + .004, .012, 6, 28), 0, t * h, 0, { rx: Math.PI / 2, sy: 1 });
  b.finish(); if (!o.y) ctx.blocks.push([x, 0, z, r + .15]); return g;
}
/** Rows of bottles along +x on a shelf at (x, y, z); adds to builder b. */
export function bottles(ctx, b, R, x0, x1, y, z, o = {}) {
  const PM = mats(ctx), L = ctx.L; let x = x0 + .06;
  while (x < x1 - .06) { const r = .034 + R() * .014, h = .2 + R() * .14, m = PM.bottle[Math.floor(R() * PM.bottle.length)];
    b.geo(m, lathe([[0, 0], [r, 0], [r, h * .58], [r * .36, h * .78], [r * .32, h], [0, h]], 12), x, y, z + (R() - .5) * .03); b.cyl(R() < .5 ? L.brass : L.blackMetal, r * .36, .018, x, y + h + .009, z, { seg: 8 }); x += r * 2 + .018 + R() * .03; if (R() < (o.gap ?? .12)) x += .12; }
}
/** A fluted column with a brass foot and collar; adds to builder b. */
export function column(ctx, b, x, z, h, o = {}) {
  const L = ctx.L, r = o.r || .32, shaft = o.shaft, metal = o.metal || L.brass, y0 = o.y || 0;
  b.cyl(metal, r * 1.35, .1, x, y0 + .05, z, { seg: 32 }).cyl(metal, r * 1.18, .1, x, y0 + .15, z, { seg: 32 }).cyl(shaft, r, h - .5, x, y0 + h / 2 - .05, z, { r2: r * .9, seg: 20 });
  b.cyl(metal, r * 1.02, .08, x, y0 + h - .34, z, { seg: 32 }).geo(metal, lathe([[r * .92, 0], [r * 1.04, .04], [r * 1.34, .2], [r * 1.4, .26]], 32), x, y0 + h - .28, z);
  if (o.block !== false) ctx.blocks.push([x, 0, z, r + .22]);
}
/** A usable pedestal console with an angled screen. fn runs on E; label is the prompt. */
export function consoleStand(ctx, Z, x, z, ry, accent, title, sub, label, fn, o = {}) {
  const L = ctx.L, g = grp(Z.group, x, 0, z, ry), body = o.body || L.brushedDark, trim = o.trim || L.blackMetal;
  mesh(g, new THREE.BoxGeometry(.74, .96, .46), body, 0, .48, 0); mesh(g, new THREE.BoxGeometry(.9, .05, .6), trim, 0, .03, 0);
  mesh(g, new THREE.BoxGeometry(.92, .07, .6), trim, 0, 1.04, .04, { rx: .55 }); mesh(g, new THREE.BoxGeometry(.76, .02, .02), glow(accent, 4), 0, .86, .235, { cast: false });
  const tex = canvasTex(512, 320, (c, w, h) => {
    c.fillStyle = '#060a0f'; c.fillRect(0, 0, w, h); c.fillStyle = accent; c.fillRect(0, 0, w, 10); c.textAlign = 'center';
    let s = 64; c.font = `700 ${s}px ${FONT_D}`; while (c.measureText(title).width > w - 40 && s > 24) { s -= 2; c.font = `700 ${s}px ${FONT_D}`; }
    c.fillStyle = '#f2f6fa'; c.fillText(title, w / 2, 128); c.fillStyle = '#9fb3c6'; c.font = `500 28px ${FONT_M}`; c.fillText(sub, w / 2, 190);
    c.strokeStyle = accent; c.lineWidth = 4; c.strokeRect(w / 2 - 90, 226, 180, 62); c.fillStyle = accent; c.font = `600 34px ${FONT_M}`; c.fillText('USE', w / 2, 270);
  });
  const s = mesh(g, new THREE.PlaneGeometry(.8, .5), screenMat(tex, 1.5, { transparent: false, side: THREE.FrontSide }), 0, 1.083, .06, { rx: -Math.PI / 2 + .55, cast: false }); s.material.depthWrite = true;
  ctx.blocks.push([x, 0, z, .7]); hot(ctx, Z.name, g, [1.1, 1.5, .9], [0, .8, 0], label, fn, o.range || 8); return g;
}
/** A brass refractor on a walnut tripod, aimed along local +z and up by `tilt`. */
export function telescope(ctx, Z, x, z, ry, o = {}) {
  const L = ctx.L, PM = mats(ctx), g = grp(Z.group, x, 0, z, ry), b = new Builder(g), tilt = o.tilt ?? .32, hy = 1.42, q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const strut = (m, a, c, r) => { const A = new THREE.Vector3(...a), C = new THREE.Vector3(...c), d = C.clone().sub(A), l = d.length(); q.setFromUnitVectors(up, d.normalize()); const e = new THREE.Euler().setFromQuaternion(q, 'YXZ'), mid = A.add(C).multiplyScalar(.5); b.cyl(m, r, l, mid.x, mid.y, mid.z, { seg: 12, rx: e.x, ry: e.y, rz: e.z, tile: 0 }); };
  for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + .5; strut(PM.darkwood, [Math.cos(a) * .62, 0, Math.sin(a) * .62], [Math.cos(a) * .05, hy - .12, Math.sin(a) * .05], .024); b.cyl(L.brass, .034, .05, Math.cos(a) * .62, .025, Math.sin(a) * .62, { seg: 10 }); strut(L.brass, [Math.cos(a) * .34, .62, Math.sin(a) * .34], [0, .5, 0], .008); }
  b.cyl(L.brass, .07, .12, 0, hy - .08, 0, { seg: 16 }).box(L.brass, .05, .16, .13, 0, hy + .04, 0);
  const dir = [0, Math.sin(tilt), Math.cos(tilt)], P = k => [0, hy + .12 + dir[1] * k, dir[2] * k];
  strut(L.brass, P(-.62), P(.7), .052); strut(L.brass, P(.66), P(.82), .066); strut(L.blackMetal, P(.82), P(.83), .058); strut(L.brass, P(-.74), P(-.62), .034); strut(L.blackMetal, P(-.8), P(-.74), .026);
  for (const k of [-.4, .05, .5]) strut(PM.darkwood, P(k - .11), P(k + .11), .056);
  const F = k => [.085, hy + .2 + dir[1] * k, dir[2] * k]; strut(L.brass, F(-.2), F(.26), .016);
  b.finish(); ctx.blocks.push([x, 0, z, .62]); return g;
}
/** A lathe-turned urn or vase; adds to builder b. */
export function urn(b, mat, x, y, z, s = 1) { b.geo(mat, lathe([[.0, 0], [.11, 0], [.12, .02], [.06, .06], [.16, .2], [.2, .36], [.16, .5], [.09, .56], [.12, .62], [.1, .62], [.07, .56]].map(p => [p[0] * s, p[1] * s]), 24), x, y, z); }
/** A small stack of books; adds to builder b. */
export function books(ctx, b, R, x, y, z, n = 3) { const L = ctx.L, cols = [L.pBlue, L.pRed, L.pOlive, L.pSand, L.pDark, L.pGreen]; let yy = y; for (let i = 0; i < n; i++) { const h = .025 + R() * .02; b.box(cols[Math.floor(R() * cols.length)], .2 + R() * .05, h, .14 + R() * .03, x, yy + h / 2, z, { ry: (R() - .5) * .5 }); yy += h; } return yy; }
/** A 1.8 m figure in a pressure suit, for scale; o.vest colours the vest. */
export function figure(ctx, parent, x, z, ry, o = {}) {
  const L = ctx.L, g = grp(parent, x, 0, z, ry), b = new Builder(g), suit = L.plain({ color: 0xd8d4e6, metalness: 0, roughness: .62 }, 1), vest = L.plain({ color: o.vest ?? 0xc7b8ff, metalness: 0, roughness: .5, emissive: o.vest ?? 0xc7b8ff, emissiveIntensity: .08 }, 1);
  for (const s of [-1, 1]) b.cyl(suit, .085, .86, s * .11, .43, 0, { r2: .07, seg: 12 }).box(L.blackMetal, .13, .08, .28, s * .11, .04, .04, { round: .03 }).cyl(suit, .055, .62, s * .25, 1.12, 0, { rz: s * .12, seg: 10 }).geo(L.blackMetal, new THREE.SphereGeometry(.06, 10, 8), s * .29, .8, 0);
  b.box(suit, .4, .62, .24, 0, 1.18, 0, { round: .09 }).box(vest, .42, .42, .26, 0, 1.24, 0, { round: .08 }).cyl(suit, .05, .08, 0, 1.53, 0, { seg: 10 }).geo(L.whiteGloss, new THREE.SphereGeometry(.13, 20, 14), 0, 1.66, 0).box(L.blackGloss, .2, .08, .06, 0, 1.68, .1, { round: .03 });
  b.finish(); ctx.blocks.push([x, 0, z, .4]); return g;
}
