// The gate's ring (gateway.js's buildMouth hangs it round the mouth): an
// Imperial hyperspace gate, built in the films' industrial way as the Star
// Destroyers beside it are, an original design and no ship's copy. A massive
// ring of grey hull in armoured sections, a trench recessed round its face
// and joints between the sections, greeble panels on the plates; four heavy
// emitter pylons on the diagonals, out past the ring and forward over the
// mouth, an emitter at each one's head; emitter nodes round the inner rim,
// glowing blue-white, that the field's crackle runs between
// (gatewayGlsl.js's CRACKLE_FRAG, at the same angles: NODE_AT); and small red
// and white running lights round the outer rim, blinking in sequence.
//
// Everything is in mouth radii, in the mouth's own face (gateway.js's
// `face`: the ring in its x–y plane, +z the way it looks, toward the camera),
// the inner rim at 1 so the field (drawn out to MOUTH_EDGE, 1.07) has its
// edge behind the hull. Four draws: the sections (one section, instanced
// round), the pylons (one, instanced four times), the lights (one sphere,
// instanced for every node, emitter and running light) and nothing else; a
// small device has fewer sections, plainer, and fewer lights.
//
// RING, PYLON, CHASE: its numbers. NODE_AT: the inner rim's radius the nodes
// stand at. sectionsOf(small) → how many sections. lightsOf(n) → [{ kind:
// 'node' | 'tip' | 'red' | 'white', at: [x, y, z], size, seq }]: where every
// light is (seq: 0 … 1, its place in the running lights' sequence).
// blinkAt(seq, t) → 0 … 1: a running light, lit as the sequence passes it.
// chargeOf(pulse, surge) → how hard the emitters burn (1 at rest).
// reachOf(n) → how far from the middle any of it comes, in mouth radii.
//
// The hull wears the space hull's plating (lib/three/hull/materials.js's
// `plating` set: colour, normal, and occlusion, roughness and metalness, at
// 4,096 on High and Ultra, 2,048 on Mid, 1,024 on Low), laid round the ring
// along its arc at one size (`tile` mouth radii a repeat, about two sections)
// and its relief again DETAIL times finer for close by, under the shades in
// its vertices; raised plates on its faces and rim, each its own shade, with
// darker ribs over their seams, carry the panelling from far off. The field lights it as a light does: what
// each corner sees of the mouth is baked into a second UV (fieldLight), read
// through a two-texel ramp as the material's light map, so the inner rim
// and the pylons' heads over the mouth take its blue and the face that
// looks away from it takes none; nothing is lit from nowhere.
//
// fieldLight(p, n) → 0 … 1: the field's light on a point p of the ring facing n
// buildRing({ small, node, glow, tile, level, load }) → { group, light(t, pulse, surge), ready, dispose() }
//   tile: mouth radii a repeat of the plating (TILE); level: lib/detail's; load: a
//   test's stand-in for the texture loader; ready: settles once its maps are in
//   node: the emitters' colour (linear, over 1 to bloom); glow: the hull's
//   faint light from the field (the gate home's are gold); light(): the
//   lights and the hull's glow by the clock and the show (gateway.js's
//   aim calls it each frame the mouth is seen).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { creased } from '../../lib/three/grain';
import { hullMapUrl } from '../../lib/three/hull/materials';
import { loadTexture } from '../../lib/three/textures';
import { detailLevel } from '../../lib/detail';

export const RING = Object.freeze({
  inner: 1, // the inner rim, where the field's edge goes behind it
  outer: 1.42, // the outer rim
  depth: 0.12, // half its thickness, front to back
  trench: Object.freeze([1.17, 1.235]), // the trench recessed round its face
  gap: 0.012, // half a joint between two sections, in radians
});
// the emitter pylons: on the diagonals, out past the outer rim, forward over the mouth to a head
export const PYLON = Object.freeze({ angles: Object.freeze([1, 3, 5, 7].map((k) => (k * Math.PI) / 4)), out: 1.84, fore: 0.56, head: 1.05 });
// the running lights' sequence: once round in `lap` seconds, each lit for `tail` of it
export const CHASE = Object.freeze({ lap: 2.4, tail: 0.14 });
export const NODE_AT = 0.97;

export const sectionsOf = (small) => (small ? 12 : 16);

export function lightsOf(n) {
  const out = [];
  const step = (Math.PI * 2) / n;
  // the nodes, one a section, at its middle on the inner rim (the crackle runs between them)
  for (let k = 0; k < n; k++) {
    const a = k * step;
    out.push({ kind: 'node', at: [Math.cos(a) * NODE_AT, Math.sin(a) * NODE_AT, 0.03], size: 0.032, seq: 0 });
  }
  // an emitter at each pylon's head, facing in over the mouth
  for (const a of PYLON.angles) out.push({ kind: 'tip', at: [Math.cos(a) * PYLON.head, Math.sin(a) * PYLON.head, PYLON.fore - 0.1], size: 0.045, seq: 0 });
  // the running lights, two a section on the outer rim's front edge, red and white by turns, in sequence round it
  for (let i = 0; i < n * 2; i++) {
    const a = (i + 0.5) * (step / 2);
    const r = RING.outer - 0.03;
    out.push({ kind: i % 2 ? 'white' : 'red', at: [Math.cos(a) * r, Math.sin(a) * r, RING.depth - 0.005], size: 0.016, seq: i / (n * 2) });
  }
  return out;
}

export function blinkAt(seq, t) {
  // how long since the sequence last passed it, as a share of a lap
  const since = (((t / CHASE.lap - seq) % 1) + 1) % 1;
  return since < CHASE.tail ? (1 - since / CHASE.tail) ** 2 : 0;
}

export const chargeOf = (pulse, surge) => 1 + 0.25 * Math.max(0, pulse - 0.5) + 1.6 * surge;

export function reachOf(n) {
  const lights = lightsOf(n).map(({ at }) => Math.hypot(...at));
  // (the pylon's fin, its furthest out, and its head, its furthest forward: pylonGeometry's corners)
  return Math.max(Math.hypot(PYLON.out + 0.015, 0.12, 0.1), Math.hypot(1.45, 0.12, PYLON.fore), ...lights);
}

// The field's light on the hull: the mouth as a disc of sources (its middle, a ring at half its radius, a ring
// near its edge), each seen by the cosine of the corner's facing and the square of how far.
const SOURCES = (() => {
  const out = [[0, 0, 0, 1]];
  for (let i = 0; i < 8; i++) out.push([Math.cos((i / 8) * Math.PI * 2) * 0.55, Math.sin((i / 8) * Math.PI * 2) * 0.55, 0, 1]);
  for (let i = 0; i < 16; i++) out.push([Math.cos((i / 16) * Math.PI * 2) * 0.9, Math.sin((i / 16) * Math.PI * 2) * 0.9, 0, 1]);
  return out;
})();
const fieldSum = (p, n) => {
  let e = 0;
  for (const [x, y, z, w] of SOURCES) {
    const d = [x - p[0], y - p[1], z - p[2]];
    const r2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] + 0.02;
    e += (w * Math.max(0, (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / Math.sqrt(r2))) / r2;
  }
  return e;
};
const FIELD_AT_RIM = fieldSum([RING.inner, 0, 0], [-1, 0, 0]);
export const fieldLight = (p, n) => Math.min(1, fieldSum(p, n) / FIELD_AT_RIM);
// (mouth radii a repeat of the plating: about two sections' arc, so its panels are a third of a section, hull
// panels the size of the ring and not a chequer; DETAIL: the same plating's relief again at a fifth of that, over
// it, for what holds up close, faded where it would be finer than a pixel)
export const TILE = 0.9;
export const DETAIL = 5;
const GLOW_GAIN = 21; // (the field's light on the rim against the glow it was given: the rim about as bright as the field's edge)

// a built piece's maps' UVs: `uv` a repeat a `tile`, laid round the ring on its sections (`round`: along the arc
// and out, or along the arc and through on the rims, so the plating's panel lines run with the ring's own) and
// flat across the way each corner faces on the pylons; `uv1` the field's light there (fieldLight), for the light
// map's ramp
function dressed(geo, tile, round = false) {
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const uv = new Float32Array(pos.count * 2);
  const uv1 = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const p = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const n = [nor.getX(i), nor.getY(i), nor.getZ(i)];
    const [ax, ay, az] = n.map(Math.abs);
    const r = Math.hypot(p[0], p[1]);
    // (round: a section is built round angle 0, so its arc is unbroken; a face looks along z or out and in)
    const arc = Math.atan2(p[1], p[0]) * (round ? Math.max(r, 0.5) : 0);
    // (and on a side that looks along the arc, a block's or a joint's, out and through)
    const radial = Math.abs(n[0] * p[0] + n[1] * p[1]) / Math.max(r, 1e-6);
    const [u, v] = round
      ? az >= Math.max(ax, ay)
        ? [arc, r]
        : radial >= Math.abs(n[1] * p[0] - n[0] * p[1]) / Math.max(r, 1e-6)
          ? [arc, p[2]]
          : [r, p[2]]
      : ax >= ay && ax >= az
        ? [p[2], p[1]]
        : ay >= az
          ? [p[0], p[2]]
          : [p[0], p[1]];
    uv[i * 2] = u / tile;
    uv[i * 2 + 1] = v / tile;
    uv1[i * 2] = fieldLight(p, n);
    uv1[i * 2 + 1] = 0.5;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
  return geo;
}

// ── Building it ──

// a piece's corners all the one shade (the hull's vertex colours: plates pale, the trench and joints dark)
function shaded(geo, shade) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  const n = g.getAttribute('position').count;
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(shade), 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  g.clearGroups();
  return g;
}

// a section of the ring's hull swept round a0 … a1 from its profile, [r, z]
// corners going round anticlockwise (so it faces out), its chamfers catching
// the light where it turns
function swept(profile, a0, a1, segs) {
  const g = new THREE.LatheGeometry(
    profile.map(([r, z]) => new THREE.Vector2(r, z)),
    segs,
    a0 + Math.PI / 2,
    a1 - a0,
  );
  g.rotateX(Math.PI / 2); // (the lathe turns round its y; the ring round the face's z, its profile's z the face's)
  return g;
}

// a block in the ring's own frame: `r` out and `a` round, its sides along and across the radius
function block(r, a, z, [dr, dt, dz]) {
  const g = new THREE.BoxGeometry(dr, dt, dz);
  g.rotateZ(a);
  g.translate(Math.cos(a) * r, Math.sin(a) * r, z);
  return g;
}

// the same throws of the dice every visit
function dice(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

// one section, round its middle (angle 0): the core under the joints and the
// trench, the inner plate with its lip, the outer plate with its chamfered
// rim, the node's housing, and its greebles
function sectionGeometry(n, small) {
  const h = Math.PI / n;
  const g = RING.gap;
  const { inner, outer, depth, trench } = RING;
  const segs = small ? 3 : 6;
  const [t0, t1] = trench;
  const floor = depth * 0.55;
  const parts = [
    // (the core, dark in the joints and the trench's floor)
    shaded(swept([[inner + 0.01, -depth * 0.7], [outer - 0.02, -depth * 0.7], [outer - 0.02, floor], [inner + 0.01, floor], [inner + 0.01, -depth * 0.7]], -h, h, segs), 0.32),
    shaded(swept([[inner, -depth * 0.85], [t0, -depth * 0.85], [t0, depth * 0.62], [t0 - 0.025, depth], [inner + 0.05, depth], [inner, depth * 0.6], [inner, -depth * 0.85]], -h + g, h - g, segs), 0.84),
    shaded(swept([[t1, -depth * 0.8], [outer, -depth * 0.8], [outer, depth * 0.3], [outer - 0.045, depth * 0.84], [t1 + 0.02, depth * 0.84], [t1, depth * 0.6], [t1, -depth * 0.8]], -h + g, h - g, segs), 0.72),
    // the node's housing, at the section's middle, standing in off the inner rim
    shaded(block(inner - 0.012, 0, 0.0, [0.05, 0.085, depth * 1.4]), 0.5),
  ];
  // raised plates on the two faces and round the rim, each its own shade, a gap between them: the panelling that
  // carries from far off (a small device has them broader and fewer)
  const plate = dice(31 * n + (small ? 7 : 0));
  const plates = (r0, r1, z0, cols, lift) => {
    const span = 2 * (h - g) - 0.012;
    for (let i = 0; i < cols; i++) {
      const a0 = -h + g + 0.006 + (span * i) / cols + 0.004;
      const a1 = -h + g + 0.006 + (span * (i + 1)) / cols - 0.004;
      const t = lift * (0.6 + plate() * 0.8);
      parts.push(shaded(swept([[r0, z0], [r1, z0], [r1, z0 + t], [r0, z0 + t], [r0, z0]], a0, a1, small ? 1 : 2), 0.66 + plate() * 0.3));
    }
  };
  plates(inner + 0.055, t0 - 0.03, depth, small ? 2 : 3, 0.009);
  plates(t1 + 0.025, t1 + 0.085, depth * 0.84, small ? 2 : 4, 0.01);
  plates(t1 + 0.09, outer - 0.05, depth * 0.84, small ? 3 : 5, 0.009);
  // ribs over the seams of the two faces' big plates, standing proud of them and darker: the section's frame,
  // what reads as panels from the approach
  const ribs = (r0, r1, z, cols, wide) => {
    const span = 2 * (h - g) - 0.012;
    for (let i = 0; i <= cols; i++) {
      const a = -h + g + 0.006 + (span * i) / cols;
      parts.push(shaded(block((r0 + r1) / 2, a, z, [r1 - r0, wide, 0.022]), 0.36));
    }
  };
  ribs(inner + 0.045, t0 - 0.02, depth + 0.009, small ? 2 : 3, 0.016);
  ribs(t1 + 0.015, outer - 0.04, depth * 0.84 + 0.01, small ? 3 : 5, 0.014);
  // and a band round each face between its rows of plates
  parts.push(shaded(swept([[t1 + 0.084, depth * 0.84], [t1 + 0.092, depth * 0.84], [t1 + 0.092, depth * 0.84 + 0.016], [t1 + 0.084, depth * 0.84 + 0.016], [t1 + 0.084, depth * 0.84]], -h + g, h - g, segs), 0.36));
  if (!small) {
    // a conduit along the trench's floor, beside its machinery
    const at = (t0 + t1) / 2 + 0.022;
    parts.push(shaded(swept([[at - 0.007, floor], [at + 0.007, floor], [at + 0.007, floor + 0.014], [at - 0.007, floor + 0.014], [at - 0.007, floor]], -h, h, segs), 0.3));
  }
  // (round the rim: a course of plates standing a little out of it)
  for (let i = 0; i < (small ? 2 : 3); i++) {
    const cols = small ? 2 : 3;
    const span = 2 * (h - g) - 0.012;
    const a0 = -h + g + 0.006 + (span * i) / cols + 0.004;
    const a1 = -h + g + 0.006 + (span * (i + 1)) / cols - 0.004;
    const t = 0.004 + plate() * 0.005;
    parts.push(shaded(swept([[outer, -depth * 0.72], [outer + t, -depth * 0.72], [outer + t, depth * 0.24], [outer, depth * 0.24], [outer, -depth * 0.72]], a0, a1, small ? 1 : 2), 0.6 + plate() * 0.3));
  }
  if (!small) {
    const roll = dice(66 * n);
    // in the trench: machinery, boxes of all sizes along its floor
    for (let i = 0; i < 5; i++) {
      const a = -h + (2 * h * (i + 0.2 + roll() * 0.6)) / 5;
      parts.push(shaded(block((trench[0] + trench[1]) / 2, a, floor + 0.012, [0.035 + roll() * 0.02, 0.03 + roll() * 0.05, 0.02 + roll() * 0.03]), 0.42 + roll() * 0.2));
    }
    // on the outer plate: raised panels, and a heavier block or two
    for (let i = 0; i < 4; i++) {
      const a = -h + (2 * h * (i + 0.15 + roll() * 0.7)) / 4;
      const big = roll() < 0.3;
      parts.push(shaded(block(trench[1] + 0.04 + roll() * 0.1, a, depth * 0.86 + (big ? 0.022 : 0.008), big ? [0.07, 0.06, 0.045] : [0.05 + roll() * 0.05, 0.03 + roll() * 0.04, 0.016]), 0.6 + roll() * 0.25));
    }
    // on the inner plate: a row of vents either side of the node
    for (const s of [-1, 1]) parts.push(shaded(block(inner + 0.09, s * h * 0.5, depth + 0.006, [0.06, 0.1, 0.012]), 0.55));
    // and the back: plainer, a few ribs
    for (let i = 0; i < 2; i++) parts.push(shaded(block((inner + outer) / 2, -h * 0.5 + i * h, -depth - 0.01, [outer - inner - 0.08, 0.025, 0.02]), 0.45));
  }
  const geo = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return creased(geo);
}

// one pylon, along +x, from its side: its root clamped over the rim, a fin
// out past it, an arm forward and a head reaching in over the mouth, its
// emitter under the head's end (lightsOf's 'tip'); then its conduits and hatches
function pylonGeometry(small) {
  const { out, fore } = PYLON;
  const side = new THREE.Shape(
    [
      [1.3, -0.16],
      [out, -0.07],
      [out, 0.06],
      [1.6, 0.17],
      [1.47, 0.19],
      [1.45, fore],
      [1.07, fore],
      [1.04, fore - 0.08],
      [1.3, fore - 0.12],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
  );
  const w = 0.2;
  const b = small ? 0 : 0.012;
  const body = new THREE.ExtrudeGeometry(side, { depth: w - 2 * b, bevelEnabled: Boolean(b), bevelThickness: b, bevelSize: b, bevelSegments: 1 });
  body.translate(0, 0, -w / 2 + b);
  body.rotateX(Math.PI / 2); // (its side's y the face's z, forward; its width across)
  const box = (x, y, z, size, shade) => {
    const g = new THREE.BoxGeometry(...size);
    g.translate(x, y, z);
    return shaded(g, shade);
  };
  const parts = [shaded(body, 0.56)];
  if (!small) {
    parts.push(
      box(1.47, 0.07, (0.19 + fore) / 2, [0.02, 0.025, fore - 0.24], 0.36), // conduits up the arm
      box(1.47, -0.07, (0.19 + fore) / 2, [0.02, 0.025, fore - 0.24], 0.36),
      box(1.55, 0, 0.18, [0.12, 0.14, 0.03], 0.5), // a hatch on the root
      box(1.75, 0, 0.07, [0.08, 0.1, 0.03], 0.45), // and a block on the fin
      box(1.25, 0, fore + 0.008, [0.24, 0.1, 0.016], 0.55), // a panel on the head
    );
  }
  const geo = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return creased(geo);
}

// the plating's relief again at DETAIL times its repeat, laid over its own (the panels a hull's size from far, their
// rivets and fine seams close), and faded out where a repeat of it is under a few dozen pixels, so it never
// glitters; the one normal map, a second read of it
export const DETAIL_NORMAL = `
  {
    vec2 fineUv = vNormalMapUv * ${DETAIL.toFixed(1)};
    vec3 fineN = texture2D( normalMap, fineUv ).xyz * 2.0 - 1.0;
    #if defined( USE_PACKED_NORMALMAP )
      fineN = vec3( fineN.xy, sqrt( saturate( 1.0 - dot( fineN.xy, fineN.xy ) ) ) );
    #endif
    float fine = 1.0 - smoothstep( 0.04, 0.15, max( length( dFdx( fineUv ) ), length( dFdy( fineUv ) ) ) );
    mapN.xy += fineN.xy * normalScale * 0.7 * fine;
  }`;
function finer(material) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', `mapN.xy *= normalScale;${DETAIL_NORMAL}`),
    );
  };
  material.customProgramCacheKey = () => 'gate-ring-detail';
}

// (the detail level, where there is a device to ask: a test in Node has none)
const safeLevel = () => {
  try {
    return detailLevel();
  } catch {
    return 'high';
  }
};
const RED = new THREE.Color(2.6, 0.16, 0.1);
const WHITE = new THREE.Color(2.3, 2.3, 2.4);
const DIM = 0.12; // (a running light between its blinks: there, but dark)

export function buildRing({ small = false, node = [1.6, 2.1, 2.8], glow = [0.05, 0.12, 0.3], tile = TILE, level = null, load = loadTexture } = {}) {
  const n = sectionsOf(small);
  const group = new THREE.Group();
  group.name = 'gate-ring';
  const made = [];
  const own = (x) => (made.push(x), x);
  // the hull: Imperial grey, as the Star Destroyers beside it, lit by the place's own lights and, where it sees
  // the mouth, by the field (the light map: a ramp from dark to the field's hue, read at uv1's baked light)
  const top = Math.max(...glow, 1e-6);
  const ramp = own(new THREE.DataTexture(new Uint8Array([0, 0, 0, 255, ...glow.map((v) => Math.round((v / top) * 255)), 255]), 2, 1, THREE.RGBAFormat));
  ramp.magFilter = ramp.minFilter = THREE.LinearFilter;
  ramp.channel = 1;
  ramp.needsUpdate = true;
  const fieldGain = top * GLOW_GAIN;
  const hull = own(new THREE.MeshStandardMaterial({ color: '#a9abae', vertexColors: true, metalness: 0.3, roughness: 0.55, lightMap: ramp, lightMapIntensity: fieldGain }));
  finer(hull);
  // its plating, at the level's size: laid on as it comes in (the ring is far off when a visit first sees it)
  let gone = false;
  const size = level ?? (small ? 'mid' : safeLevel());
  const ready = Promise.all(['color', 'normal', 'arm'].map((role) => load(hullMapUrl('plating', role, size), { color: role === 'color', wrap: true })))
    .then(([map, normalMap, arm]) => {
      if (gone) return false;
      Object.assign(hull, { map, normalMap, aoMap: arm, roughnessMap: arm, metalnessMap: arm, roughness: 1, metalness: 0.5 });
      hull.needsUpdate = true;
      return true;
    })
    .catch(() => false); // (no maps: the plain grey, shaded in its vertices)
  const placed = (geo, angles, name) => {
    const mesh = new THREE.InstancedMesh(own(geo), hull, angles.length);
    mesh.name = name;
    const m = new THREE.Matrix4();
    angles.forEach((a, i) => mesh.setMatrixAt(i, m.makeRotationZ(a)));
    mesh.computeBoundingSphere();
    group.add(mesh);
    return mesh;
  };
  placed(dressed(sectionGeometry(n, small), tile, true), Array.from({ length: n }, (_, k) => (k * Math.PI * 2) / n), 'gate-sections');
  placed(dressed(pylonGeometry(small), tile), PYLON.angles, 'gate-pylons');

  // every light the one sphere, instanced: the nodes, the emitters at the pylons' heads and the running lights
  const all = lightsOf(n);
  const lit = new THREE.InstancedMesh(own(new THREE.SphereGeometry(1, 16, 12)), own(new THREE.MeshBasicMaterial({ toneMapped: false })), all.length);
  lit.name = 'gate-lights';
  const m = new THREE.Matrix4();
  all.forEach(({ at, size }, i) => lit.setMatrixAt(i, m.makeScale(size, size, size).setPosition(...at)));
  lit.computeBoundingSphere();
  group.add(lit);
  const nodeHue = new THREE.Color(...node);
  const c = new THREE.Color();
  const light = (t = 0, pulse = 0.5, surge = 0) => {
    const charge = chargeOf(pulse, surge);
    all.forEach(({ kind, seq }, i) => {
      if (kind === 'node') c.copy(nodeHue).multiplyScalar(charge);
      else if (kind === 'tip') c.copy(nodeHue).multiplyScalar(charge * (1.2 + surge * 0.8));
      else c.copy(kind === 'red' ? RED : WHITE).multiplyScalar(DIM + (1 - DIM) * blinkAt(seq, t));
      lit.setColorAt(i, c);
    });
    lit.instanceColor.needsUpdate = true;
    // (the hull lit a little more by the field as it surges)
    hull.lightMapIntensity = fieldGain * (1 + 1.2 * surge + 0.2 * Math.max(0, pulse - 1));
  };
  light();
  return {
    group,
    light,
    ready,
    dispose() {
      gone = true;
      group.traverse((o) => o.isInstancedMesh && o.dispose());
      for (const x of made) x.dispose();
    },
  };
}
