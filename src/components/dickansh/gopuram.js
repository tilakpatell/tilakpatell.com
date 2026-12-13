// The gopuram behind the gate: the temple's tower over its own doorway, the
// sun going down behind it. A granite base two storeys high (a moulded
// plinth, pilasters, niches, the dark doorway through), then seven storeys
// of painted stucco each narrower than the last (./gateplan.js's tiers),
// every one a wall of pilasters and coloured niches with a window in its
// middle, a cornice, and a parapet of little shrines; the barrel roof on top
// with its gables and a row of gold kalasas. Its crowd of painted figures
// stands along every ledge, three kinds of them in one draw each. The
// temple's wall runs off either side in red and white stripes.
//
// gopuram(b, { at, scale }) → adds the tower and the wall to the bench's
//   'granite', 'stucco' and 'brass' surfaces, its foot's middle at `at`
//   ([x, z]), `scale` times its plan's size
// crowd({ at, scale }, keep, low) → [InstancedMesh]: the figures, painted
//   (`low`: at about half the segments, for the lowest tier)

import * as THREE from 'three';
import { box, cyl, lathe, rbox, weld } from './craft';
import { figures, tiers } from './gateplan';
import { rng } from './textures';

const TIERS = tiers();
const GREY = 0xe2ddd6;
const PAINT = {
  wall: 0xe9dcb0,
  pilaster: 0xc8693e,
  cornice: 0xd99a3c,
  band: 0x3f74b0,
  niche: [0x8a2730, 0x274a86, 0x2f6b46],
  shrine: [0x63a86c, 0xe48c9c, 0xe9c34a, 0x6f9fd6],
  window: 0x1a0e0c,
};

function shrineOn(b, x, y, z, w, d, hex, kind) {
  b.add('stucco', hex, box(w, 0.5, d, x, y + 0.25, z));
  if (kind === 'kuta') {
    b.add('stucco', hex, new THREE.SphereGeometry(w * 0.55, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.9, d / w).translate(x, y + 0.5, z));
    b.add('brass', 0xffffff, new THREE.ConeGeometry(0.08, 0.3, 6).translate(x, y + 0.5 + w * 0.5 + 0.12, z));
  } else {
    b.add('stucco', hex, new THREE.CylinderGeometry(d * 0.48, d * 0.48, w, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(x, y + 0.5, z));
    for (let k = -1; k <= 1; k++) b.add('brass', 0xffffff, new THREE.ConeGeometry(0.06, 0.24, 6).translate(x + (k * w) / 3, y + 0.5 + d * 0.48 + 0.1, z));
  }
}

// a part's colour graded up its height: `top` and `foot` its shade at its
// top and its foot (the shadow a cornice throws over the wall under it, the
// dark where a niche goes back into the wall), so from the courtyard a
// storey reads as overhung and set back, not as boxes painted flat
function graded(geo, hex, top, foot = 1) {
  const c = new THREE.Color(hex);
  const pos = geo.attributes.position;
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const h = (pos.getY(i) - min.y) / (max.y - min.y || 1);
    const k = foot + (top - foot) * h * h;
    col.set([c.r * k, c.g * k, c.b * k], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

function storey(b, t, k, X, Z) {
  const wallH = t.h * 0.62;
  // its plinth (the figures stand on it), the wall, the cornice
  b.add('stucco', PAINT.cornice, box(t.w + 0.1, 0.32, t.d + 0.6, X, t.y + 0.16, Z));
  b.add('stucco', 0xffffff, graded(box(t.w, wallH, t.d, X, t.y + 0.32 + wallH / 2, Z, [1, 2, 1]), PAINT.wall, 0.58, 0.9));
  b.add('stucco', PAINT.band, box(t.w + 0.3, 0.12, t.d + 0.3, X, t.y + 0.32 + wallH - 0.06, Z));
  b.add('stucco', PAINT.cornice, rbox(t.w + 0.7, 0.24, t.d + 0.7, X, t.y + 0.32 + wallH + 0.12, Z, 0.1));
  // pilasters and the niches between them, front and back; the window in the middle
  const bays = Math.max(2, Math.floor((t.w - 1) / 1.15));
  for (const side of [1, -1]) {
    const fz = Z + (side * t.d) / 2;
    for (let i = 0; i <= bays; i++) {
      const x = X - t.w / 2 + 0.5 + (i / bays) * (t.w - 1);
      // (a pilaster stands well out of the wall, its capital a bracket under the cornice)
      b.add('stucco', 0xffffff, graded(box(0.18, wallH, 0.22, x, t.y + 0.32 + wallH / 2, fz + side * 0.11), PAINT.pilaster, 0.75));
      b.add('stucco', PAINT.cornice, box(0.32, 0.1, 0.3, x, t.y + 0.32 + wallH - 0.17, fz + side * 0.15));
      if (i < bays) {
        const nx = x + (t.w - 1) / bays / 2;
        if (side === 1 && Math.abs(nx - X) < 1.4) continue;
        // the niche: its paint darkest at its top, where it goes furthest back,
        // a moulded frame round it and an arch over it
        const nh = wallH * 0.78;
        const ny = t.y + 0.32 + wallH * 0.47;
        b.add('stucco', 0xffffff, graded(box(0.78, nh, 0.04, nx, ny, fz + side * 0.02), PAINT.niche[(i + k) % 3], 0.45, 0.8));
        b.add('stucco', PAINT.cornice, box(0.94, 0.07, 0.1, nx, ny - nh / 2 - 0.02, fz + side * 0.05));
        b.add('stucco', PAINT.cornice, new THREE.TorusGeometry(0.42, 0.055, 3, 6, Math.PI).translate(nx, ny + nh / 2 - 0.05, fz + side * 0.05));
      }
    }
    b.add('stucco', PAINT.window, box(1.3, wallH * 0.8, 0.06, X, t.y + 0.32 + wallH * 0.42, fz + side * 0.02));
    b.add('stucco', PAINT.cornice, new THREE.TorusGeometry(0.66, 0.1, 6, 14, Math.PI).translate(X, t.y + 0.32 + wallH * 0.82, fz + side * 0.06));
  }
  // the parapet: a kuta at each corner, shalas along the sides
  const py = t.y + 0.32 + wallH + 0.24;
  const pw = t.w + 0.4;
  const pd = t.d + 0.4;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) shrineOn(b, X + (sx * (pw - 0.9)) / 2, py, Z + (sz * (pd - 0.9)) / 2, 0.9, 0.9, PAINT.shrine[(k + sx + 2) % 4], 'kuta');
  const along = Math.max(1, Math.floor((pw - 2.4) / 2.2));
  for (const sz of [-1, 1])
    for (let i = 0; i < along; i++) {
      const x = X - (pw - 2.4) / 2 + ((i + 0.5) / along) * (pw - 2.4);
      shrineOn(b, x, py, Z + (sz * (pd - 0.7)) / 2, 1.5, 0.7, PAINT.shrine[(i + k) % 4], 'shala');
    }
}

export function gopuram(b, { at, scale = 1 }) {
  // (built about its own foot, then stood where it goes at its size)
  const mark = b.marks();
  const X = 0;
  const Z = 0;
  const base = TIERS[0];
  // the granite base: a footing, the kumuda's roll, a fillet, the wall, its cornice
  b.add('granite', 0xb5b0aa, box(base.w + 1, 0.4, base.d + 1, X, 0.2, Z), box(base.w + 0.6, 0.5, base.d + 0.6, X, 0.65, Z));
  b.add('granite', GREY, rbox(base.w + 0.3, 0.45, base.d + 0.3, X, 1.12, Z, 0.2), box(base.w + 0.4, 0.3, base.d + 0.4, X, 1.5, Z));
  b.add('granite', GREY, box(base.w, base.h - 1.65 - 0.4, base.d, X, 1.65 + (base.h - 2.05) / 2, Z));
  b.add('granite', GREY, rbox(base.w + 1, 0.5, base.d + 1, X, base.h - 0.15, Z, 0.2));
  for (const side of [1, -1]) {
    const fz = Z + (side * base.d) / 2;
    for (let x = -base.w / 2 + 0.6; x <= base.w / 2 - 0.5; x += 1.6) {
      b.add('granite', GREY, box(0.42, 5.6, 0.16, X + x, 4.6, fz + side * 0.08));
      // (a niche between every other pair, a carved god's shadow in it)
      if (Math.abs(x) > 3.6 && Math.round(x / 1.6) % 2) b.add('granite', 0x3a3633, box(0.9, 2.4, 0.05, X + x + 0.8, 4.2, fz + side * 0.03));
    }
    // the doorway through, dark, a frame round it
    b.add('granite', 0x0c0a09, box(4.2, 6.2, 0.06, X, 1.65 + 3.1, fz + side * 0.03));
    b.add('granite', GREY, box(0.4, 6.4, 0.3, X - 2.3, 1.65 + 3.2, fz + side * 0.15), box(0.4, 6.4, 0.3, X + 2.3, 1.65 + 3.2, fz + side * 0.15), box(5, 0.5, 0.3, X, 8.0, fz + side * 0.15));
  }
  TIERS.slice(1).forEach((t, k) => storey(b, t, k, X, Z));

  // the crown: a barrel roof along the top storey, its gables, the kalasas on its ridge
  const top = TIERS.at(-1);
  const y = top.y + top.h;
  const len = top.w - 1.4;
  const rad = top.d * 0.36;
  b.add('stucco', PAINT.cornice, box(len + 0.4, 0.5, rad * 2 + 0.3, X, y + 0.25, Z));
  b.add('stucco', 0xd9a845, new THREE.CylinderGeometry(rad, rad, len, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(X, y + 0.5, Z));
  for (const s of [-1, 1]) {
    b.add('stucco', PAINT.band, new THREE.TorusGeometry(rad + 0.12, 0.16, 6, 18, Math.PI).rotateY(Math.PI / 2).translate(X + (s * len) / 2, y + 0.5, Z));
    b.add('stucco', PAINT.pilaster, new THREE.SphereGeometry(0.35, 10, 8).scale(0.5, 1, 1).translate(X + (s * len) / 2 + s * 0.1, y + 0.5 + rad + 0.25, Z));
  }
  const pots = 9;
  for (let i = 0; i < pots; i++) {
    const x = X - len / 2 + 0.4 + (i / (pots - 1)) * (len - 0.8);
    b.add(
      'brass',
      0xffffff,
      lathe(
        [
          [0.0, 0],
          [0.12, 0],
          [0.26, 0.16],
          [0.22, 0.34],
          [0.1, 0.42],
          [0.14, 0.5],
          [0.05, 0.62],
          [0.06, 0.8],
          [0.0, 1.0],
        ],
        x,
        y + 0.5 + rad - 0.05,
        Z,
        12,
      ),
    );
  }

  // the temple's wall, off either side: red and white stripes, a coping
  const H = 5.5;
  for (const s of [-1, 1]) {
    for (let k = 0; k < 44; k++) {
      const x = X + s * (base.w / 2 + 0.5 + k * 1.1 + 0.55);
      b.add('stucco', 0xffffff, weathered(box(1.1, H, 0.9, x, H / 2, Z + 2, [1, 5, 1]), k % 2 ? 0xf1e7d6 : 0xb3262e, H, k));
    }
    b.add('stucco', 0xf1e7d6, box(44 * 1.1, 0.3, 1.2, X + s * (base.w / 2 + 0.5 + 22 * 1.1), H + 0.15, Z + 2));
  }
  b.move(mark, placing({ at, scale }));
}

// a stripe of the wall as years of monsoons leave limewash: the red earth
// splashed up its foot, darker where the rain runs off the coping, and each
// stripe a shade of its own (washed again in its own year), corner by corner
// up its height; the plaster's grain is the stucco's scan
function weathered(geo, hex, H, k) {
  const base = new THREE.Color(hex);
  const splash = new THREE.Color(0x7a3a24);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const own = 0.94 + 0.08 * Math.sin(k * 2.7) * Math.sin(k * 1.3 + 0.4);
  for (let i = 0; i < pos.count; i++) {
    const h = pos.getY(i) / H;
    c.copy(base).multiplyScalar(own * (1 - 0.16 * Math.exp(-(1 - h) / 0.12))); // (under the coping)
    c.lerp(splash, 0.42 * Math.exp(-h / 0.1)); // (the foot)
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

const placing = ({ at, scale }) => new THREE.Matrix4().compose(new THREE.Vector3(at[0], 0, at[1]), new THREE.Quaternion(), new THREE.Vector3(scale, scale, scale));

// a figure, a metre tall at size 1: the body white (it takes the
// instance's paint), its crown, jewels and cloth their own colours
const GOLD = 0xf2c14e;
const CLOTH = [0xc0303a, 0xe8a33a, 0x7a2a8a];
function figure(kind, low = false) {
  // (they stand sixty metres off and more, a metre tall: a few pixels each.
  // The lowest tier draws them at about two fifths of the segments, the
  // others at three quarters; their normals are smooth, so a round part
  // reads round however few its sides)
  const n = (k) => Math.max(low ? 4 : 5, Math.round(k * (low ? 0.4 : 0.75)));
  const parts = [];
  const add = (hex, g) => parts.push(tintAll(g, hex));
  const body = 0xffffff;
  if (kind === 1) {
    // seated, legs crossed, hands on the knees
    add(CLOTH[1], new THREE.SphereGeometry(0.22, n(10), n(6)).scale(1.2, 0.35, 0.8).translate(0, 0.1, 0));
    add(body, cyl(0.1, 0.13, 0.32, 0, 0.16, 0, n(10)));
    add(body, new THREE.SphereGeometry(0.085, n(8), n(6)).translate(0, 0.58, 0));
    add(GOLD, new THREE.ConeGeometry(0.07, 0.2, n(8)).translate(0, 0.74, 0));
    for (const s of [-1, 1]) add(body, cyl(0.03, 0.035, 0.3, 0, 0, 0, n(6)).rotateZ(s * 0.5).translate(s * 0.16, 0.2, 0.04));
    add(GOLD, new THREE.TorusGeometry(0.2, 0.025, 3, n(12)).translate(0, 0.6, -0.06));
  } else {
    // standing: legs, a dhoti, a body, four arms (a guardian has a club)
    for (const s of [-1, 1]) add(body, cyl(0.035, 0.045, 0.42, s * (kind === 2 ? 0.09 : 0.05), 0, 0, n(6)).rotateZ(kind === 2 ? s * -0.15 : 0));
    add(CLOTH[kind === 2 ? 0 : 2], lathe([[0.1, 0.25], [0.15, 0.32], [0.13, 0.5], [0.1, 0.55]], 0, 0, 0, n(10)));
    add(body, cyl(0.12, 0.09, 0.25, 0, 0.55, 0, n(10)));
    add(body, new THREE.SphereGeometry(0.075, n(8), n(6)).translate(0, 0.88, 0));
    add(GOLD, new THREE.ConeGeometry(0.065, 0.2, n(8)).translate(0, 1.04, 0));
    add(GOLD, new THREE.TorusGeometry(0.07, 0.02, 4, n(10)).rotateX(Math.PI / 2).translate(0, 0.78, 0));
    for (const s of [-1, 1]) {
      add(body, cyl(0.025, 0.03, 0.3, 0, 0, 0, n(6)).rotateZ(s * 2.4).translate(s * 0.13, 0.78, 0));
      add(body, cyl(0.025, 0.03, 0.28, 0, 0, 0, n(6)).rotateZ(s * (kind === 2 ? 0.3 : 0.9)).translate(s * 0.13, 0.5, 0.03));
    }
    if (kind === 2) add(0x8a5a2a, cyl(0.04, 0.05, 0.7, 0.24, 0.1, 0.08, n(6)));
    else add(GOLD, new THREE.TorusGeometry(0.2, 0.02, 3, n(12)).translate(0, 0.86, -0.06));
  }
  return weld(parts);
}
function tintAll(g, hex) {
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

// (the paint goes only on the white of the body; the gold and the cloth keep theirs)
function painted(keep) {
  const m = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }));
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', 'vColor = vec4(color.rgb, 1.0);\n#ifdef USE_INSTANCING_COLOR\nif (color.r + color.g + color.b > 2.95) vColor.rgb *= instanceColor.rgb;\n#endif');
  };
  m.customProgramCacheKey = () => 'dk-figure-paint';
  return m;
}

const SKIN = [0x4f7fd0, 0x5fae6a, 0xf0b4a8, 0xf3d36b, 0xf4efe6, 0xd8584e, 0x8fc6e8];
export function crowd(where, keep, low = false) {
  const stand = placing(where);
  const r = rng(77);
  const all = figures(TIERS);
  const mat = painted(keep);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const col = new THREE.Color();
  return [0, 1, 2].map((kind) => {
    const list = all.filter((f) => f.kind === kind);
    const mesh = new THREE.InstancedMesh(keep(figure(kind, low)), mat, list.length);
    list.forEach((f, i) => {
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, f.turn);
      const s = f.size * (kind === 1 ? 1.25 : 1);
      m4.compose(new THREE.Vector3(f.x, f.y, f.z), q, new THREE.Vector3(s, s, s)).premultiply(stand);
      mesh.setMatrixAt(i, m4);
      mesh.setColorAt(i, col.set(SKIN[Math.floor(r() * SKIN.length)]));
    });
    mesh.computeBoundingSphere();
    return mesh;
  });
}
