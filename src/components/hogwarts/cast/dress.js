// What the staff wear over the cast’s bodies, built in code (the design’s
// §4.10). Lane B made thirteen of the castle’s people as figures of their
// own; the rest of the staff stand in one of Middle-earth’s bodies (figures.js’s
// STAND_IN) and are told apart by what they wear and carry: the robe, the
// mantle or the shawl over its shoulders, the hat or the hair, the
// spectacles, the thing in the hand. Each is chosen to read at ten metres
// as a shape before a face: Sinistra’s tall hat and her telescope, Trelawney’s
// wide shawl and her hair, Vector’s square cap, Babbling’s flat one and her
// tablet, Burbage’s umbrella, Pomfrey’s white veil, Lupin bareheaded with a
// case, Binns stooped and see-through.
//
// The cloth is painted once a figure, on a canvas (a weave, a pattern of the
// subject’s own: stars, runes, figures, a check, patches, and a band at the
// hem), the robe on its left half and the mantle on its right; on low a plain
// colour a part, as the rest of low is. What hangs from the body is stood on
// it each frame from its bones (the head’s and the right hand’s, read in
// the figure’s own frame), so a hat bobs with a walk and a case swings with
// a hand; the robe and the mantle stand on the figure’s root and sway with
// its pace. Sat down (a `sit.` base), the robe’s skirt is put away: a seat
// and a bell of cloth don’t mix, and a table hides the knees anyway.
//
//   DRESS: { name: { cloth, trim, pattern, robe, mantle, head: [part…], hand, stoop, ghost } }
//   PARTS: the head’s and the hand’s parts a dress may name
//   dressOf(name) → the spec, or null (a figure of Lane B’s own, or a student)
//   createDress(name, { height, tier, material }) → { group, place(figure, base, speed, t), dispose() } | null

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { canvasTexture } from '../../../lib/three/canvasTexture';

// Every size is the body’s own (fitOf measures it: the bones’ heights, and its
// girth at each height with the arms left out and with them in), so a robe
// fits a slim body or a stout one, and a hat a small head or a big one.
// robe: its hem’s height (a fraction of the figure’s), how far it flares out
// at the hem; mantle: how far down it hangs from the shoulders toward the hips
// (`drop`, 0 to 1 and past), how wide it stands off the arms (`wide`), its colour
const ROBE = { hem: 0.01, flare: 1.15 };
const MANTLE = { drop: 0.45, wide: 1.06 };

export const DRESS = {
  lupin: { cloth: '#6b604f', trim: '#3a3128', pattern: 'patches', robe: { hem: 0.12, flare: 1.05 }, mantle: { drop: 0.75, wide: 1.1, cloth: '#55493b' }, head: [], hand: 'case' },
  sinistra: { cloth: '#1c2550', trim: '#c9b26a', pattern: 'stars', robe: { ...ROBE, flare: 1.3 }, mantle: { ...MANTLE, cloth: '#121a3a' }, head: ['hat-tall'], hand: 'telescope' },
  trelawney: { cloth: '#6e4f6c', trim: '#d6a64a', pattern: 'paisley', robe: { ...ROBE, flare: 1.05 }, mantle: { drop: 0.85, wide: 1.45, cloth: '#3e6f70', fringe: true }, head: ['hair-cloud', 'spectacles', 'beads'], hand: null },
  binns: { cloth: '#555555', trim: '#2a2a2a', pattern: 'plain', robe: { ...ROBE }, mantle: { ...MANTLE, cloth: '#444444' }, head: [], hand: 'papers', stoop: 0.42, ghost: true },
  babbling: { cloth: '#7d3a22', trim: '#d9b46a', pattern: 'runes', robe: { ...ROBE, flare: 1.25 }, mantle: { ...MANTLE, drop: 0.35, cloth: '#5e2a18' }, head: ['hat-flat'], hand: 'tablet' },
  vector: { cloth: '#16161a', trim: '#8a8f98', pattern: 'figures', robe: { ...ROBE, flare: 1.0 }, mantle: { drop: 0.25, wide: 1.0, cloth: '#0e0e11' }, head: ['hat-square'], hand: 'abacus' },
  burbage: { cloth: '#5f7356', trim: '#e6d6b0', pattern: 'check', robe: { ...ROBE, flare: 1.1 }, mantle: { drop: 0.55, wide: 1.08, cloth: '#b87d3e' }, head: ['hair-bun'], hand: 'umbrella' },
  pomfrey: { cloth: '#2e3d5c', trim: '#efe9de', pattern: 'plain', robe: { ...ROBE }, mantle: { drop: 0.3, wide: 1.04, cloth: '#efe9de' }, head: ['veil'], hand: 'bottle', apron: '#efe9de' },
};

export const PARTS = { head: ['hat-tall', 'hat-flat', 'hat-square', 'hair-cloud', 'hair-bun', 'spectacles', 'beads', 'veil'], hand: ['case', 'telescope', 'papers', 'tablet', 'abacus', 'umbrella', 'bottle'] };

export const dressOf = (name) => DRESS[name] ?? null;

const browser = () => typeof document !== 'undefined';

// ── the cloth ──

// a small seeded random, so a figure’s cloth is the same every visit
function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The cloth on a canvas: the robe on the left half, the mantle on the right,
// each a weave of threads in its colour with the pattern over it, and the
// robe’s hem banded in the trim. Each half tiles across its own width, so the
// seam down the back of a lathe never shows.
function paintCloth(spec, seed) {
  const W = 512;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const rnd = rng(seed);
  const half = W / 2;
  const weave = (x0, colour) => {
    g.fillStyle = colour;
    g.fillRect(x0, 0, half, H);
    // the threads: fine light and dark runs both ways, the weft a little stronger
    for (let y = 0; y < H; y += 2) {
      g.fillStyle = `rgba(0,0,0,${0.05 + rnd() * 0.07})`;
      g.fillRect(x0, y, half, 1);
    }
    for (let x = 0; x < half; x += 2) {
      g.fillStyle = `rgba(255,255,255,${0.02 + rnd() * 0.04})`;
      g.fillRect(x0 + x, 0, 1, H);
    }
    // and the wear: soft blotches lighter and darker, the folds’ dust
    for (let i = 0; i < 60; i++) {
      const x = x0 + rnd() * half;
      const y = rnd() * H;
      const r = 6 + rnd() * 26;
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, rnd() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  };
  weave(0, spec.cloth);
  weave(half, spec.mantle?.cloth ?? spec.cloth);
  // the pattern over the robe (tiled in the half’s width, twice across)
  g.save();
  g.beginPath();
  g.rect(0, 0, half, H - 34);
  g.clip();
  const tile = half / 2;
  const each = (n, f) => {
    for (let i = 0; i < n; i++) {
      const x = rnd() * tile;
      const y = rnd() * (H - 40);
      for (const dx of [0, tile, 2 * tile]) f(x + dx - (x + dx > half ? half : 0), y, i);
    }
  };
  g.fillStyle = spec.trim;
  g.strokeStyle = spec.trim;
  if (spec.pattern === 'stars')
    each(22, (x, y, i) => {
      const r = i % 5 === 0 ? 4 : 1.6;
      g.globalAlpha = i % 5 === 0 ? 0.9 : 0.6;
      g.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        const rr = k % 2 ? r * 0.4 : r;
        g.lineTo(x + Math.sin(a) * rr, y - Math.cos(a) * rr);
      }
      g.fill();
    });
  else if (spec.pattern === 'runes') {
    g.globalAlpha = 0.55;
    g.lineWidth = 1.6;
    each(12, (x, y, i) => {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x, y + 12);
      g.moveTo(x, y + (i % 3) * 3);
      g.lineTo(x + 6 * (i % 2 ? 1 : -1), y + 5 + (i % 3) * 2);
      if (i % 4 === 0) g.lineTo(x, y + 9);
      g.stroke();
    });
  } else if (spec.pattern === 'figures') {
    g.globalAlpha = 0.32;
    g.font = 'italic 11px Georgia, serif';
    each(16, (x, y, i) => g.fillText(['7', '3', '12', '∑', '9', '√', '1', '21'][i % 8], x, y + 10));
  } else if (spec.pattern === 'paisley') {
    g.globalAlpha = 0.45;
    each(10, (x, y, i) => {
      g.beginPath();
      g.ellipse(x, y, 5, 9, (i % 4) * 0.6, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.arc(x + 3, y - 8, 2.5, 0, Math.PI * 2);
      g.fill();
    });
  } else if (spec.pattern === 'check') {
    g.globalAlpha = 0.16;
    for (let x = 0; x < half; x += 16) g.fillRect(x, 0, 6, H);
    for (let y = 0; y < H; y += 16) g.fillRect(0, y, half, 6);
  } else if (spec.pattern === 'patches') {
    // darned and patched: squares of a darker cloth, stitched round
    each(4, (x, y, i) => {
      const w = 14 + (i % 3) * 6;
      g.globalAlpha = 0.5;
      g.fillStyle = i % 2 ? '#4a3d30' : '#7a6a54';
      g.fillRect(x, y, w, w * 0.9);
      g.globalAlpha = 0.6;
      g.strokeStyle = '#2a2219';
      g.setLineDash([2, 2]);
      g.strokeRect(x + 1, y + 1, w - 2, w * 0.9 - 2);
      g.setLineDash([]);
    });
  }
  g.restore();
  g.globalAlpha = 1;
  // the hem’s band in the trim, a fine line over it, on the robe’s half
  g.fillStyle = spec.trim;
  g.fillRect(0, H - 22, half, 14);
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.fillRect(0, H - 8, half, 8);
  g.fillRect(0, H - 26, half, 2);
  // a fringe on the shawl’s edge (Trelawney’s), else a narrow edge of the mantle’s own darker cloth
  if (spec.mantle?.fringe) {
    g.fillStyle = spec.trim;
    for (let x = half; x < W; x += 3) g.fillRect(x, H - 18 + (x % 2) * 2, 1, 18);
  } else {
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.fillRect(half, H - 10, half, 10);
  }
  return c;
}

// ── the shapes ──

// a lathe whose uvs land in one half of the cloth (u around, v from the lower edge up)
function lathe(points, { half = 0, seg = 20, v0 = 0, v1 = 1, start = 0, len = Math.PI * 2 } = {}) {
  const g = new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), seg, start, len);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, half * 0.5 + uv.getX(i) * 0.5 * 0.999, v0 + uv.getY(i) * (v1 - v0));
  return g;
}

// a piece for the vertex-coloured material: its colour, a shade a vertex either way so no face is flat
function coloured(g, hex, rnd, shade = 0.12) {
  const p = g.index ? g.toNonIndexed() : g;
  if (p !== g) g.dispose();
  for (const k of Object.keys(p.attributes)) if (!['position', 'normal'].includes(k)) p.deleteAttribute(k);
  const c = new THREE.Color(hex);
  const a = new Float32Array(p.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) {
    const k = 1 + (rnd() - 0.5) * shade * 2;
    a[i] = c.r * k;
    a[i + 1] = c.g * k;
    a[i + 2] = c.b * k;
  }
  p.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return p;
}

// The head’s parts, about the head bone (the base of the skull) in metres for
// a figure 1.75 tall, +z ahead, +y up; cloth ones in the cloth, the rest coloured.
function headPart(kind, spec, rnd) {
  const cloth = [];
  const things = [];
  if (kind === 'hat-tall') {
    // a tall cone, a little bent back at the tip, on a wide soft brim
    cloth.push(lathe([[0.22, 0.12], [0.2, 0.135], [0.12, 0.15], [0.11, 0.22], [0.08, 0.36], [0.045, 0.5], [0.012, 0.62], [0, 0.64]], { half: 1, v0: 0.3, v1: 0.9 }).rotateX(-0.12));
  } else if (kind === 'hat-flat') {
    // a wide flat cap, a squashed crown on a round brim
    cloth.push(lathe([[0.23, 0.14], [0.22, 0.155], [0.14, 0.17], [0.15, 0.22], [0.1, 0.25], [0, 0.255]], { half: 1, v0: 0.3, v1: 0.9 }));
  } else if (kind === 'hat-square') {
    // the square board of a scholar’s cap on its skull-cap, a tassel at a corner
    cloth.push(lathe([[0.115, 0.1], [0.12, 0.17], [0.09, 0.2], [0, 0.205]], { half: 1, v0: 0.3, v1: 0.9 }));
    cloth.push(new THREE.BoxGeometry(0.34, 0.018, 0.34).rotateY(Math.PI / 4).translate(0, 0.21, 0));
    things.push(coloured(new THREE.CylinderGeometry(0.008, 0.02, 0.12, 6).translate(0.17, 0.16, 0), spec.trim, rnd));
  } else if (kind === 'hair-cloud') {
    // a great cloud of hair, wider than the shoulders’ shawl is deep
    // (curls: a sphere lumped by a few waves over it, smooth-shaded, so it reads as hair and not as rock)
    const g = new THREE.SphereGeometry(0.15, 28, 18);
    const p = g.attributes.position;
    const ph = [rnd() * 6, rnd() * 6, rnd() * 6];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const k = 1 + 0.07 * Math.sin(x * 60 + ph[0]) * Math.sin(y * 55 + ph[1]) + 0.05 * Math.sin(z * 70 + ph[2]);
      p.setXYZ(i, x * k * 1.22, y * k * 0.95, z * k * 1.08);
    }
    g.computeVertexNormals();
    things.push(coloured(g.translate(0, 0.12, -0.03), '#8a6a42', rnd, 0.1));
  } else if (kind === 'hair-bun') {
    things.push(coloured(new THREE.SphereGeometry(0.06, 10, 8).translate(0, 0.16, -0.1), '#b89060', rnd, 0.2));
    things.push(coloured(new THREE.SphereGeometry(0.115, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.7, 1.05).translate(0, 0.1, -0.01), '#b89060', rnd, 0.2));
  } else if (kind === 'spectacles') {
    // the great round lenses that make her eyes enormous
    for (const x of [-0.035, 0.035]) things.push(coloured(new THREE.TorusGeometry(0.03, 0.004, 4, 16).translate(x, 0.09, 0.11), '#c8b070', rnd));
    things.push(coloured(new THREE.BoxGeometry(0.02, 0.004, 0.004).translate(0, 0.095, 0.112), '#c8b070', rnd));
  } else if (kind === 'beads') {
    // strings of beads hung round the neck, down to the shawl
    for (let s = 0; s < 3; s++)
      for (let i = 0; i < 14; i++) {
        const a = -Math.PI * 0.75 + (i / 13) * Math.PI * 1.5;
        const r = 0.1 + s * 0.02;
        things.push(coloured(new THREE.IcosahedronGeometry(0.011, 0).translate(Math.sin(a) * r * 0.9, -0.05 - Math.cos(a) * r * 0.9 - s * 0.03 - 0.05, Math.cos(a) * r * 0.5 + 0.06), ['#d6a64a', '#5aa0a0', '#a04a5a'][s], rnd));
      }
  } else if (kind === 'veil') {
    // a starched white veil: a band over the brow, the cloth falling behind to the shoulders
    cloth.push(lathe([[0.15, -0.1], [0.135, -0.04], [0.122, 0.06], [0.118, 0.13], [0.09, 0.19], [0.04, 0.215], [0, 0.22]], { half: 1, seg: 18, v0: 0.3, v1: 0.9, start: Math.PI * 0.6, len: Math.PI * 0.8 }).translate(0, 0, -0.012));
    cloth.push(new THREE.TorusGeometry(0.115, 0.012, 4, 20, Math.PI).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0.11, 0));
  }
  return { cloth, things };
}

// The hand’s thing, about the right hand’s bone, hanging down from it
function handPart(kind, spec, rnd) {
  const out = [];
  const add = (g, hex, shade) => out.push(coloured(g, hex, rnd, shade));
  if (kind === 'case') {
    // a battered leather case, a strap and a buckle
    add(new THREE.BoxGeometry(0.4, 0.28, 0.1).translate(0, -0.2, 0), '#5a3a22', 0.18);
    add(new THREE.TorusGeometry(0.04, 0.008, 4, 10, Math.PI).translate(0, -0.06, 0), '#2e1e12');
    add(new THREE.BoxGeometry(0.04, 0.03, 0.105).translate(0.12, -0.12, 0), '#9a8450');
  } else if (kind === 'telescope') {
    // a brass telescope held upright along the arm, its draws stepping down
    add(new THREE.CylinderGeometry(0.035, 0.035, 0.32, 10).translate(0, 0.08, 0.02), '#b08a3e', 0.1);
    add(new THREE.CylinderGeometry(0.027, 0.027, 0.2, 10).translate(0, 0.32, 0.02), '#c9a04a', 0.1);
    add(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 10).translate(0, 0.48, 0.02), '#d4ac4f', 0.1);
    add(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 10).translate(0, -0.08, 0.02), '#4a3520');
  } else if (kind === 'papers') {
    // a sheaf of lecture notes, curling
    for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.21, 0.004, 0.29).rotateX(-1.2 + i * 0.02).rotateZ(i * 0.03).translate(0.01 * i, -0.12, 0.02), '#ddd2b0', 0.08);
  } else if (kind === 'tablet') {
    // a slab of grey stone with its runes cut into it
    add(new THREE.BoxGeometry(0.24, 0.32, 0.04).translate(0, -0.18, 0.02), '#8a8680', 0.2);
    for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(0.012, 0.05, 0.006).rotateZ((i % 2 ? 0.4 : -0.3)).translate(-0.06 + i * 0.04, -0.12, 0.042), '#3a3836');
  } else if (kind === 'abacus') {
    // a wooden frame of rods, coloured beads on them
    add(new THREE.BoxGeometry(0.28, 0.02, 0.03).translate(0, -0.06, 0), '#4a2e1a');
    add(new THREE.BoxGeometry(0.28, 0.02, 0.03).translate(0, -0.3, 0), '#4a2e1a');
    for (const x of [-0.13, 0.13]) add(new THREE.BoxGeometry(0.02, 0.26, 0.03).translate(x, -0.18, 0), '#4a2e1a');
    for (let r = 0; r < 5; r++) for (let b = 0; b < 5; b++) add(new THREE.SphereGeometry(0.013, 6, 4).translate(-0.1 + b * 0.025 + (r % 2) * 0.06, -0.09 - r * 0.045, 0), ['#a63a2a', '#d8c08a', '#2a5a8a'][(r + b) % 3]);
  } else if (kind === 'umbrella') {
    // a long furled black umbrella, its crook in the hand, its point near the floor
    add(new THREE.TorusGeometry(0.05, 0.01, 4, 10, Math.PI).rotateZ(Math.PI).translate(0, 0.02, 0), '#3a2414');
    add(new THREE.CylinderGeometry(0.01, 0.01, 0.82, 6).translate(0, -0.39, 0), '#2a2a2a');
    add(new THREE.ConeGeometry(0.045, 0.52, 10).rotateX(Math.PI).translate(0, -0.46, 0), '#18181c', 0.2);
  } else if (kind === 'bottle') {
    // a brown medicine bottle, its label, its cork
    add(new THREE.CylinderGeometry(0.04, 0.045, 0.14, 10).translate(0, -0.1, 0.02), '#4a2a12', 0.15);
    add(new THREE.CylinderGeometry(0.046, 0.046, 0.06, 10).translate(0, -0.1, 0.02), '#e6dcc0', 0.06);
    add(new THREE.CylinderGeometry(0.018, 0.018, 0.04, 8).translate(0, -0.01, 0.02), '#c8a070');
  }
  return out;
}

const merge = (list) => {
  if (!list.length) return null;
  const clean = list.map((g) => {
    const p = g.index ? g.toNonIndexed() : g;
    if (p !== g) g.dispose();
    return p;
  });
  const keys = Object.keys(clean[0].attributes);
  for (const g of clean) for (const k of Object.keys(g.attributes)) if (!keys.includes(k)) g.deleteAttribute(k);
  const out = mergeGeometries(clean, false);
  for (const g of clean) g.dispose();
  return out;
};

const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _r = new THREE.Quaternion();
const _e = new THREE.Euler();

const BANDS = 32;
// (the bones whose skin is an arm’s: left out of the body’s girth, counted in its reach)
const ARM = /arm|hand|shoulder/i;

// A body’s measure, posed as it stands, in its figure’s own frame (`root`,
// the group it stands in): the heights of its crown, its head’s bone, its
// shoulders and its hips, its girth band by band up its height (the 90th
// centile of how far its skin is from its middle, the arms’ skin left out,
// and with them in: `reach`), and its head’s own girth. Measured once a body.
export function fitOf(root, model) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const bone = (n) => {
    const b = model.getObjectByName(n);
    return b ? b.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv) : null;
  };
  const hips = bone('Hips');
  const head = bone('Head');
  const shoulder = bone('LeftArm') ?? bone('RightArm');
  if (!hips || !head) return null;
  const cx = hips.x;
  const cz = hips.z;
  const samples = []; // [y, r, arm]
  const m = new THREE.Matrix4();
  model.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry;
    const n = g.attributes.position.count;
    const names = o.skeleton?.bones.map((x) => x.name) ?? [];
    const sj = g.attributes.skinIndex;
    const sw = g.attributes.skinWeight;
    m.multiplyMatrices(inv, o.matrixWorld);
    const step = Math.max(1, Math.floor(n / 6000));
    for (let i = 0; i < n; i += step) {
      // (a skinned mesh’s vertex as posed, in the mesh’s own frame; then the figure’s)
      if (o.isSkinnedMesh) o.getVertexPosition(i, _v);
      else _v.fromBufferAttribute(g.attributes.position, i);
      _v.applyMatrix4(m);
      let arm = false;
      if (sj && sw) {
        let best = 0;
        let w = -1;
        for (let c = 0; c < 4; c++)
          if (sw.getComponent(i, c) > w) {
            w = sw.getComponent(i, c);
            best = sj.getComponent(i, c);
          }
        arm = ARM.test(names[best] ?? '');
      }
      samples.push([_v.y, Math.hypot(_v.x - cx, _v.z - cz), arm]);
    }
  });
  if (!samples.length) return null;
  // (the crown is the head’s end bone’s, a little over it: a mesh of a model may read its skin in a frame of its
  // own and land metres off, so what stands far over the crown, or under the floor, isn’t counted)
  const end = bone('head_end');
  const top = end ? end.y + (end.y - head.y) * 0.04 : samples.reduce((t, x) => Math.max(t, x[0]), 0);
  const body = Array.from({ length: BANDS }, () => []);
  const reach = Array.from({ length: BANDS }, () => []);
  const crown = [];
  for (const [y, r, arm] of samples) {
    const band = Math.floor((y / top) * BANDS);
    if (band < 0 || band >= BANDS) continue;
    reach[band].push(r);
    if (!arm) body[band].push(r);
    if (y > head.y) crown.push(r);
  }
  for (let i = 1; i < BANDS; i++) if (!body[i].length && body[i - 1].length) body[i] = body[i - 1];
  const centile = (list, k = 0.9) => {
    if (!list.length) return 0;
    const sorted = [...list].sort((p, q) => p - q);
    return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * k))];
  };
  return { top, head: head.y, shoulder: shoulder?.y ?? head.y - (head.y - hips.y) * 0.25, hips: hips.y, centre: [cx, cz], body: body.map((l) => centile(l)), reach: reach.map((l) => centile(l, 0.97)), headR: Math.min(centile(crown, 0.85) || Infinity, (top - head.y) * 0.62) };
}

// the girth of a body at a height, from its bands (`which`: 'body' or 'reach'), and the most of it over a span
const girth = (fit, y, which = 'body') => {
  const list = fit[which];
  const f = Math.max(0, Math.min(BANDS - 1, (y / fit.top) * BANDS - 0.5));
  const i = Math.floor(f);
  const j = Math.min(BANDS - 1, i + 1);
  return list[i] + (list[j] - list[i]) * (f - i);
};
const most = (fit, y0, y1, which = 'body') => {
  let r = 0;
  for (let k = 0; k <= 8; k++) r = Math.max(r, girth(fit, y0 + ((y1 - y0) * k) / 8, which));
  return r;
};

// A plain body’s measure, for a figure not yet measured (a test, or a page without its model)
export const PLAIN_FIT = (height = 1.75) => ({ top: height, head: height * 0.86, shoulder: height * 0.8, hips: height * 0.52, centre: [0, 0], body: Array.from({ length: BANDS }, (_, i) => height * (i / BANDS < 0.5 ? 0.09 : i / BANDS < 0.86 ? 0.12 : 0.07)), reach: Array.from({ length: BANDS }, (_, i) => height * (i / BANDS < 0.5 ? 0.1 : i / BANDS < 0.86 ? 0.17 : 0.07)), headR: height * 0.065 });

export function createDress(name, { fit = null, height = 1.75, tier = 'high', material = null, seed = 1 } = {}) {
  const spec = DRESS[name];
  if (!spec) return null;
  const f = fit ?? PLAIN_FIT(height);
  const rnd = rng(seed * 7919 + name.length * 31);
  const k = f.top / 1.75;
  const plain = tier === 'low' || !browser();
  const owned = [];
  const geos = [];
  // the cloth: painted on mid and up, a colour on low (the robe’s; the mantle and the hats go in it too)
  const tex = plain ? null : canvasTexture(paintCloth(spec, seed + name.length * 97), null, { wrap: true });
  const clothMat = material ? material() : new MeshStandardNodeMaterial({ map: tex, color: tex ? 0xffffff : new THREE.Color(spec.cloth), roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  const thingMat = material ? material() : new MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.05 });
  owned.push(clothMat, thingMat);
  const group = new THREE.Group();
  group.name = `dress:${name}`;
  const seg = tier === 'low' ? 12 : 20;

  // the robe’s skirt from the hem to the waist (a quarter of the way from the hips to the shoulders), standing
  // off the body all the way up and flaring to the hem; the mantle from the neck over the shoulders and down
  // over the arms toward the hips (the root’s: they sway with the pace)
  const r = spec.robe;
  const hem = r.hem * f.top;
  const waist = f.hips + (f.shoulder - f.hips) * 0.25;
  const legs = most(f, hem, f.hips, 'body');
  const rWaist = girth(f, waist) * 1.12 + 0.015 * k;
  const rHem = Math.max(legs * 1.25, rWaist * 1.2) * r.flare + 0.02 * k;
  const skirtPts = [];
  for (let i = 0; i <= 7; i++) {
    const t = i / 7;
    const y = hem + (waist - hem) * t;
    // (eased from the hem’s flare to the waist, never inside the body at that height)
    const flare = rHem + (rWaist - rHem) * (1 - (1 - t) * (1 - t));
    skirtPts.push([Math.max(flare, girth(f, y) * 1.1 + 0.012 * k), y]);
  }
  let skirt = lathe(skirtPts, { half: 0, seg });
  if (spec.apron) {
    // (the matron’s apron: a panel of white over the robe’s front, up to the chest)
    const ap = lathe([...skirtPts.slice(1).map(([a, y]) => [a * 1.03, y]), [girth(f, (waist + f.shoulder) / 2) * 1.12, (waist + f.shoulder) / 2]], { half: 1, seg: 10, start: -Math.PI * 0.3, len: Math.PI * 0.6, v0: 0.35, v1: 0.85 });
    skirt = merge([skirt, ap]);
  }
  const skirtMesh = new THREE.Mesh(skirt, clothMat);
  geos.push(skirt);
  const m = spec.mantle;
  // the mantle as a short cape on the shoulders: from close round the neck, sloping out and down over the shoulder
  // line to an edge a little past it, falling a little further front and back (cut wider across than it is deep,
  // as shoulders are); never a wall standing off the body, which on these bodies read as a ring round the neck
  const edge = f.shoulder - (f.shoulder - f.hips) * m.drop * 0.55;
  const neck = f.head - 0.015 * k;
  const chest = girth(f, f.shoulder);
  const rNeck = Math.min(girth(f, neck) * 1.08 + 0.008 * k, chest * 0.7);
  const rEdge = Math.max(chest * 1.18, most(f, edge, f.shoulder) * 1.12) * m.wide + 0.01 * k;
  const cape = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6; // 0 at the edge, 1 at the neck
    // (a soft shoulder: steep near the edge, easing level onto the shoulders by the neck)
    cape.push([rNeck + (rEdge - rNeck) * Math.pow(1 - t, 0.7), edge + (neck - edge) * Math.sin((t * Math.PI) / 2)]);
  }
  const mantle = lathe(cape, { half: 1, seg });
  // (across the shoulders, as far as they go; front to back, a little less)
  mantle.scale(1, 1, 0.84);
  const mantleMesh = new THREE.Mesh(mantle, clothMat);
  geos.push(mantle);
  const body = new THREE.Group();
  body.position.set(f.centre[0], 0, f.centre[1]);
  body.add(skirtMesh, mantleMesh);
  group.add(body);

  // the head’s and the hand’s, merged into a mesh a material each, stood on their bones every frame
  const heads = (spec.head ?? []).map((h) => headPart(h, spec, rnd));
  // (the head’s parts are drawn for a head 0.11 m round with its crown 0.2 over its bone: grown to this one’s,
  // and lifted so their crown is its)
  const hs = f.headR / 0.11;
  const lift = f.top - f.head - 0.2 * hs;
  const toHead = (g) => g.scale(hs, hs, hs).translate(0, lift, 0);
  const headCloth = merge(heads.flatMap((h) => h.cloth).map(toHead));
  const headThings = merge(heads.flatMap((h) => h.things).map(toHead));
  const head = new THREE.Group();
  for (const [g, mat] of [[headCloth, clothMat], [headThings, thingMat]]) if (g) (geos.push(g), head.add(new THREE.Mesh(g, mat)));
  group.add(head);
  // (the thing in the hand at the size of the hand: the cast’s are a toy’s, larger than a person’s)
  const hk = Math.max(k, hs * 0.55);
  const handG = spec.hand ? merge(handPart(spec.hand, spec, rnd).map((g) => g.scale(hk, hk, hk))) : null;
  const hand = new THREE.Group();
  if (handG) (geos.push(handG), hand.add(new THREE.Mesh(handG, thingMat)));
  group.add(hand);
  group.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = !material;
    o.receiveShadow = !material;
  });

  // where a bone of the figure is, in the figure’s own frame (its group’s), or null
  const at = (fig, bone, out) => {
    const b = fig.bone(bone);
    if (!b) return null;
    b.getWorldPosition(out);
    return fig.group.worldToLocal(out);
  };
  let sway = 0;
  return {
    group,
    spec,
    // stood on the figure as it is posed this frame: its base (a `sit.` one puts the skirt away), its pace, the time
    place(fig, base = null, speed = 0, t = 0) {
      const sat = typeof base === 'string' && base.startsWith('sit');
      skirtMesh.visible = !sat;
      // (the stoop: Binns bent over his notes, the spine turned forward after the clip has posed it)
      if (spec.stoop) {
        const spine = fig.bone('Spine01') ?? fig.bone('Spine');
        if (spine) spine.quaternion.multiply(_r.setFromEuler(_e.set(spec.stoop, 0, 0)));
      }
      fig.group.updateMatrixWorld(true);
      // (the skirt leans back a little with the pace and swings with the stride)
      sway += (Math.min(1, speed / 1.6) - sway) * 0.1;
      body.rotation.x = -sway * 0.08 + Math.sin(t * 5.2) * 0.025 * sway;
      body.rotation.z = Math.sin(t * 2.6) * 0.02 * sway;
      if (at(fig, 'Head', _v)) {
        head.position.copy(_v);
        // (sat down, the mantle goes down with the shoulders: it was cut to the body standing)
        body.position.y = sat ? _v.y - f.head : 0;
        head.visible = true;
        // (the head’s own turn, about the figure’s up: a hat looks where the face does)
        fig.bone('Head').getWorldQuaternion(_q);
        fig.group.getWorldQuaternion(_r).invert();
        _e.setFromQuaternion(_r.multiply(_q), 'YXZ');
        head.rotation.set(spec.stoop ? spec.stoop * 0.5 : 0, _e.y, 0, 'YXZ');
      } else head.visible = false;
      if (at(fig, 'RightHand', _v)) {
        hand.position.copy(_v);
        hand.visible = true;
      } else hand.visible = false;
    },
    dispose() {
      group.removeFromParent();
      for (const g of geos) g.dispose();
      for (const m of owned) m.dispose?.();
      tex?.dispose();
    },
  };
}
