// The tiffin house's kitchen drawer: what ./food.js, ./dosasheet.js and
// ./closeups.js draw their food with. A seeded random and a value noise (for
// the lumps of a vada or a heap of upma), canvases painted into textures
// (a plain white texel under node, where the tests run with no canvas), a
// cache that makes each shared geometry, material and texture once and lets
// them all go together, the metals (steel, aluminium, brass, seasoned iron),
// the vessels turned on a lathe (the katori, the thali, the tumbler and its
// davara), and the little things scattered on top (mustard seeds, curry
// leaves, chillies, cashews, grains of rice) as instanced meshes.
//
// Sizes are metres, y up; a vessel's origin is the middle of its foot.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { dosaColor } from '../dosa/colour';

// ── numbers ──
export function rng(seed = 1) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hash3 = (x, y, z, s) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177) ^ Math.imul(s + 1, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
const fade = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

// value noise in -1..1
export function noise3(x, y, z, seed = 0) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const [u, v, w] = [fade(x - xi), fade(y - yi), fade(z - zi)];
  const c = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz, seed);
  const a = lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v);
  const b = lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v);
  return lerp(a, b, w) * 2 - 1;
}

export function fbm(x, y, z, seed = 0, oct = 3) {
  let s = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    s += noise3(x * f, y * f, z * f, seed + i * 17) * amp;
    f *= 2.03;
    amp *= 0.5;
  }
  return s;
}

export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const smooth = (a, b, v) => fade(clamp01((v - a) / (b - a)));

// ── canvases ──
const HAS_CANVAS = typeof document !== 'undefined' && typeof document.createElement === 'function';

export function paint(w, h, draw, { srgb = true, repeat = false } = {}) {
  let t;
  if (HAS_CANVAS) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    t = new THREE.CanvasTexture(c);
  } else {
    t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    t.needsUpdate = true;
  }
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

const hex = (c) => `#${new THREE.Color(c).getHexString()}`;
export const mixHex = (a, b, t) => hex(new THREE.Color(a).lerp(new THREE.Color(b), t));
export const rgba = (c, a) => {
  const k = new THREE.Color(c);
  return `rgba(${Math.round(k.r * 255)},${Math.round(k.g * 255)},${Math.round(k.b * 255)},${a})`;
};

// ── the cache ──
// get(key, make) makes a thing once; keep(x) has dispose() let it go with the rest
export function createKit() {
  const cache = new Map();
  const kept = new Set();
  const keep = (x) => {
    kept.add(x);
    return x;
  };
  return {
    keep,
    get(key, make) {
      if (!cache.has(key)) cache.set(key, keep(make()));
      return cache.get(key);
    },
    release(x) {
      kept.delete(x);
      x.dispose?.();
    },
    dispose() {
      for (const x of kept) x.dispose?.();
      kept.clear();
      cache.clear();
    },
  };
}

// ── surfaces ──
// a mesh's vertices pushed along their normals by noise: amp metres, freq per metre
export function lumpy(geo, amp, freq, seed = 1, oct = 3) {
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const d = fbm(x * freq, y * freq, z * freq, seed, oct) * amp;
    p.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d);
  }
  geo.computeVertexNormals();
  return geo;
}

// colour each vertex: fn(x, y, z, i) → THREE.Color
export function tint(geo, fn) {
  const p = geo.attributes.position;
  const a = geo.attributes.color ?? new THREE.BufferAttribute(new Float32Array(p.count * 3), 3);
  for (let i = 0; i < p.count; i++) {
    const c = fn(p.getX(i), p.getY(i), p.getZ(i), i);
    a.setXYZ(i, c.r, c.g, c.b);
  }
  a.needsUpdate = true;
  geo.setAttribute('color', a);
  return geo;
}

// the browning of anything fried or toasted, from the dosa's ramp: 0 raw,
// 0.62 golden, 1 dark; besan (gram flour) a touch more orange
export function friedColor(brown, besan = false) {
  const c = new THREE.Color(dosaColor('rice', 0.12 + brown * 0.92));
  if (besan) c.lerp(new THREE.Color(0xd09a3a), 0.25 * (1 - Math.abs(brown - 0.55)));
  return c;
}

// a fine grain of light and dark, tileable: bump for fried and steamed things
export function crumb(kit, kind = 'crisp') {
  return kit.get(`tex:crumb:${kind}`, () =>
    paint(
      256,
      256,
      (g, w, h) => {
        const r = rng(kind === 'crisp' ? 11 : 12);
        g.fillStyle = '#808080';
        g.fillRect(0, 0, w, h);
        const n = kind === 'crisp' ? 2600 : 3400;
        for (let i = 0; i < n; i++) {
          const v = kind === 'crisp' ? (r() < 0.5 ? 40 + r() * 60 : 170 + r() * 80) : 60 + r() * 40;
          const s = kind === 'crisp' ? 1 + r() * r() * 7 : 0.6 + r() * 1.6;
          const [x, y] = [r() * w, r() * h];
          g.fillStyle = `rgba(${v},${v},${v},${0.35 + r() * 0.5})`;
          for (const [dx, dy] of [
            [0, 0],
            [w, 0],
            [-w, 0],
            [0, h],
            [0, -h],
          ]) {
            g.beginPath();
            g.ellipse(x + dx, y + dy, s, s * (0.6 + r() * 0.5), r() * 3, 0, Math.PI * 2);
            g.fill();
          }
        }
      },
      { srgb: false, repeat: true },
    ),
  );
}

// spun steel: fine circles round a lathe's axis (horizontal streaks in its uv)
function brushed(kit) {
  return kit.get('tex:brushed', () =>
    paint(
      64,
      512,
      (g, w, h) => {
        const r = rng(5);
        g.fillStyle = '#c0c0c0';
        g.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y++) {
          const v = 140 + r() * 115;
          g.fillStyle = `rgba(${v},${v},${v},0.55)`;
          g.fillRect(0, y, w, 1);
        }
      },
      { srgb: false, repeat: true },
    ),
  );
}

// the tawa's face: seasoned cast iron, near black, its oil gone brown in patches and
// carbon crusted toward the rim, and scraped smooth where the dosas are spread: its colour,
// and (ironRough) how glossy each part is, the middle polished by the oil and the turner,
// the carbon dull. Made on the same seed, so the two agree. (It was a ringed picture,
// rings drawn at random radii, that read as a record, not a pan.)
const IRON = 1024;
function ironDraw(g, w, rough) {
  const c = w / 2;
  const r = rng(9);
  const disc = (x, y, rad, fill) => {
    g.fillStyle = fill;
    g.beginPath();
    g.arc(x, y, rad, 0, Math.PI * 2);
    g.fill();
  };
  const grad = g.createRadialGradient(c, c, 0, c, c, c);
  if (rough) {
    grad.addColorStop(0, '#4a4a4a'); // (0.29: oil-polished)
    grad.addColorStop(0.7, '#5c5c5c');
    grad.addColorStop(0.9, '#9a9a9a');
    grad.addColorStop(1, '#b8b8b8'); // (0.72: the dry rim)
  } else {
    grad.addColorStop(0, '#1a1614');
    grad.addColorStop(0.6, '#1c1715');
    grad.addColorStop(0.88, '#241c18');
    grad.addColorStop(1, '#2e221c');
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, w, w);
  // the seasoning: soft brown clouds where the oil's polymerised, darker where it's thick
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * c * 0.95;
    const rad = (0.04 + r() * 0.12) * w;
    const warm = r() < 0.55;
    const [x, y] = [c + Math.cos(a) * d, c + Math.sin(a) * d];
    const k = g.createRadialGradient(x, y, 0, x, y, rad);
    const col = rough ? (warm ? 'rgba(110,110,110,0.18)' : 'rgba(40,40,40,0.2)') : warm ? 'rgba(92,58,34,0.13)' : 'rgba(6,5,4,0.22)';
    k.addColorStop(0, col);
    k.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = k;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2); // (its own square only: the whole canvas each time cost the house's build)
  }
  // the turner's scrapes, short arcs about the middle where the batter's spread: smoother and a shade lighter
  g.lineCap = 'round';
  for (let i = 0; i < 140; i++) {
    const rad = Math.sqrt(r()) * c * 0.8;
    const a = r() * Math.PI * 2;
    g.strokeStyle = rough ? `rgba(30,30,30,${0.25 + r() * 0.25})` : `rgba(70,62,58,${0.05 + r() * 0.08})`;
    g.lineWidth = 0.6 + r() * 1.6;
    g.beginPath();
    g.arc(c, c, rad, a, a + 0.1 + r() * 0.5);
    g.stroke();
  }
  // carbon: crusted specks, thicker toward the rim; dull
  for (let i = 0; i < 1400; i++) {
    const a = r() * Math.PI * 2;
    const d = c * (0.55 + 0.45 * Math.pow(r(), 0.5));
    const rad = 0.6 + r() * (d / c) * 3.2;
    disc(c + Math.cos(a) * d, c + Math.sin(a) * d, rad, rough ? `rgba(225,225,225,${0.25 + r() * 0.4})` : r() < 0.75 ? 'rgba(8,6,5,0.45)' : 'rgba(96,60,36,0.3)');
  }
  // the iron's own grain, fine pits all over
  for (let i = 0; i < 5000; i++) disc(r() * w, r() * w, 0.5 + r() * 0.9, rough ? 'rgba(170,170,170,0.12)' : 'rgba(0,0,0,0.12)');
}
export function ironTexture(kit) {
  return kit.get('tex:iron', () => paint(IRON, IRON, (g, w) => ironDraw(g, w, false)));
}
export function ironRough(kit) {
  return kit.get('tex:iron-rough', () => paint(IRON, IRON, (g, w) => ironDraw(g, w, true), { srgb: false }));
}

// ── materials ──
export function metal(kit, kind) {
  return kit.get(`mat:${kind}`, () => {
    if (kind === 'steel') return new THREE.MeshStandardMaterial({ color: 0xe6e9ec, metalness: 1, roughness: 0.3, roughnessMap: brushed(kit), envMapIntensity: 1.15 });
    if (kind === 'alu') return new THREE.MeshStandardMaterial({ color: 0xc4c7ca, metalness: 1, roughness: 0.62, roughnessMap: brushed(kit) });
    if (kind === 'brass') return new THREE.MeshStandardMaterial({ color: 0xd2a24c, metalness: 1, roughness: 0.42, roughnessMap: brushed(kit) });
    if (kind === 'copper') return new THREE.MeshStandardMaterial({ color: 0xc5714a, metalness: 1, roughness: 0.38, roughnessMap: brushed(kit) });
    if (kind === 'iron') return new THREE.MeshStandardMaterial({ color: 0xffffff, map: ironTexture(kit), metalness: 0.6, roughness: 1, roughnessMap: ironRough(kit) });
    if (kind === 'blackiron') return new THREE.MeshStandardMaterial({ color: 0x2a2523, metalness: 0.65, roughness: 0.55, roughnessMap: brushed(kit) });
    if (kind === 'glass') return new THREE.MeshPhysicalMaterial({ color: 0xf4f8f6, metalness: 0, roughness: 0.04, transparent: true, opacity: 0.22, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false });
    if (kind === 'china') return new THREE.MeshPhysicalMaterial({ color: 0xf6f3ec, roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.1 });
    throw new Error(`no metal ${kind}`);
  });
}

// a food's own material, by key: { color, rough, gloss (clearcoat), map, bump, vc (vertex colours), sheen, side }
export function foodMat(kit, key, o) {
  return kit.get(`mat:food:${key}`, () => {
    const base = {
      color: o.color ?? 0xffffff,
      roughness: o.rough ?? 0.6,
      metalness: 0,
      vertexColors: !!o.vc,
      map: o.map ?? null,
      bumpMap: o.bump ?? null,
      bumpScale: o.bumpScale ?? 1,
      side: o.side ?? THREE.FrontSide,
    };
    if (o.gloss || o.sheen) return new THREE.MeshPhysicalMaterial({ ...base, clearcoat: o.gloss ?? 0, clearcoatRoughness: 0.18, sheen: o.sheen ?? 0, sheenColor: new THREE.Color(0xffffff), sheenRoughness: 0.6 });
    return new THREE.MeshStandardMaterial(base);
  });
}

// ── vessels, turned ──
const lathe = (pts, seg = 64) =>
  new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(r, y)),
    seg,
  );

// each: { pts (the profile, outside up over the rim and down the inside), floor (the inside's
// bottom), rim (its top), inner(y) (the inside's radius at y) }
export const VESSELS = {
  // a katori, 0.083 m across, 0.038 m tall
  katori: {
    pts: [
      [0, 0.0015],
      [0.022, 0.0015],
      [0.0235, 0],
      [0.0265, 0],
      [0.0275, 0.0025],
      [0.033, 0.009],
      [0.038, 0.022],
      [0.0405, 0.033],
      [0.0415, 0.0365],
      [0.0408, 0.038],
      [0.0395, 0.0372],
      [0.0386, 0.033],
      [0.0365, 0.022],
      [0.0315, 0.0095],
      [0.026, 0.0045],
      [0.012, 0.0035],
      [0, 0.0035],
    ],
    floor: 0.0035,
    rim: 0.036,
    inner: (y) => (y < 0.0095 ? lerp(0.026, 0.0315, (y - 0.0045) / 0.005) : y < 0.022 ? lerp(0.0315, 0.0365, (y - 0.0095) / 0.0125) : lerp(0.0365, 0.0386, (y - 0.022) / 0.011)),
  },
  // a thali, 0.28 m across, its lip 0.02 m up
  plate: {
    pts: [
      [0, 0],
      [0.115, 0],
      [0.119, 0.001],
      [0.124, 0.006],
      [0.137, 0.017],
      [0.1405, 0.0185],
      [0.1405, 0.0205],
      [0.138, 0.0203],
      [0.135, 0.0185],
      [0.122, 0.0075],
      [0.117, 0.0032],
      [0.11, 0.0025],
      [0, 0.0025],
    ],
    floor: 0.0025,
    rim: 0.02,
  },
  // a tumbler, 0.07 m across its lip, 0.088 m tall
  tumbler: {
    pts: [
      [0, 0.002],
      [0.024, 0.002],
      [0.026, 0],
      [0.0285, 0],
      [0.029, 0.002],
      [0.0335, 0.08],
      [0.0352, 0.0862],
      [0.0346, 0.088],
      [0.0334, 0.0868],
      [0.0322, 0.08],
      [0.0274, 0.004],
      [0, 0.004],
    ],
    floor: 0.004,
    rim: 0.086,
    inner: (y) => lerp(0.0274, 0.0322, (y - 0.004) / 0.076),
  },
  // its davara, 0.106 m across, 0.044 m tall
  davara: {
    pts: [
      [0, 0.0015],
      [0.03, 0.0015],
      [0.032, 0],
      [0.035, 0],
      [0.036, 0.003],
      [0.046, 0.026],
      [0.051, 0.04],
      [0.0532, 0.0428],
      [0.0525, 0.0442],
      [0.0508, 0.0432],
      [0.0488, 0.04],
      [0.0442, 0.026],
      [0.034, 0.0045],
      [0, 0.0045],
    ],
    floor: 0.0045,
    rim: 0.043,
    inner: (y) => (y < 0.026 ? lerp(0.034, 0.0442, (y - 0.0045) / 0.0215) : lerp(0.0442, 0.0488, (y - 0.026) / 0.014)),
  },
  // a short glass for chai, 0.068 m across, 0.078 m tall
  glass: {
    pts: [
      [0, 0],
      [0.027, 0],
      [0.0285, 0.003],
      [0.034, 0.078],
      [0.0325, 0.078],
      [0.0265, 0.007],
      [0, 0.007],
    ],
    floor: 0.007,
    rim: 0.076,
    inner: (y) => lerp(0.0265, 0.0325, (y - 0.007) / 0.071),
  },
};

export function vesselGeo(kit, kind, seg = 64) {
  return kit.get(`geo:vessel:${kind}`, () => lathe(VESSELS[kind].pts, seg));
}

// ── a surface of food in a vessel: a disc, domed for a paste ──
export function discGeo(kit, dome = 0, lump = 0, seed = 1) {
  return kit.get(`geo:disc:${dome}:${lump}:${seed}`, () => {
    // (in rings, not a circle geometry's one fan, so that it can be domed)
    const rings = 14;
    const seg = 72;
    const pos = [];
    const uv = [];
    const idx = [];
    pos.push(0, 0, 0);
    uv.push(0.5, 0.5);
    for (let j = 1; j <= rings; j++) {
      const d = j / rings;
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        pos.push(Math.cos(a) * d, 0, -Math.sin(a) * d);
        uv.push(0.5 + Math.cos(a) * d * 0.5, 0.5 + Math.sin(a) * d * 0.5);
      }
    }
    for (let i = 0; i < seg; i++) idx.push(0, 1 + i, 1 + ((i + 1) % seg));
    for (let j = 1; j < rings; j++) {
      const a0 = 1 + (j - 1) * seg;
      const a1 = 1 + j * seg;
      for (let i = 0; i < seg; i++) {
        const i2 = (i + 1) % seg;
        idx.push(a0 + i, a1 + i, a1 + i2, a0 + i, a1 + i2, a0 + i2);
      }
    }
    const out = new THREE.BufferGeometry();
    for (let k = 0; k < pos.length; k += 3) {
      const [x, z] = [pos[k], pos[k + 2]];
      const d2 = x * x + z * z;
      pos[k + 1] = dome * (1 - d2) * (1 - 0.25 * d2) + (lump ? fbm(x * 3, 0, z * 3, seed) * lump * (1 - d2 * 0.7) : 0);
    }
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    out.setIndex(idx);
    out.computeVertexNormals();
    return out;
  });
}

// ── little things ──
function leafGeo() {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(0.2, 0.24, 0.7, 0.22, 1, 0);
  s.bezierCurveTo(0.7, -0.22, 0.2, -0.24, 0, 0);
  const g = new THREE.ShapeGeometry(s, 8);
  g.rotateX(-Math.PI / 2);
  g.translate(-0.5, 0, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, Math.abs(p.getZ(i)) * 0.5 + Math.sin((p.getX(i) + 0.5) * Math.PI) * 0.04);
  g.computeVertexNormals();
  return g;
}
function chilliGeo() {
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    pts.push(new THREE.Vector2(Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5) * (1 - t * 0.75) * 0.5 + 0.001, t));
  }
  const g = new THREE.LatheGeometry(pts, 10);
  g.rotateZ(-Math.PI / 2);
  g.translate(-0.5, 0, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + (p.getX(i) + 0.5) ** 2 * 0.25);
  g.computeVertexNormals();
  return g;
}
const BIT_GEO = {
  seed: () => new THREE.SphereGeometry(0.5, 8, 6),
  ball: () => lumpy(new THREE.SphereGeometry(0.5, 14, 10), 0.09, 4.4, 3),
  leaf: leafGeo,
  cube: () => new RoundedBoxGeometry(1, 1, 1, 2, 0.22),
  stick: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 9, 1).rotateZ(Math.PI / 2),
  chilli: chilliGeo,
  cashew: () => new THREE.TorusGeometry(1, 0.5, 8, 14, Math.PI * 1.05),
  sliver: () => new THREE.TorusGeometry(1, 0.18, 4, 12, Math.PI * 0.7).rotateX(-Math.PI / 2).scale(1, 0.35, 1),
  petal: () => new THREE.SphereGeometry(1, 6, 4, 0, 0.9, 1.1, 0.7).translate(0, -0.5, 0).scale(1, 1, 1),
  ring: () => new THREE.TorusGeometry(1, 0.32, 6, 14),
  // a ring lying flat, a slice of okra seen from above
  disc: () => new THREE.TorusGeometry(1, 0.42, 6, 14).rotateX(Math.PI / 2),
  grain: () => new THREE.CapsuleGeometry(0.5, 1, 1, 5).rotateZ(Math.PI / 2), // (a grain of rice is a few pixels: hundreds to a plate, each kept light)
  flake: () => new THREE.CircleGeometry(1, 7).rotateX(-Math.PI / 2),
};

// recipe: shape, size [length, height, width] (metres), colours, glossy, how far it sinks (a share of its height)
export const BITS = {
  mustard: { shape: 'seed', size: [0.0019, 0.0017, 0.0019], c: [0x2b1a12, 0x3d2516, 0x1c120c], sink: 0.3 },
  cumin: { shape: 'grain', size: [0.0016, 0.0005, 0.0005], c: [0x6b4a2a, 0x5a3c22] },
  pepper: { shape: 'ball', size: [0.0034, 0.0034, 0.0034], c: [0x1a1410, 0x2a1e16] },
  curry: { shape: 'leaf', size: [0.017, 0.012, 0.017], c: [0x22401a, 0x2c5220, 0x1b3414], gloss: true, sink: 0 },
  coriander: { shape: 'leaf', size: [0.006, 0.005, 0.012], c: [0x3f7d28, 0x4f8f30], sink: 0 },
  mint: { shape: 'leaf', size: [0.012, 0.008, 0.018], c: [0x3b7a2a, 0x2f6a22], sink: 0 },
  chilliRed: { shape: 'chilli', size: [0.032, 0.007, 0.007], c: [0x8a160c, 0x6a1208, 0x9a2410], gloss: true, sink: 0.2 },
  chilliGreen: { shape: 'ring', size: [0.0042, 0.003, 0.0042], c: [0x3f7a1e, 0x4f8a22] },
  greenChilli: { shape: 'chilli', size: [0.05, 0.008, 0.008], c: [0x3a7a1a, 0x2f6a14], gloss: true, sink: 0.3 },
  onion: { shape: 'petal', size: [0.009, 0.004, 0.009], c: [0xe8c7d8, 0xd9a6c4, 0xf2e2ea, 0xc890b0], gloss: true, sink: 0.2 },
  shallot: { shape: 'ball', size: [0.011, 0.009, 0.011], c: [0xc98aa4, 0xd8a4b8], gloss: true, sink: 0.5 },
  tomato: { shape: 'cube', size: [0.007, 0.004, 0.006], c: [0xc8261a, 0xd8381e, 0xa81a12], gloss: true, sink: 0.4 },
  potato: { shape: 'cube', size: [0.01, 0.008, 0.009], c: [0xf0c23a, 0xe8b42e, 0xf5d050, 0xe0a828, 0xf8dc70], sink: 0.5 },
  carrot: { shape: 'cube', size: [0.004, 0.004, 0.004], c: [0xe8701e, 0xf08a2a] },
  peas: { shape: 'seed', size: [0.006, 0.006, 0.006], c: [0x6a9a2a, 0x5a8a22], gloss: true },
  cucumber: { shape: 'cube', size: [0.006, 0.005, 0.006], c: [0xc9dca0, 0xa8c47a] },
  chana: { shape: 'seed', size: [0.004, 0.0024, 0.004], c: [0xe8c060, 0xd9a840] },
  urad: { shape: 'seed', size: [0.0034, 0.002, 0.0034], c: [0xf4ead0, 0xe8dcc0] },
  cashew: { shape: 'cashew', size: [0.0055, 0.0055, 0.0055], c: [0xe8c27a, 0xdcae5e, 0xf0d090], gloss: true, sink: 0 },
  garlic: { shape: 'ball', size: [0.008, 0.006, 0.005], c: [0xf2e6c8, 0xe8d8b0], gloss: true, sink: 0.3 },
  mango: { shape: 'cube', size: [0.012, 0.009, 0.01], c: [0xa83418, 0x8a2a10, 0xc8601e, 0xb84a1a], gloss: true, sink: 0.4 },
  drumstick: { shape: 'stick', size: [0.06, 0.0085, 0.0085], c: [0x5a7a2a, 0x4a6a22], sink: 0.1 },
  dal: { shape: 'seed', size: [0.004, 0.0016, 0.004], c: [0xf0c040, 0xe8b030] },
  pomegranate: { shape: 'seed', size: [0.0045, 0.005, 0.0045], c: [0xb0101e, 0xc8182a], gloss: true },
  birista: { shape: 'sliver', size: [0.006, 0.006, 0.006], c: [0x6a3410, 0x8a4a18, 0x4a2410], sink: 0 },
  sesame: { shape: 'seed', size: [0.0028, 0.0011, 0.0016], c: [0xf2e2c0, 0xe8d0a0] },
  peanut: { shape: 'ball', size: [0.0075, 0.0052, 0.0058], c: [0xc08a50, 0xa8703a, 0xd09a5a], gloss: true, sink: 0.2 },
  okra: { shape: 'disc', size: [0.0075, 0.009, 0.0075], c: [0x4f7a22, 0x5a6a1e, 0x6a5a1a, 0x3f6a1a], sink: 0.2 },
  gongura: { shape: 'leaf', size: [0.014, 0.008, 0.014], c: [0x2a3a14, 0x34401a, 0x22300f], sink: 0.4 },
  tamarindOil: { shape: 'flake', size: [0.006, 0.001, 0.006], c: [0xb8301a, 0xa82814], gloss: true, sink: 0 },
  rice: { shape: 'grain', size: [0.0056, 0.0019, 0.0019], c: [0xfbf8ef, 0xf5f1e4], sink: 0.35 },
  sona: { shape: 'grain', size: [0.0042, 0.0021, 0.0021], c: [0xfcfaf2, 0xf4f0e2], sink: 0.35 },
  semolina: { shape: 'seed', size: [0.003, 0.002, 0.003], c: [0xf0d898, 0xe6cc84, 0xf6e4b0, 0xead290], sink: 0.4 },
  grated: { shape: 'sliver', size: [0.004, 0.004, 0.003], c: [0xe8701e, 0xf08a2a], sink: 0 },
  karamFlake: { shape: 'flake', size: [0.0016, 0.001, 0.0016], c: [0xb8261a, 0x9a1a10, 0xc8402a], sink: 0 },
  podiFlake: { shape: 'flake', size: [0.0016, 0.001, 0.0016], c: [0x9a5a2a, 0xa8402a, 0x7a4220, 0xc89a5a], sink: 0 },
};

const dummy = new THREE.Object3D();
const col = new THREE.Color();

// instances: [{ p: [x, y, z], r: [x, y, z], s: number | [x, y, z], c }]
export function instances(kit, shape, list, gloss = false) {
  const geo = kit.get(`geo:bit:${shape}`, BIT_GEO[shape]);
  const mat = kit.get(`mat:bit:${gloss ? 1 : 0}`, () =>
    gloss ? new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2 }) : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62 }),
  );
  const m = kit.keep(new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)));
  m.count = list.length;
  list.forEach((it, i) => {
    dummy.position.set(...it.p);
    dummy.rotation.set(...(it.r ?? [0, 0, 0]));
    if (Array.isArray(it.s)) dummy.scale.set(...it.s);
    else dummy.scale.setScalar(it.s ?? 1);
    dummy.updateMatrix();
    m.setMatrixAt(i, dummy.matrix);
    m.setColorAt(i, col.set(it.c ?? 0xffffff));
  });
  m.instanceMatrix.needsUpdate = true;
  if (m.instanceColor) m.instanceColor.needsUpdate = true;
  m.castShadow = true;
  m.userData.base = list;
  return m;
}

// scatter recipes over a surface: what = [[name, count], …]; at(r) → [x, z] picks a
// place (default: anywhere in a disc of radius rad); h(x, z) its height; returns a group
export function sprinkle(kit, what, { rad = 0.03, h = () => 0, seed = 1, at = null, tilt = 0.35, scale = 1 } = {}) {
  const r = rng(seed);
  const pick =
    at ??
    (() => {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * rad;
      return [Math.cos(a) * d, Math.sin(a) * d];
    });
  const byShape = new Map();
  for (const [name, n] of what) {
    const b = BITS[name];
    const key = `${b.shape}:${b.gloss ? 1 : 0}`;
    if (!byShape.has(key)) byShape.set(key, { shape: b.shape, gloss: !!b.gloss, list: [] });
    for (let i = 0; i < n; i++) {
      const [x, z] = pick(r);
      const k = (0.75 + r() * 0.5) * scale;
      const s = [b.size[0] * k, b.size[1] * k, b.size[2] * k];
      const sink = (b.sink ?? 0.15) * s[1];
      byShape.get(key).list.push({ p: [x, h(x, z) + s[1] * 0.5 - sink, z], r: [(r() - 0.5) * tilt, r() * Math.PI * 2, (r() - 0.5) * tilt], s, c: b.c[Math.floor(r() * b.c.length)] });
    }
  }
  const g = new THREE.Group();
  for (const { shape, gloss, list } of byShape.values()) g.add(instances(kit, shape, list, gloss));
  return g;
}

// a mound's height at (x, z): a soft dome of radius rad and height ht, lumped
export const moundHeight =
  (rad, ht, lump = 0, seed = 1) =>
  (x, z) => {
    const d = Math.min(1, Math.hypot(x, z) / rad);
    return ht * Math.pow(1 - d * d, 0.75) + (lump ? fbm(x * 60, 0, z * 60, seed) * lump * (1 - d) : 0);
  };

// a mound mesh to match: a disc of radius rad lifted by moundHeight
export function moundGeo(kit, rad, ht, lump, seed) {
  return kit.get(`geo:mound:${rad}:${ht}:${lump}:${seed}`, () => {
    const h = moundHeight(rad, ht, lump, seed);
    const g = new THREE.SphereGeometry(1, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const d = Math.sqrt(Math.max(0, 1 - y * y));
      const [x, z] = [p.getX(i) * rad, p.getZ(i) * rad];
      // (spread the rings evenly across the disc, not bunched at the top)
      const k = d > 1e-6 ? Math.acos(Math.min(1, y)) / (Math.PI / 2) / d : 0;
      const [xx, zz] = [x * k, z * k];
      p.setXYZ(i, xx, Math.max(0.0005, h(xx, zz)), zz);
    }
    g.computeVertexNormals();
    return g;
  });
}

export const shadows = (o, cast = true, receive = true) => {
  o.traverse((m) => {
    if (m.isMesh) {
      m.castShadow = cast;
      m.receiveShadow = receive;
    }
  });
  return o;
};
