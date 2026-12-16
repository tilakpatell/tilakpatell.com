// Furniture, fittings and plants the home stations share: the owner’s (his
// runner’s props.js), sum for sum, onto the site’s builder and library.
// Local +z is the front of a piece; ry turns it. Everything is built in
// metres from primitives and lathes, merged a material, and blocks the
// walker with a circle or two (ctx.blocks: [x, y, z, r]).
//
//   grp(parent, x, y, z, ry) → a group stood there;  block(ctx, x, z, ry, w, r): circles along a piece’s width (pure but for ctx.blocks)
//   mats(ctx) → the props’ materials, made once a station (cloth, hide, woods, stone, brass, the leaves …)
//   sofa, armchair, roundTable, stool, bench, rug, pendant, floorLamp, sconce, plant, tree, bedPlanting,
//   barrel, bottles, column, consoleStand, telescope, urn, books, figure: each his, by his name and arguments
//
// What differs from his, said where it is: the water’s ripple moves a copy of
// the shared fine normal, not the one every plain metal wears; nothing round
// has fewer sides than the house style’s (a sphere sixteen by twelve).

import * as THREE from 'three';
import { createBuilder, mesh } from './builder';
import { glow, screenMat } from './library';
import { canvasTex, FONT_D, FONT_M } from './signs';
import { seeded } from './paint';
import { hot, TAU } from './hot';

export function grp(parent, x, y, z, ry = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  parent.add(g);
  return g;
}
const lathe = (pts, seg = 32) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg);
/** Circles along a piece's width so the walker goes round it. */
export function block(ctx, x, z, ry, w, r) {
  const n = Math.max(1, Math.round(w / (r * 1.4)));
  for (let i = 0; i < n; i++) {
    const k = n === 1 ? 0 : -w / 2 + r + ((w - 2 * r) * i) / (n - 1);
    ctx.blocks.push([x + Math.cos(ry) * k, 0, z - Math.sin(ry) * k, r]);
  }
}

/** Materials the props share, made once per station. */
export function mats(ctx) {
  if (ctx.PM) return ctx.PM;
  const L = ctx.L,
    T = ctx.T,
    mr = { roughnessMap: T.micro.orm, normalMap: T.micro.normalMap, normalScale: new THREE.Vector2(0.5, 0.5) };
  const cloth = (c) => L.std(T.cloth, { color: c }, 0.6),
    hide = (c) => L.plain({ color: c, metalness: 0, roughness: 0.5, ...mr }, 1);
  // (the water’s ripple slides its normal: its own copy of the fine one, so the metals’ stays put)
  const ripple = T.micro.normalMap.clone();
  ripple.needsUpdate = true;
  L.own?.(ripple);
  const PM = (ctx.PM = {
    cream: cloth(0xd9cfba),
    sand: cloth(0xb7a688),
    navy: cloth(0x27344f),
    wine: cloth(0x6a2a2e),
    moss: cloth(0x4c5a3a),
    charcoal: cloth(0x3a3d44),
    tan: hide(0x9a6238),
    oxblood: hide(0x5a1e1c),
    black: hide(0x17171a),
    darkwood: L.std(T.planks, { color: 0x8a6a4c }, 1.2),
    bark: L.std(T.planks, { color: 0x6d5c4a }, 0.5),
    oak: L.std(T.planks, { color: 0xe6c9a0 }, 1.2),
    stonePot: L.plain({ color: 0xb9b2a4, metalness: 0, roughness: 0.78, ...mr }, 1),
    soil: L.plain({ color: 0x1c1611, metalness: 0, roughness: 1 }, 1),
    brassIn: L.plain({ color: 0xb08d57, metalness: 1, roughness: 0.3, side: THREE.DoubleSide, ...mr }, 1),
    shadeIn: L.plain({ color: 0xf3e6c8, metalness: 0, roughness: 0.7, side: THREE.DoubleSide, emissive: 0xffc98a, emissiveIntensity: 0.55 }, 1),
    paper: L.plain({ color: 0xe9e2d0, metalness: 0, roughness: 0.8 }, 1),
    mirror: L.plain({ color: 0xdfe3e6, metalness: 1, roughness: 0.04 }, 0),
    bottle: [0x1f4428, 0x55300f, 0x16283c, 0x7a5a18, 0x4a1018, 0xb4bcb8].map((c) => L.phys({ color: c, metalness: 0, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.04, emissive: c, emissiveIntensity: 0.04 }, 0)),
    water: L.phys({ color: 0x06181a, metalness: 0, roughness: 0.03, normalMap: ripple, normalScale: new THREE.Vector2(0.25, 0.25), clearcoat: 1, clearcoatRoughness: 0.02 }, 0),
  });
  PM.mirror.userData.envI = 1.3;
  PM.water.userData.envI = 1.8;
  PM.water.userData.detail = false;
  PM.mirror.userData.detail = false;
  // plants: a sprig of leaves and a frond, cut out by alpha
  const leafTex = canvasTex(256, 256, (c) => {
    c.clearRect(0, 0, 256, 256);
    const R = seeded(5);
    for (const [a, l, sh] of [
      [-1.05, 92, 0.78],
      [1.05, 92, 0.82],
      [-0.5, 112, 0.95],
      [0.5, 112, 1],
      [0, 124, 1.1],
    ]) {
      c.save();
      c.translate(128, 250);
      c.rotate(a);
      const g = c.createLinearGradient(-20, 0, 20, 0),
        k = sh * (0.9 + R() * 0.2);
      g.addColorStop(0, `rgb(${(30 * k) | 0},${(88 * k) | 0},${(34 * k) | 0})`);
      g.addColorStop(0.5, `rgb(${(52 * k) | 0},${(124 * k) | 0},${(46 * k) | 0})`);
      g.addColorStop(1, `rgb(${(24 * k) | 0},${(74 * k) | 0},${(30 * k) | 0})`);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(-l * 0.28, -l * 0.35, -l * 0.2, -l * 0.8, 0, -l);
      c.bezierCurveTo(l * 0.2, -l * 0.8, l * 0.28, -l * 0.35, 0, 0);
      c.fill();
      c.strokeStyle = 'rgba(12,40,14,.55)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(0, -l * 0.94);
      c.stroke();
      c.strokeStyle = 'rgba(150,200,120,.22)';
      c.lineWidth = 1;
      for (let q = 0.2; q < 0.9; q += 0.14) {
        c.beginPath();
        c.moveTo(0, -l * q);
        c.lineTo(-l * 0.14, -l * (q + 0.1));
        c.moveTo(0, -l * q);
        c.lineTo(l * 0.14, -l * (q + 0.1));
        c.stroke();
      }
      c.restore();
    }
  });
  const frondTex = canvasTex(128, 512, (c) => {
    c.clearRect(0, 0, 128, 512);
    c.strokeStyle = '#3c5a26';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(64, 512);
    c.lineTo(64, 6);
    c.stroke();
    for (let y = 496; y > 10; y -= 11) {
      const t = 1 - y / 512,
        w = 58 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.95)) ** 0.7,
        k = 0.75 + ((y * 7) % 13) / 40;
      for (const s of [-1, 1]) {
        c.fillStyle = `rgb(${(34 * k) | 0},${(104 * k) | 0},${(40 * k) | 0})`;
        c.beginPath();
        c.moveTo(64, y);
        c.quadraticCurveTo(64 + s * w * 0.5, y - 15, 64 + s * w, y - 9);
        c.quadraticCurveTo(64 + s * w * 0.5, y + 1, 64, y + 4);
        c.fill();
      }
    }
  });
  const leaf = (t) => {
    L.own?.(t);
    const m = L.plain({ map: t, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.55, metalness: 0 }, 0);
    m.userData.envI = 0.7;
    return m;
  };
  PM.leaf = leaf(leafTex);
  PM.frond = leaf(frondTex);
  return PM;
}

// ── seating and tables ──
export function sofa(ctx, Z, x, z, ry, o = {}) {
  const L = ctx.L,
    PM = mats(ctx),
    g = grp(Z.group, x, 0, z, ry),
    b = createBuilder(g),
    w = o.w || 2.3,
    d = o.d || 0.95,
    up = o.mat || PM.cream,
    base = o.base || L.walnut,
    n = Math.max(1, Math.round((w - 0.36) / 0.78)),
    sw = (w - 0.4) / n;
  b.box(base, w - 0.06, 0.1, d - 0.06, 0, 0.2, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl(L.brass, 0.022, 0.16, sx * (w / 2 - 0.14), 0.08, sz * (d / 2 - 0.14), { seg: 10 });
  for (let i = 0; i < n; i++) {
    const cx = -w / 2 + 0.2 + sw * (i + 0.5);
    b.box(up, sw - 0.015, 0.2, d - 0.3, cx, 0.37, 0.1, { round: 0.07 });
    b.box(up, sw - 0.015, 0.44, 0.2, cx, 0.68, -d / 2 + 0.25, { round: 0.08, rx: -0.16 });
  }
  for (const s of [-1, 1]) b.box(up, 0.2, 0.4, d - 0.02, s * (w / 2 - 0.1), 0.45, 0, { round: 0.07 });
  b.box(up, w, 0.52, 0.17, 0, 0.51, -d / 2 + 0.085, { round: 0.06 });
  if (o.pillow) for (const s of [-1, 1]) b.box(o.pillow, 0.42, 0.42, 0.13, s * (w / 2 - 0.46), 0.62, -0.02, { round: 0.06, rx: -0.3, ry: s * 0.25 });
  b.finish();
  block(ctx, x, z, ry, w, Math.min(0.6, d * 0.6));
  return g;
}
export const armchair = (ctx, Z, x, z, ry, o = {}) => sofa(ctx, Z, x, z, ry, { w: 1.02, d: 0.92, ...o });
export function roundTable(ctx, Z, x, z, o = {}) {
  const L = ctx.L,
    g = grp(Z.group, x, 0, z),
    b = createBuilder(g),
    r = o.r || 0.55,
    h = o.h || 0.72,
    top = o.top || L.walnut,
    stem = o.stem || L.brass;
  b.cyl(top, r, 0.04, 0, h - 0.02, 0, { seg: 40, tile: 0 });
  b.geo(stem, new THREE.TorusGeometry(r, 0.012, 8, 48), 0, h - 0.02, 0, { rx: Math.PI / 2 });
  b.geo(
    stem,
    lathe(
      [
        [r * 0.5, 0],
        [r * 0.5, 0.02],
        [0.06, 0.05],
        [0.035, 0.12],
        [0.035, h - 0.1],
        [0.1, h - 0.04],
      ],
      24,
    ),
  );
  b.finish();
  ctx.blocks.push([x, 0, z, r + 0.1]);
  return g;
}
export function stool(ctx, Z, x, z, o = {}) {
  const L = ctx.L,
    PM = mats(ctx),
    g = grp(Z.group, x, 0, z),
    b = createBuilder(g),
    h = o.h || 0.76;
  b.cyl(o.seat || PM.tan, 0.19, 0.07, 0, h - 0.035, 0, { seg: 24, tile: 0 }).geo(o.seat || PM.tan, new THREE.TorusGeometry(0.165, 0.035, 8, 24), 0, h - 0.035, 0, { rx: Math.PI / 2 });
  b.geo(
    L.brass,
    lathe(
      [
        [0.2, 0],
        [0.2, 0.02],
        [0.04, 0.05],
        [0.025, 0.1],
        [0.025, h - 0.08],
        [0.12, h - 0.07],
      ],
      20,
    ),
  ).geo(L.brass, new THREE.TorusGeometry(0.15, 0.012, 6, 24), 0, h * 0.38, 0, { rx: Math.PI / 2 });
  for (let k = 0; k < 3; k++) b.cyl(L.brass, 0.008, 0.15, Math.cos((k * TAU) / 3) * 0.075, h * 0.38, Math.sin((k * TAU) / 3) * 0.075, { rz: Math.PI / 2, ry: (-k * TAU) / 3, seg: 6 });
  b.finish();
  ctx.blocks.push([x, 0, z, 0.26]);
  return g;
}
export function bench(ctx, Z, x, z, ry, o = {}) {
  const L = ctx.L,
    PM = mats(ctx),
    g = grp(Z.group, x, 0, z, ry),
    b = createBuilder(g),
    w = o.w || 2.2,
    n = Math.round(w / 0.55);
  b.box(o.base || L.walnut, w, 0.1, 0.5, 0, 0.36, 0);
  for (const s of [-1, 1]) b.box(o.leg || L.brass, 0.05, 0.34, 0.44, s * (w / 2 - 0.18), 0.17, 0);
  for (let i = 0; i < n; i++) b.box(o.mat || PM.tan, w / n - 0.012, 0.1, 0.47, -w / 2 + (w / n) * (i + 0.5), 0.46, 0, { round: 0.04 });
  b.finish();
  block(ctx, x, z, ry, w, 0.34);
  return g;
}
/** A rug lying on the floor. */
export function rug(ctx, Z, mat, x, z, w, d, ry = 0) {
  const g = grp(Z.group, x, 0, z, ry);
  mesh(g, new THREE.BoxGeometry(w, 0.016, d), mat, 0, 0.009, 0, { cast: false }).geometry.attributes.uv.array.forEach((v, i, a) => {
    a[i] = (v * (i % 2 ? d : w)) / (mat.userData.tile || 1);
  });
  return g;
}

// ── lamps ──
/** A lamp hung from the ceiling at yTop down to y. Returns the bulb's position. */
export function pendant(ctx, Z, x, y, z, yTop, o = {}) {
  const L = ctx.L,
    PM = mats(ctx),
    g = grp(Z.group, x, y, z),
    b = createBuilder(g),
    r = o.r || 0.2,
    c = o.c ?? 0xffc98a;
  b.cyl(L.blackMetal, 0.006, yTop - y - 0.1, 0, (yTop - y) / 2 + 0.1, 0, { seg: 6, cast: false }).cyl(L.brass, 0.05, 0.03, 0, yTop - y - 0.015, 0, { seg: 16 });
  b.geo(
    o.shade || PM.brassIn,
    lathe(
      [
        [0.03, 0.2],
        [0.045, 0.14],
        [r * 0.7, 0.06],
        [r, -0.06],
        [r * 1.02, -0.08],
      ],
      28,
    ),
    0,
    0,
    0,
    { cast: false },
  );
  b.geo(glow(c, o.i ?? 9), new THREE.SphereGeometry(r * 0.3, 16, 12), 0, -0.01, 0, { cast: false });
  b.finish();
  return [x, y - 0.12, z];
}
export function floorLamp(ctx, Z, x, z, o = {}) {
  const L = ctx.L,
    PM = mats(ctx),
    g = grp(Z.group, x, 0, z),
    b = createBuilder(g),
    h = o.h || 1.65;
  b.geo(
    L.brass,
    lathe(
      [
        [0.17, 0],
        [0.17, 0.02],
        [0.03, 0.045],
        [0.014, 0.1],
        [0.014, h - 0.3],
      ],
      20,
    ),
  );
  b.geo(PM.shadeIn, new THREE.CylinderGeometry(0.16, 0.22, 0.3, 28, 1, true), 0, h - 0.16, 0, { cast: false }).geo(glow(o.c ?? 0xffc98a, 5), new THREE.SphereGeometry(0.05, 16, 12), 0, h - 0.16, 0, { cast: false });
  b.finish();
  ctx.blocks.push([x, 0, z, 0.24]);
  return [x, h - 0.1, z];
}
/** A wall light: a brass arm with an upturned glowing cup. (x, y, z) is on the wall; ry faces into the room. */
export function sconce(ctx, b, x, y, z, ry, o = {}) {
  const L = ctx.L,
    dx = Math.sin(ry) * 0.16,
    dz = Math.cos(ry) * 0.16;
  b.box(L.brass, 0.1, 0.3, 0.03, x + dx * 0.1, y, z + dz * 0.1, { ry }).box(L.brass, 0.025, 0.025, 0.16, x + dx * 0.5, y - 0.06, z + dz * 0.5, { ry });
  b.geo(
    o.cup || L.brass,
    lathe(
      [
        [0.02, 0],
        [0.07, 0.02],
        [0.09, 0.16],
      ],
      16,
    ),
    x + dx,
    y - 0.06,
    z + dz,
  ).cyl(glow(o.c ?? 0xffd9a0, o.i ?? 6), 0.075, 0.01, x + dx, y + 0.09, z + dz, { seg: 16, cast: false });
}

// ── plants ──
/** Leaf cards over an ellipsoid: [rx, ry, rz] radii, `n` sprigs of `size` metres. */
function foliage(R, rad, n, size, lift = 0.25) {
  const pos = [],
    nor = [],
    uv = [],
    v = new THREE.Vector3(),
    u = new THREE.Vector3(),
    w = new THREE.Vector3(),
    up = new THREE.Vector3(0, 1, 0),
    q = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const th = R() * TAU,
      ph = Math.acos(1 - R() * 1.7),
      k = 0.55 + R() * 0.45;
    v.set(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th));
    const p = new THREE.Vector3(v.x * rad[0] * k, v.y * rad[1] * k, v.z * rad[2] * k);
    u.copy(v)
      .addScaledVector(up, lift + R() * 0.5)
      .add(q.set(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(0.9))
      .normalize(); // the sprig grows out and up
    w.crossVectors(u, q.set(R() - 0.5, R() - 0.5, R() - 0.5)).normalize();
    const nn = new THREE.Vector3().crossVectors(w, u).normalize(),
      s = size * (0.7 + R() * 0.6),
      hw = s * 0.5;
    const a = p.clone().addScaledVector(w, -hw),
      b = p.clone().addScaledVector(w, hw),
      c = b.clone().addScaledVector(u, s),
      d = a.clone().addScaledVector(u, s);
    for (const [P, U] of [
      [a, [0, 0]],
      [b, [1, 0]],
      [c, [1, 1]],
      [a, [0, 0]],
      [c, [1, 1]],
      [d, [0, 1]],
    ]) {
      pos.push(P.x, P.y, P.z);
      nor.push(nn.x * 0.4 + v.x * 0.6, nn.y * 0.4 + v.y * 0.6 + 0.25, nn.z * 0.4 + v.z * 0.6);
      uv.push(U[0], U[1]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.normalizeNormals();
  return g;
}
/** A frond: a ribbon that rises at `lift` and bends over by `arch` along its length. Grows along +x. */
function frondGeo(len, wid, lift, arch, twist = 0) {
  const n = 8,
    pos = [],
    uv = [],
    idx = [];
  let x = 0,
    y = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      hw = wid * 0.5;
    if (i) {
      x += (Math.cos(lift - arch * (t - 0.5 / n) ** 2) * len) / n;
      y += (Math.sin(lift - arch * (t - 0.5 / n) ** 2) * len) / n;
    }
    const sag = Math.sin(t * Math.PI) * wid * 0.12;
    pos.push(x, y - sag + Math.sin(twist) * hw * t, -hw, x, y - sag - Math.sin(twist) * hw * t, hw);
    uv.push(0, t, 1, t);
    if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function fronds(b, PM, R, x, y, z, n, len, wid, o = {}) {
  for (let i = 0; i < n; i++) {
    const ring = i / n < 0.45 ? 0 : 1;
    b.geo(PM.frond, frondGeo(len * (0.75 + R() * 0.4) * (ring ? 1 : 0.8), wid, (ring ? 0.55 : 1.15) + R() * 0.3 + (o.lift || 0), (ring ? 1.5 : 1.0) + R() * 0.5, (R() - 0.5) * 0.5), x, y, z, { ry: ((i * TAU) / n) * 2.4 + R() * 0.5 });
  }
}
function pot(b, PM, mat, r, h, y = 0, x = 0, z = 0) {
  b.geo(
    mat,
    lathe(
      [
        [r * 0.62, 0],
        [r * 0.7, 0.03],
        [r * 0.98, h * 0.8],
        [r * 1.06, h * 0.9],
        [r * 1.06, h],
        [r * 0.92, h],
        [r * 0.9, h * 0.9],
      ],
      28,
    ),
    x,
    y,
    z,
  );
  b.cyl(PM.soil, r * 0.9, 0.02, x, y + h * 0.9, z, { seg: 20, cast: false });
}
/** A potted plant. kind: 'palm' (trunk and fronds), 'fern' (fronds from the pot), 'bush' (clipped leaves). */
export function plant(ctx, Z, x, z, o = {}) {
  const PM = mats(ctx),
    g = grp(Z.group, x, o.y || 0, z, o.ry || 0),
    b = createBuilder(g),
    R = seeded(o.seed || (Math.abs(x * 31 + z * 17) | 0) + 3),
    kind = o.kind || 'palm',
    r = o.r || 0.34,
    h = o.h || 0.5,
    pm = o.pot || PM.stonePot;
  pot(b, PM, pm, r, h);
  if (kind === 'palm') {
    const th = o.trunk || 1.5,
      lean = (R() - 0.5) * 0.16;
    let px = 0,
      py = h * 0.9,
      pz = 0;
    for (let k = 0; k < 6; k++) {
      const hh = th / 6;
      b.cyl(PM.bark, 0.05 - k * 0.004, hh + 0.02, px, py + hh / 2, pz, { r2: 0.046 - k * 0.004, seg: 10, rz: lean * k * 0.35 });
      px -= Math.sin(lean * k * 0.35) * hh;
      py += hh;
    }
    fronds(b, PM, R, px, py - 0.04, pz, o.n || 13, o.len || 1.25, 0.46);
  } else if (kind === 'fern') fronds(b, PM, R, 0, h * 0.85, 0, o.n || 16, o.len || 0.8, 0.3, { lift: 0.1 });
  else {
    const s = o.size || 0.7;
    b.geo(PM.leaf, foliage(R, [s * 0.62, s * 0.6, s * 0.62], o.n || 260, 0.26), 0, h + s * 0.45, 0);
    b.cyl(PM.bark, 0.03, s * 0.5, 0, h + s * 0.2, 0, { seg: 8 });
  }
  b.finish();
  if (o.block !== false) ctx.blocks.push([x, 0, z, r + 0.22]);
  return g;
}
/** A tree in the ground: trunk, limbs and a canopy of leaf cards. */
export function tree(ctx, Z, x, z, o = {}) {
  const PM = mats(ctx),
    g = grp(Z.group, x, o.y || 0, z, o.ry || 0),
    b = createBuilder(g),
    R = seeded(o.seed || 9),
    H = o.h || 4.6,
    r0 = o.r || 0.16;
  let p = new THREE.Vector3(0, 0, 0);
  const dir = new THREE.Vector3((R() - 0.5) * 0.16, 1, (R() - 0.5) * 0.16).normalize(),
    tips = [],
    q = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 1, 0);
  const limb = (a, d, len, ra, rb) => {
    const m = a.clone().addScaledVector(d, len / 2);
    q.setFromUnitVectors(up, d);
    const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
    b.cyl(PM.bark, ra, len * 1.04, m.x, m.y, m.z, { r2: rb, seg: 10, rx: e.x, ry: e.y, rz: e.z, tile: 0.5 });
    return a.clone().addScaledVector(d, len);
  };
  b.geo(PM.bark, new THREE.ConeGeometry(r0 * 1.9, 0.34, 12, 1, true), 0, 0.15, 0);
  const th = H * 0.46;
  for (let k = 0; k < 3; k++) {
    p = limb(p, dir, th / 3, r0 * (1 - k * 0.14), r0 * (1 - (k + 1) * 0.14));
    dir.add(new THREE.Vector3((R() - 0.5) * 0.22, 0, (R() - 0.5) * 0.22)).normalize();
  }
  const nb = o.limbs || 5;
  for (let k = 0; k < nb; k++) {
    const a = (k * TAU) / nb + R() * 0.6,
      d = new THREE.Vector3(Math.cos(a) * 0.7, 0.62 + R() * 0.3, Math.sin(a) * 0.7).normalize(),
      e = limb(p.clone().addScaledVector(dir, -R() * th * 0.18), d, H * (0.2 + R() * 0.1), r0 * 0.5, r0 * 0.26);
    tips.push(limb(e, d.clone().add(new THREE.Vector3(0, 0.5, 0)).normalize(), H * 0.14, r0 * 0.26, r0 * 0.12));
    tips.push(e);
  }
  tips.push(limb(p, dir, H * 0.26, r0 * 0.56, r0 * 0.2));
  const cr = o.crown || H * 0.2;
  for (const t of tips) b.geo(PM.leaf, foliage(R, [cr * (0.8 + R() * 0.4), cr * (0.62 + R() * 0.25), cr * (0.8 + R() * 0.4)], o.leaves || 150, o.leaf || 0.34), t.x, t.y + cr * 0.1, t.z);
  b.finish();
  if (o.block !== false) ctx.blocks.push([x, 0, z, r0 + 0.25]);
  return g;
}
/** Ground cover inside a bed: ferns, low shrubs, rocks, flowers. Adds to the builder `b` (local coords). */
export function bedPlanting(ctx, b, R, cx, y, cz, r, o = {}) {
  const PM = mats(ctx),
    L = ctx.L;
  for (let k = 0; k < (o.ferns ?? 4); k++) {
    const a = R() * TAU,
      d = r * (0.45 + R() * 0.4);
    fronds(b, PM, R, cx + Math.cos(a) * d, y, cz + Math.sin(a) * d, 11, 0.55 + R() * 0.25, 0.22, { lift: 0.15 });
  }
  for (let k = 0; k < (o.shrubs ?? 2); k++) {
    const a = R() * TAU,
      d = r * (0.4 + R() * 0.4),
      s = 0.34 + R() * 0.2;
    b.geo(PM.leaf, foliage(R, [s, s * 0.8, s], 130, 0.2), cx + Math.cos(a) * d, y + s * 0.55, cz + Math.sin(a) * d);
  }
  for (let k = 0; k < (o.rocks ?? 3); k++) {
    const a = R() * TAU,
      d = r * (0.5 + R() * 0.42),
      s = 0.14 + R() * 0.2,
      gg = new THREE.IcosahedronGeometry(s, 1);
    const P = gg.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const n = 1 + Math.sin(P.getX(i) * 31 + P.getY(i) * 17 + P.getZ(i) * 23 + k) * 0.16;
      P.setXYZ(i, P.getX(i) * n, P.getY(i) * n * 0.62, P.getZ(i) * n);
    }
    gg.computeVertexNormals();
    b.geo(PM.stonePot, gg, cx + Math.cos(a) * d, y + s * 0.22, cz + Math.sin(a) * d, { ry: R() * 6 });
  }
  const fl = o.flowers || [0xf2e9c8, 0xe8a8c0, 0xf4d06a],
    bloom = (c) => PM['fl' + c] || (PM['fl' + c] = L.plain({ color: c, roughness: 0.7, metalness: 0 }));
  for (let k = 0; k < (o.blooms ?? 26); k++) {
    const a = R() * TAU,
      d = r * (0.2 + R() * 0.72),
      hh = 0.16 + R() * 0.2,
      x = cx + Math.cos(a) * d,
      z = cz + Math.sin(a) * d;
    b.cyl(PM.bark, 0.004, hh, x, y + hh / 2, z, { seg: 4, cast: false });
    b.geo(bloom(fl[k % fl.length]), new THREE.SphereGeometry(0.028 + R() * 0.014, 16, 12), x, y + hh, z, { sy: 0.6 });
  }
}

// ── fittings ──
export function barrel(ctx, Z, x, z, o = {}) {
  const L = ctx.L,
    PM = mats(ctx),
    g = grp(Z.group, x, o.y || 0, z, o.ry || 0),
    b = createBuilder(g),
    h = o.h || 0.95,
    r = o.r || 0.32;
  const pr = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    pr.push([r * (0.8 + 0.2 * Math.sin(t * Math.PI)), t * h]);
  }
  pr.unshift([0, 0]);
  pr.push([r * 0.8 - 0.03, h - 0.03], [0, h - 0.03]);
  b.geo(PM.darkwood, lathe(pr, 24));
  for (const t of [0.1, 0.3, 0.7, 0.9]) b.geo(L.blackMetal, new THREE.TorusGeometry(r * (0.8 + 0.2 * Math.sin(t * Math.PI)) + 0.004, 0.012, 6, 28), 0, t * h, 0, { rx: Math.PI / 2, sy: 1 });
  b.finish();
  if (!o.y) ctx.blocks.push([x, 0, z, r + 0.15]);
  return g;
}
/** Rows of bottles along +x on a shelf at (x, y, z); adds to builder b. */
export function bottles(ctx, b, R, x0, x1, y, z, o = {}) {
  const PM = mats(ctx),
    L = ctx.L;
  let x = x0 + 0.06;
  while (x < x1 - 0.06) {
    const r = 0.034 + R() * 0.014,
      h = 0.2 + R() * 0.14,
      m = PM.bottle[Math.floor(R() * PM.bottle.length)];
    b.geo(
      m,
      lathe(
        [
          [0, 0],
          [r, 0],
          [r, h * 0.58],
          [r * 0.36, h * 0.78],
          [r * 0.32, h],
          [0, h],
        ],
        12,
      ),
      x,
      y,
      z + (R() - 0.5) * 0.03,
    );
    b.cyl(R() < 0.5 ? L.brass : L.blackMetal, r * 0.36, 0.018, x, y + h + 0.009, z, { seg: 8 });
    x += r * 2 + 0.018 + R() * 0.03;
    if (R() < (o.gap ?? 0.12)) x += 0.12;
  }
}
/** A fluted column with a brass foot and collar; adds to builder b. */
export function column(ctx, b, x, z, h, o = {}) {
  const L = ctx.L,
    r = o.r || 0.32,
    shaft = o.shaft,
    metal = o.metal || L.brass,
    y0 = o.y || 0;
  b.cyl(metal, r * 1.35, 0.1, x, y0 + 0.05, z, { seg: 32 }).cyl(metal, r * 1.18, 0.1, x, y0 + 0.15, z, { seg: 32 }).cyl(shaft, r, h - 0.5, x, y0 + h / 2 - 0.05, z, { r2: r * 0.9, seg: 20 });
  b.cyl(metal, r * 1.02, 0.08, x, y0 + h - 0.34, z, { seg: 32 }).geo(
    metal,
    lathe(
      [
        [r * 0.92, 0],
        [r * 1.04, 0.04],
        [r * 1.34, 0.2],
        [r * 1.4, 0.26],
      ],
      32,
    ),
    x,
    y0 + h - 0.28,
    z,
  );
  if (o.block !== false) ctx.blocks.push([x, 0, z, r + 0.22]);
}
/** A usable pedestal console with an angled screen. fn runs on E; label is the prompt. */
export function consoleStand(ctx, Z, x, z, ry, accent, title, sub, label, fn, o = {}) {
  const L = ctx.L,
    g = grp(Z.group, x, 0, z, ry),
    body = o.body || L.brushedDark,
    trim = o.trim || L.blackMetal;
  mesh(g, new THREE.BoxGeometry(0.74, 0.96, 0.46), body, 0, 0.48, 0);
  mesh(g, new THREE.BoxGeometry(0.9, 0.05, 0.6), trim, 0, 0.03, 0);
  mesh(g, new THREE.BoxGeometry(0.92, 0.07, 0.6), trim, 0, 1.04, 0.04, { rx: 0.55 });
  mesh(g, new THREE.BoxGeometry(0.76, 0.02, 0.02), glow(accent, 4), 0, 0.86, 0.235, { cast: false });
  const tex = canvasTex(512, 320, (c, w) => {
    c.fillStyle = '#060a0f';
    c.fillRect(0, 0, w, 320);
    c.fillStyle = accent;
    c.fillRect(0, 0, w, 10);
    c.textAlign = 'center';
    let s = 64;
    c.font = `700 ${s}px ${FONT_D}`;
    while (c.measureText(title).width > w - 40 && s > 24) {
      s -= 2;
      c.font = `700 ${s}px ${FONT_D}`;
    }
    c.fillStyle = '#f2f6fa';
    c.fillText(title, w / 2, 128);
    c.fillStyle = '#9fb3c6';
    c.font = `500 28px ${FONT_M}`;
    c.fillText(sub, w / 2, 190);
    c.strokeStyle = accent;
    c.lineWidth = 4;
    c.strokeRect(w / 2 - 90, 226, 180, 62);
    c.fillStyle = accent;
    c.font = `600 34px ${FONT_M}`;
    c.fillText('USE', w / 2, 270);
  });
  const s = mesh(g, new THREE.PlaneGeometry(0.8, 0.5), screenMat(tex, 1.5, { transparent: false, side: THREE.FrontSide }), 0, 1.083, 0.06, { rx: -Math.PI / 2 + 0.55, cast: false });
  s.material.depthWrite = true;
  ctx.blocks.push([x, 0, z, 0.7]);
  const it = hot(ctx, Z.name, g, [1.1, 1.5, 0.9], [0, 0.8, 0], label, fn, o.range || 8);
  if (o.use) it.userData.hot.use = o.use;
  return g;
}
/** A brass refractor on a walnut tripod, aimed along local +z and up by `tilt`. */
export function telescope(ctx, Z, x, z, ry, o = {}) {
  const L = ctx.L,
    PM = mats(ctx),
    g = grp(Z.group, x, 0, z, ry),
    b = createBuilder(g),
    tilt = o.tilt ?? 0.32,
    hy = 1.42,
    q = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 1, 0);
  const strut = (m, a, c, r) => {
    const A = new THREE.Vector3(...a),
      C = new THREE.Vector3(...c),
      d = C.clone().sub(A),
      l = d.length();
    q.setFromUnitVectors(up, d.normalize());
    const e = new THREE.Euler().setFromQuaternion(q, 'YXZ'),
      mid = A.add(C).multiplyScalar(0.5);
    b.cyl(m, r, l, mid.x, mid.y, mid.z, { seg: 12, rx: e.x, ry: e.y, rz: e.z, tile: 0 });
  };
  for (let k = 0; k < 3; k++) {
    const a = (k * TAU) / 3 + 0.5;
    strut(PM.darkwood, [Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62], [Math.cos(a) * 0.05, hy - 0.12, Math.sin(a) * 0.05], 0.024);
    b.cyl(L.brass, 0.034, 0.05, Math.cos(a) * 0.62, 0.025, Math.sin(a) * 0.62, { seg: 10 });
    strut(L.brass, [Math.cos(a) * 0.34, 0.62, Math.sin(a) * 0.34], [0, 0.5, 0], 0.008);
  }
  b.cyl(L.brass, 0.07, 0.12, 0, hy - 0.08, 0, { seg: 16 }).box(L.brass, 0.05, 0.16, 0.13, 0, hy + 0.04, 0);
  const dir = [0, Math.sin(tilt), Math.cos(tilt)],
    P = (k) => [0, hy + 0.12 + dir[1] * k, dir[2] * k];
  strut(L.brass, P(-0.62), P(0.7), 0.052);
  strut(L.brass, P(0.66), P(0.82), 0.066);
  strut(L.blackMetal, P(0.82), P(0.83), 0.058);
  strut(L.brass, P(-0.74), P(-0.62), 0.034);
  strut(L.blackMetal, P(-0.8), P(-0.74), 0.026);
  for (const k of [-0.4, 0.05, 0.5]) strut(PM.darkwood, P(k - 0.11), P(k + 0.11), 0.056);
  const F = (k) => [0.085, hy + 0.2 + dir[1] * k, dir[2] * k];
  strut(L.brass, F(-0.2), F(0.26), 0.016);
  b.finish();
  ctx.blocks.push([x, 0, z, 0.62]);
  return g;
}
/** A lathe-turned urn or vase; adds to builder b. */
export function urn(b, mat, x, y, z, s = 1) {
  b.geo(
    mat,
    lathe(
      [
        [0.0, 0],
        [0.11, 0],
        [0.12, 0.02],
        [0.06, 0.06],
        [0.16, 0.2],
        [0.2, 0.36],
        [0.16, 0.5],
        [0.09, 0.56],
        [0.12, 0.62],
        [0.1, 0.62],
        [0.07, 0.56],
      ].map((p) => [p[0] * s, p[1] * s]),
      24,
    ),
    x,
    y,
    z,
  );
}
/** A small stack of books; adds to builder b. */
export function books(ctx, b, R, x, y, z, n = 3) {
  const L = ctx.L,
    cols = [L.pBlue, L.pRed, L.pOlive, L.pSand, L.pDark, L.pGreen];
  let yy = y;
  for (let i = 0; i < n; i++) {
    const h = 0.025 + R() * 0.02;
    b.box(cols[Math.floor(R() * cols.length)], 0.2 + R() * 0.05, h, 0.14 + R() * 0.03, x, yy + h / 2, z, { ry: (R() - 0.5) * 0.5 });
    yy += h;
  }
  return yy;
}
/** A 1.8 m figure in a pressure suit, for scale; o.vest colours the vest. */
export function figure(ctx, parent, x, z, ry, o = {}) {
  const L = ctx.L,
    g = grp(parent, x, 0, z, ry),
    b = createBuilder(g),
    suit = L.plain({ color: 0xd8d4e6, metalness: 0, roughness: 0.62 }, 1),
    vest = L.plain({ color: o.vest ?? 0xc7b8ff, metalness: 0, roughness: 0.5, emissive: o.vest ?? 0xc7b8ff, emissiveIntensity: 0.08 }, 1);
  for (const s of [-1, 1])
    b.cyl(suit, 0.085, 0.86, s * 0.11, 0.43, 0, { r2: 0.07, seg: 12 })
      .box(L.blackMetal, 0.13, 0.08, 0.28, s * 0.11, 0.04, 0.04, { round: 0.03 })
      .cyl(suit, 0.055, 0.62, s * 0.25, 1.12, 0, { rz: s * 0.12, seg: 10 })
      .geo(L.blackMetal, new THREE.SphereGeometry(0.06, 16, 12), s * 0.29, 0.8, 0);
  b.box(suit, 0.4, 0.62, 0.24, 0, 1.18, 0, { round: 0.09 })
    .box(vest, 0.42, 0.42, 0.26, 0, 1.24, 0, { round: 0.08 })
    .cyl(suit, 0.05, 0.08, 0, 1.53, 0, { seg: 10 })
    .geo(L.whiteGloss, new THREE.SphereGeometry(0.13, 20, 14), 0, 1.66, 0)
    .box(L.blackGloss, 0.2, 0.08, 0.06, 0, 1.68, 0.1, { round: 0.03 });
  b.finish();
  ctx.blocks.push([x, 0, z, 0.4]);
  return g;
}
