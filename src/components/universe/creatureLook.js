// The look of a creature Meshy made as a mesh alone (scripts/meshy-creatures.mjs:
// the purrgil, the rime ray, the ember skitter and the lantern jelly), painted
// here in its species' colours (events/species.js): each vertex dark above and
// pale below by which way it faces (shade), with a lighter line along the
// flank, as a sea animal is, and a faint glow of its own colour. A painted
// creature costs no texture bytes, and the same mesh can be any of a kind's
// colours.
//
// Over the paint, its skin: maps made here on the first ask for a kind (a
// hide's mottling, creases and, for the purrgil, throat pleats under it; a
// kind's own marks: the purrgil's rows of pale spots and the jelly's ribs
// glowing their kind's colour, the skitter's ember cracks, the ray's dapples),
// laid on UVs wrapped round the body. And its swim: two morph targets that,
// weighted by the cosine and the sine of the clock, are a travelling wave
// down the body (the purrgil's and the whale's slow beat, the tail swinging
// most; the ray's wings rippling out to their tips; the skitter's wings'
// buzz; the jelly's bell pulsing, its tentacles swaying), so a mesh, or an
// instanced herd of it, swims on both renderers with no shader of its own.
//
// paint(geometry, species) → geometry: its `color` attribute set from its normals (made first
//   where it has none), in the frame it's drawn in, so after it's turned and fitted
// skin(geometry, species) → geometry: UVs wrapped round it for the kind's skin (along it from
//   its nose at −z, and from its back round to its belly, the same on both sides, so no seam
//   shows); none for a kind without one
// creatureMaterial(species, { skin }) → a lit material that shows those colours and glows its
//   own a little; with `skin` (the default), its skin's maps on it (the glow then in its marks)
// skinMaps(species) → { map, normal, rough, glow } | null: the kind's skin, made once a page
// swim(geometry, species) → geometry: the kind's two swim targets added (morphTargetsRelative),
//   its bounds made again round the whole stroke; unchanged for a kind that doesn't swim
// swimAt(species, t, phase, out = [0, 0]) → out: the two targets' weights at `t` seconds, a
//   creature `phase` radians into its stroke (all 0 for a kind that doesn't swim)
// SWIM: each kind's stroke: how (`tube` down the body, `flap` out along the wings, `pulse` of
//   a bell), how far (of its length, or a wing's span), how long a beat (s), and how much what
//   hangs under it sways (`trail`)
// GLOW: how strongly each glows its own colour (the skitters' embers most); TONE: a skinned
//   material's colour (its map's tone is stored under 1, this lifts it back)

import * as THREE from 'three';
import { heightToNormal, tileCells, tileFbm } from '../../lib/texture';
import { SPECIES, shade } from './events/species';

export const GLOW = Object.freeze({ purrgil: 0.08, ray: 0.12, skitter: 0.7, jelly: 0.5, whale: 0.08, grazer: 0.05 });

export const SWIM = Object.freeze({
  purrgil: Object.freeze({ how: 'tube', amount: 0.06, beat: 3.4, trail: 0.5 }),
  whale: Object.freeze({ how: 'tube', amount: 0.045, beat: 4.2 }),
  grazer: Object.freeze({ how: 'tube', amount: 0.02, beat: 5 }),
  ray: Object.freeze({ how: 'flap', amount: 0.16, beat: 2.4 }),
  skitter: Object.freeze({ how: 'flap', amount: 0.35, beat: 0.3 }),
  jelly: Object.freeze({ how: 'pulse', amount: 0.12, beat: 2.2 }),
});

export function paint(geometry, species) {
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
  const n = geometry.getAttribute('normal');
  const colours = new Float32Array(n.count * 3);
  const c = [0, 0, 0];
  for (let i = 0; i < n.count; i++) {
    shade(species, n.getY(i), c);
    colours[i * 3] = c[0];
    colours[i * 3 + 1] = c[1];
    colours[i * 3 + 2] = c[2];
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return geometry;
}

// ── the skin ──
// Each kind's skin, as a picture over u (along it, nose to tail; for the jelly, its bell's
// crown to its tentacles' ends) and v (from its back at 0 round to its belly at 1, the same
// on either side): its colour as a multiplier of the paint (about 1), its relief, its
// roughness, and where it glows: 256 by 128, about 0.5 MB of texture memory for a kind's four,
// made on the first ask for it (the warm, meshyProps.js: when its model comes in).
const W = 256;
const H = 128;
const TAU = Math.PI * 2;
const clamp01 = (x) => Math.min(1, Math.max(0, x));

// how each kind's UVs go on (skin())
export const WRAP = Object.freeze({ purrgil: 'tube', ray: 'flat', skitter: 'flat', jelly: 'bell' });
const SKINS = {
  // a smooth hide, mottled, creased across its length, pleated under its throat, and rows
  // of pale spots along each flank that glow its kind's blue
  purrgil: () => {
    const mottle = tileFbm(41, { base: 4, octaves: 5 });
    const crease = tileFbm(42, { base: 8, octaves: 3, ridged: true });
    const spots = tileCells(43, 18);
    return {
      at: (u, v) => {
        const m = mottle(u, v);
        const pleat = v > 0.62 ? Math.abs(Math.sin(v * TAU * 9)) * smoothIn(0.62, 0.75, v) * (1 - smoothIn(0.15, 0.5, u)) : 0;
        const c = spots(u * 2, v);
        const row = Math.exp(-(((v - 0.36) / 0.07) ** 2)) + 0.7 * Math.exp(-(((v - 0.5) / 0.05) ** 2));
        const spot = (1 - smoothIn(0.12, 0.3, c.near)) * row * (0.25 + 0.75 * smoothIn(0.1, 0.25, u)) * (1 - smoothIn(0.8, 0.95, u));
        const h = m * 0.55 + crease(u, v) * 0.3 - pleat * 0.35;
        return { tone: 0.82 + m * 0.3 + spot * 0.55, h, rough: 0.85 + (1 - m) * 0.2, glow: 0.2 + spot * 0.8 };
      },
      strength: 2.2,
    };
  },
  // a ray's back dappled darker, its wings' edges paler
  ray: () => {
    const mottle = tileFbm(51, { base: 6, octaves: 4 });
    const dapple = tileCells(52, 14);
    return {
      at: (u, v) => {
        const d = dapple(u, v);
        const spot = 1 - smoothIn(0.15, 0.35, d.near);
        const edge = smoothIn(0.75, 1, v);
        return { tone: 0.9 + mottle(u, v) * 0.2 - spot * 0.25 + edge * 0.25, h: mottle(u, v) * 0.6 + d.edge * 0.4, rough: 0.7 + d.near * 0.2, glow: 0.3 + edge * 0.7 };
      },
      strength: 1.6,
    };
  },
  // a skitter's dark wings and shell, cracked, its embers glowing between the plates
  skitter: () => {
    const plates = tileCells(61, 10);
    const grit = tileFbm(62, { base: 8, octaves: 3 });
    return {
      at: (u, v) => {
        const p = plates(u, v);
        const crack = 1 - smoothIn(0.02, 0.08, p.edge);
        return { tone: 0.85 + grit(u, v) * 0.25 + crack * 0.4, h: (1 - crack) * (0.5 + p.near * 0.3) + grit(u, v) * 0.2, rough: 0.9 - crack * 0.4, glow: 0.05 + crack };
      },
      strength: 3,
    };
  },
  // a jelly's bell ribbed from its crown down, the ribs lit
  jelly: () => {
    const soft = tileFbm(71, { base: 4, octaves: 3 });
    return {
      at: (u, v) => {
        const rib = Math.abs(Math.cos(v * TAU * 4)) ** 6;
        const rim = Math.exp(-(((u - 0.42) / 0.05) ** 2));
        return { tone: 0.85 + soft(u, v) * 0.2 + rib * 0.3, h: rib * 0.6 + soft(u, v) * 0.3, rough: 0.5, glow: 0.35 + rib * 0.5 + rim * 0.6 };
      },
      strength: 1.4,
    };
  },
};
function smoothIn(a, b, x) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

const madeSkins = new Map();
function dataTexture(data) {
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

// (the picture each kind's skin makes, as bytes: tests read it without a texture)
export function skinPixels(species) {
  const make = SKINS[species];
  if (!make) return null;
  const { at, strength } = make();
  const tone = new Uint8ClampedArray(W * H * 4);
  const height = new Uint8ClampedArray(W * H * 4);
  const rough = new Uint8ClampedArray(W * H * 4);
  const glow = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const s = at(x / W, y / H);
      const i = (y * W + x) * 4;
      // (the tone multiplies the paint: 1 is as painted, kept under 1 so it fits a byte; the
      // material's colour lifts it back)
      const k = clamp01(s.tone / TONE) * 255;
      tone[i] = tone[i + 1] = tone[i + 2] = k;
      tone[i + 3] = 255;
      // (flat where the two sides meet, along the spine and the belly, so the mirrored relief
      // shows no seam there)
      const seam = smoothIn(0, 0.06, y / H) * (1 - smoothIn(0.94, 1, y / H));
      height[i] = clamp01(0.5 + (s.h - 0.5) * seam) * 255;
      rough[i] = 255;
      rough[i + 1] = clamp01(s.rough) * 255;
      rough[i + 3] = 255;
      const g = clamp01(s.glow) * 255;
      glow[i] = glow[i + 1] = glow[i + 2] = g;
      glow[i + 3] = 255;
    }
  return { tone, normal: heightToNormal(height, W, H, strength), rough, glow };
}
// (the most a skin lightens the paint: a skinned material's colour is this, to lift it back)
export const TONE = 1.5;

export function skinMaps(species) {
  if (!SKINS[species]) return null;
  if (madeSkins.has(species)) return madeSkins.get(species);
  const p = skinPixels(species);
  // (all four read as plain numbers: the tone a multiplier, the glow a mask of the kind's colour)
  const maps = { map: dataTexture(p.tone), normal: dataTexture(p.normal), rough: dataTexture(p.rough), glow: dataTexture(p.glow) };
  for (const k of Object.keys(maps)) maps[k].name = `skin-${species}-${k}`;
  madeSkins.set(species, maps);
  return maps;
}

// UVs for a kind's skin, by how it wraps: `tube` round a body along z (u nose to tail, v by
// the angle from its back, mirrored side to side), `flat` across a ray seen from above (u along
// it, v out from its spine to its wingtip), `bell` down a jelly (u from its crown down, v round it,
// mirrored)
export function skin(geometry, species) {
  const wrap = WRAP[species];
  if (!wrap) return geometry;
  const pos = geometry.getAttribute('position');
  geometry.computeBoundingBox();
  const b = geometry.boundingBox;
  const mid = b.getCenter(new THREE.Vector3());
  const size = b.getSize(new THREE.Vector3());
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) - mid.x;
    const y = pos.getY(i) - mid.y;
    const z = pos.getZ(i);
    let u;
    let v;
    if (wrap === 'flat') {
      u = (z - b.min.z) / Math.max(size.z, 1e-6);
      v = Math.abs(x) / Math.max(size.x / 2, 1e-6);
    } else if (wrap === 'bell') {
      u = (b.max.y - pos.getY(i)) / Math.max(size.y, 1e-6);
      v = Math.abs(Math.atan2(x, z - mid.z)) / Math.PI;
    } else {
      u = (z - b.min.z) / Math.max(size.z, 1e-6);
      v = Math.abs(Math.atan2(x, y)) / Math.PI;
    }
    uv[i * 2] = u;
    uv[i * 2 + 1] = v;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geometry;
}

export function creatureMaterial(species, { skin: skinned = true } = {}) {
  const s = SPECIES[species] ?? SPECIES.whale;
  const maps = skinned ? skinMaps(species) : null;
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    metalness: 0.05,
    emissive: new THREE.Color(s.colours.glow),
    emissiveIntensity: GLOW[species] ?? 0.08,
  });
  if (maps) {
    m.map = maps.map;
    m.color.setScalar(TONE);
    m.normalMap = maps.normal;
    m.roughnessMap = maps.rough;
    m.emissiveMap = maps.glow;
    // (the glow is in its marks now, not all over: as bright on the whole, brighter in them)
    m.emissiveIntensity = (GLOW[species] ?? 0.08) * 2.5;
  }
  return m;
}

// ── the swim ──
// The two targets of a travelling wave: a point's offset is f(p)·sin(k·s − ωt), which is
// f(p)·sin(k·s)·cos(ωt) − f(p)·cos(k·s)·sin(ωt), so target A is f·sin(k·s), target B
// −f·cos(k·s), weighted by cos(ωt) and sin(ωt). The same weights per instance swim a herd.
export function swim(geometry, species) {
  const stroke = SWIM[species];
  if (!stroke) return geometry;
  const pos = geometry.getAttribute('position');
  geometry.computeBoundingBox();
  const b = geometry.boundingBox;
  const size = b.getSize(new THREE.Vector3());
  const mid = b.getCenter(new THREE.Vector3());
  const length = Math.max(size.x, size.y, size.z, 1e-6);
  const a = new Float32Array(pos.count * 3);
  const c = new Float32Array(pos.count * 3);
  const k = TAU; // (one whole wave down the body)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const o = i * 3;
    if (stroke.how === 'tube') {
      // (nose at −z: s 0 there, 1 at the tail; the nose bobs a little, the tail swings most)
      const s = (z - b.min.z) / Math.max(size.z, 1e-6);
      const f = stroke.amount * length * (0.12 + 0.88 * s * s);
      a[o + 1] = f * Math.sin(k * s);
      c[o + 1] = -f * Math.cos(k * s);
      // (what hangs under it, the purrgil's tentacles, swaying fore and aft, the more the further down)
      const hang = stroke.trail ? Math.max(0, (mid.y - y) / Math.max(size.y, 1e-6) - 0.12) : 0;
      if (hang > 0) {
        const g = stroke.trail * stroke.amount * length * hang * 2;
        a[o + 2] += g * Math.sin(k * (s + hang));
        c[o + 2] -= g * Math.cos(k * (s + hang));
      }
    } else if (stroke.how === 'flap') {
      // (out along each wing from the spine, rippling to the tip)
      const w = Math.abs(x - mid.x) / Math.max(size.x / 2, 1e-6);
      const f = stroke.amount * (size.x / 2) * w * w;
      a[o + 1] = f * Math.sin((Math.PI / 2) * w);
      c[o + 1] = -f * Math.cos((Math.PI / 2) * w);
    } else if (stroke.how === 'pulse') {
      // (the bell, the top half, drawn in and let out; the tentacles below swaying)
      const h = (y - b.min.y) / Math.max(size.y, 1e-6);
      const bell = smoothIn(0.45, 0.7, h);
      const hang = 1 - smoothIn(0.2, 0.55, h);
      a[o] = -(x - mid.x) * stroke.amount * bell;
      a[o + 2] = -(z - mid.z) * stroke.amount * bell;
      a[o + 1] = size.y * stroke.amount * 0.3 * bell;
      c[o] = size.y * stroke.amount * 0.5 * hang * hang * Math.sin(TAU * h);
      c[o + 2] = size.y * stroke.amount * 0.5 * hang * hang * Math.cos(TAU * h);
    }
  }
  geometry.morphAttributes.position = [new THREE.Float32BufferAttribute(a, 3), new THREE.Float32BufferAttribute(c, 3)];
  geometry.morphTargetsRelative = true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export function swimAt(species, t, phase = 0, out = [0, 0]) {
  const stroke = SWIM[species];
  if (!stroke) {
    out[0] = out[1] = 0;
    return out;
  }
  const w = (TAU / stroke.beat) * t + phase;
  out[0] = Math.cos(w);
  out[1] = Math.sin(w);
  return out;
}
