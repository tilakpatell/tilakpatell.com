// The shapes and materials of lane 4a's things in space, near: each kind a
// list of parts, every part one geometry and one stock material (no shader of
// its own: the site's GLSL is at its budget), unit-sized and scaled by the
// thing's size when it's drawn. Additive parts (a comet's coma and tail, a
// storm's puffs, a beacon's lamp, a pulsar's beams, a wormhole's swirl) glow
// over 1 so the bloom takes them; the rest are lit by the scene's suns.
//
// partsOf(kind, tier) → [{ name, of, geometry, material, additive, billboard, many, tint, prop, lazy }]: made
//   once a kind. prop: the model Meshy made in the built part's place (../meshyProps.js), which the
//   drawer puts in from mid up when it comes (`lazy`: asked for only once the part is first drawn: a
//   herd's three kinds, of which one is near); the shapes here are what's drawn till then, and on low.
//   of: the part a kit-built part stands for (built.js: an outpost's hub is a part a material, each put where the hub is);
//   billboard: a soft glow on a quad the drawer turns to the camera; many: drawn many an entry (a field's rocks); tint: the instances' colour (a rock material reads it)
// softDot() → the round glow's texture; emberBands() → a brown dwarf's bands (each made once, in code)
// PALETTE colours are the catalogue's (KINDS[kind].color), the four lattice kinds lane 2's own.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hot } from '../../../lib/three/canvasTexture';
import { grained, rockMaterial, stone } from '../../../lib/three/rock';
import { KINDS } from '../../expanse/shared/gen';
import { creatureMaterial, paint } from '../creatureLook';
import { detailLevel } from '../../../lib/detail';
import { BUILT, builtParts } from './built';

// (each part keeps its own normals: a box's faces flat, a mast or a dish round. Worked out again
// over the merge, every face was lit flat and a mast read as a hexagon)
const merged = (list) => {
  const g = mergeGeometries(list.map((x) => (x.index ? x.toNonIndexed() : x)));
  for (const x of list) x.dispose();
  return g;
};
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const lit = (kind, o = {}) => new THREE.MeshStandardMaterial({ color: KINDS[kind].color, roughness: 0.55, metalness: 0.4, ...o });
const glow = (hex, k = 2.4, opacity = 1) => new THREE.MeshBasicMaterial({ color: hot(hex, k), toneMapped: false, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });

// a hull, its nose along +z, a unit long: a box with a tapered nose and a bridge
const hullGeometry = () => merged([box(0.22, 0.12, 0.7, 0, 0, -0.1), new THREE.ConeGeometry(0.11, 0.3, 4).rotateX(Math.PI / 2).rotateZ(Math.PI / 4).translate(0, 0, 0.4), box(0.08, 0.1, 0.14, 0, 0.1, -0.2)]);

// a soft round glow, made in code (no canvas, so it's the same in Node): a puff, a coma, a lamp
let dot = null;
export const softDot = () => {
  if (dot) return dot;
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const r = Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2);
      const a = Math.max(0, 1 - r) ** 2.2;
      data.set([255, 255, 255, Math.round(a * 255)], (y * n + x) * 4);
    }
  dot = new THREE.DataTexture(data, n, n);
  dot.magFilter = THREE.LinearFilter; // (a glow drawn far wider than its 64 texels, a quasar's glare or a swarm's halo up close, is smooth, not squares)
  dot.needsUpdate = true;
  return dot;
};
// a brown dwarf's cloud bands, made in code: belts and zones round it, their edges wavering, a
// streak or two along them, darker belts a little redder. It tints the stock material (no
// shader of its own), whole turns of sine along u so it meets itself at the seam
let bands = null;
export const emberBands = () => {
  if (bands) return bands;
  const w = 256;
  const h = 128;
  const data = new Uint8Array(w * h * 4);
  const TAU = 2 * Math.PI;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w;
      const v = (y + 0.5) / h;
      const lat = v + 0.012 * Math.sin(TAU * 3 * u + 1.7) + 0.007 * Math.sin(TAU * 7 * u + 0.4);
      const streak = 0.07 * Math.sin(TAU * 11 * u + lat * 40) * Math.sin(lat * Math.PI * 5);
      // (fainter toward the poles, where the belts close up)
      const k = Math.min(1, Math.max(0.12, 0.56 + (0.24 * Math.sin(lat * Math.PI * 9) + 0.11 * Math.sin(lat * Math.PI * 23 + 2) + streak) * Math.sin(v * Math.PI) ** 0.5));
      data.set([Math.round(255 * k), Math.round(255 * k * (0.72 + 0.28 * k)), Math.round(255 * k * (0.6 + 0.4 * k)), 255], (y * w + x) * 4);
    }
  bands = new THREE.DataTexture(data, w, h);
  bands.wrapS = THREE.RepeatWrapping;
  bands.magFilter = THREE.LinearFilter;
  bands.minFilter = THREE.LinearMipmapLinearFilter;
  bands.generateMipmaps = true;
  bands.needsUpdate = true;
  return bands;
};
// a camera-facing glow (the drawer turns each instance to face the camera)
const puff = (hex, k, opacity) => new THREE.MeshBasicMaterial({ map: softDot(), color: hot(hex, k), toneMapped: false, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
const PLANE = () => new THREE.PlaneGeometry(2, 2);
// a ring whose light falls off from its inner edge to nothing at its outer (additive: black is clear)
const fading = (inner, outer) => {
  const g = new THREE.RingGeometry(inner, outer, 128, 8);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const k = Math.pow(1 - (Math.hypot(pos.getX(i), pos.getY(i)) - inner) / (outer - inner), 3);
    col.set([k, k, k], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
};

const SHAPES = {
  outpost: (tier) => [
    {
      name: 'hub',
      prop: 'outpost',
      geometry: merged([box(0.6, 0.35, 0.6), box(1.4, 0.08, 0.12), box(0.12, 0.08, 1.4), new THREE.CylinderGeometry(0.06, 0.06, 0.9, 16).translate(0.3, 0.5, 0.3)]),
      material: lit('outpost', { metalness: 0.5 }),
      tier,
    },
  ],
  relay: () => [
    {
      name: 'mast',
      prop: 'relay',
      geometry: merged([new THREE.CylinderGeometry(0.05, 0.08, 1.2, 16), new THREE.SphereGeometry(0.5, 32, 12, 0, Math.PI * 2, 0, 0.9).rotateX(-0.5).translate(0, 0.7, 0)]),
      material: lit('relay', { side: THREE.DoubleSide, metalness: 0.6 }),
    },
    { name: 'lamp', geometry: new THREE.SphereGeometry(0.06, 8, 6).translate(0, 1.2, 0), material: glow(KINDS.relay.color, 3), additive: true },
  ],
  monolith: () => [{ name: 'slab', geometry: box(0.28, 1.2, 0.7), material: new THREE.MeshStandardMaterial({ color: '#0c0d10', roughness: 0.15, metalness: 0.8 }) }],
  beacon: () => [
    { name: 'body', prop: 'beacon', geometry: merged([new THREE.SphereGeometry(0.3, 28, 18).scale(1, 1.35, 1), new THREE.CylinderGeometry(0.03, 0.03, 1.6, 12)]), material: lit('beacon', { color: '#8a8f99' }) },
    { name: 'lamp', geometry: PLANE(), material: puff(KINDS.beacon.color, 3, 0.9), additive: true, billboard: true },
  ],
  comet: () => [
    { name: 'nucleus', prop: 'comet', geometry: stone(31, { smooth: true }), material: grained(lit('comet', { color: '#5a5650', roughness: 0.9, metalness: 0.05 })) },
    { name: 'coma', geometry: PLANE(), material: puff(KINDS.comet.color, 1.8, 0.7), additive: true, billboard: true },
    // (a cone, its base at the head and its tip a tail's length away along +y)
    { name: 'tail', geometry: new THREE.ConeGeometry(1, 1, 16, 1, true).translate(0, -0.5, 0).rotateX(Math.PI), material: glow('#9fd8ff', 1.4, 0.28), additive: true },
  ],
  // (a field's rocks and shards are flown up to and mined: stone(), its finer facets and its grain on its corners)
  field: (tier) => [{ name: 'rocks', prop: 'asteroidlo', geometry: stone(7, { smooth: tier !== 'low' }), material: grained(rockMaterial({ tier, stone: true })), many: 'rocks', tint: KINDS.rock.color }],
  icefield: (tier) => [
    {
      name: 'shards',
      prop: 'icelo',
      geometry: stone(19, { ice: true, smooth: tier !== 'low' }),
      material: grained(new THREE.MeshStandardMaterial({ color: KINDS.icefield.color, roughness: 0.2, metalness: 0.05, flatShading: tier === 'low' })),
      many: 'rocks',
    },
  ],
  rig: (tier) => [
    { name: 'rock', prop: 'asteroid', geometry: stone(11, { smooth: tier !== 'low' }), material: grained(rockMaterial({ tier })), tint: KINDS.rock.color },
    { name: 'tower', prop: 'rig', geometry: merged([new THREE.CylinderGeometry(0.06, 0.1, 1.2, 16).translate(0, 0.9, 0), box(0.9, 0.06, 0.06, 0, 1.3, 0), box(0.06, 0.06, 0.9, 0, 1.1, 0)]), material: lit('rig', { color: '#7d7466' }) },
    { name: 'lights', geometry: new THREE.SphereGeometry(0.05, 6, 4).translate(0, 1.5, 0), material: glow(KINDS.rig.color, 3), additive: true },
    { name: 'haulers', prop: 'hauler', geometry: hullGeometry(), material: lit('fleet'), many: 'haulers' },
  ],
  debris: () => [{ name: 'pieces', prop: 'plate', geometry: merged([box(1, 0.08, 0.6), box(0.1, 0.1, 1.2, 0.4, 0, 0)]), material: lit('debris', { metalness: 0.6 }), many: 'pieces' }],
  fleet: () => [{ name: 'ships', prop: 'hauler', geometry: hullGeometry(), material: lit('fleet', { metalness: 0.45 }), many: 'ships' }],
  shipyard: () => [
    { name: 'frame', geometry: merged([...[-1, 1].flatMap((x) => [-1, 1].map((y) => box(0.03, 0.03, 1.6, x * 0.35, y * 0.25, 0))), ...[-0.7, -0.2, 0.3, 0.75].map((z) => box(0.73, 0.03, 0.03, 0, 0.25, z)), ...[-0.7, -0.2, 0.3, 0.75].map((z) => box(0.73, 0.03, 0.03, 0, -0.25, z))]), material: lit('shipyard', { metalness: 0.6 }) },
    { name: 'hull', prop: 'hauler', geometry: hullGeometry().scale(2, 2, 1.8), material: lit('fleet', { color: '#6f747d' }) },
    { name: 'lights', geometry: new THREE.SphereGeometry(0.03, 6, 4).translate(0.35, 0.28, 0.75), material: glow('#ffc070', 3), additive: true },
  ],
  // (its body is lane 1's nebula volume, the storm's own cloud: here only the lightning inside it)
  storm: () => [{ name: 'sparks', geometry: PLANE(), material: puff('#e8f4ff', 3, 0.9), additive: true, many: 'sparks', billboard: true }],
  // (a lattice derelict: lane 2's broken hull, drawn here so Meshy's wreck stands in it from mid up, when one's first near)
  derelict: () => [{ name: 'hull', prop: 'derelict', lazy: true, geometry: new THREE.CylinderGeometry(0.22, 0.32, 1.6, 7, 1).rotateZ(Math.PI / 2), material: lit('derelict', { roughness: 0.55, metalness: 0.6 }) }],
  // (a herd is one of three kinds, by where it lives (creatures.js): each its own part, the one its
  // herd is drawn in; built here nose −z, back up, as their models are turned to)
  herd: () => [
    {
      name: 'whales',
      prop: 'creature',
      lazy: true,
      geometry: merged([new THREE.SphereGeometry(0.5, 14, 10).scale(0.55, 0.45, 1.6), new THREE.ConeGeometry(0.3, 0.9, 8).rotateX(-Math.PI / 2).translate(0, 0, -1.2)]).rotateY(Math.PI),
      material: lit('herd', { roughness: 0.5, metalness: 0.1, flatShading: false, emissive: KINDS.herd.color, emissiveIntensity: 0.25 }),
      many: 'bodies',
    },
    {
      name: 'rays',
      prop: 'ray',
      lazy: true,
      geometry: paint(merged([new THREE.OctahedronGeometry(0.5, 1).scale(1.5, 0.14, 0.9), new THREE.ConeGeometry(0.04, 1.1, 5).rotateX(Math.PI / 2).translate(0, 0, 0.9)]), 'ray'),
      material: creatureMaterial('ray'),
      many: 'bodies',
    },
    {
      name: 'grazers',
      prop: 'grazer',
      lazy: true,
      geometry: merged([new THREE.SphereGeometry(0.5, 12, 8).scale(0.9, 0.7, 1.3), new THREE.SphereGeometry(0.22, 8, 6).translate(0, -0.05, -0.68), ...[-1, 1].map((x) => box(0.12, 0.1, 0.9, x * 0.3, 0.32, 0.05))]),
      material: lit('herd', { color: '#7d7363', roughness: 0.85, metalness: 0.05 }),
      many: 'bodies',
    },
  ],
  swarm: () => [
    { name: 'motes', geometry: PLANE(), material: puff(KINDS.swarm.color, 3, 0.9), additive: true, many: 'motes', billboard: true },
    { name: 'skitters', prop: 'skitter', lazy: true, geometry: paint(new THREE.SphereGeometry(0.5, 10, 6).scale(0.6, 0.35, 1), 'skitter'), material: creatureMaterial('skitter'), many: 'skitters' },
  ],
  pulsar: () => [
    { name: 'star', geometry: new THREE.SphereGeometry(0.25, 16, 12), material: glow(KINDS.pulsar.color, 4) },
    { name: 'halo', geometry: PLANE(), material: puff(KINDS.pulsar.color, 2.5, 0.8), additive: true, billboard: true },
    { name: 'beams', geometry: new THREE.ConeGeometry(1, 1, 12, 1, true).translate(0, -0.5, 0).rotateX(Math.PI), material: glow(KINDS.pulsar.color, 2, 0.25), additive: true, many: 'beams' },
  ],
  magnetar: () => [
    { name: 'star', geometry: new THREE.SphereGeometry(0.25, 16, 12), material: glow(KINDS.magnetar.color, 4) },
    { name: 'halo', geometry: PLANE(), material: puff(KINDS.magnetar.color, 2.5, 0.8), additive: true, billboard: true },
    { name: 'beams', geometry: new THREE.ConeGeometry(1, 1, 12, 1, true).translate(0, -0.5, 0).rotateX(Math.PI), material: glow(KINDS.magnetar.color, 2, 0.25), additive: true, many: 'beams' },
  ],
  protostar: () => [
    { name: 'core', geometry: new THREE.SphereGeometry(0.12, 16, 12), material: glow(KINDS.protostar.color, 3.5) },
    { name: 'halo', geometry: PLANE(), material: puff(KINDS.protostar.color, 2, 0.6), additive: true, billboard: true },
    { name: 'disc', geometry: new THREE.RingGeometry(0.2, 1, 48, 2).rotateX(-Math.PI / 2), material: new THREE.MeshBasicMaterial({ color: hot(KINDS.protostar.color, 0.9), toneMapped: false, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }) },
  ],
  // (a failed star: a dull ember ball in bands, barely brighter than the dark, a faint red haze round it)
  dwarf: () => [
    // (banded as a giant is, in its ember's colour: 1.6 × the bands' mean of 0.56 is the 0.9 it was)
    { name: 'ball', geometry: new THREE.SphereGeometry(1, 32, 20), material: new THREE.MeshBasicMaterial({ map: emberBands(), color: hot(KINDS.dwarf.color, 1.6) }) },
    { name: 'halo', geometry: PLANE(), material: puff(KINDS.dwarf.color, 0.7, 0.5), additive: true, billboard: true },
  ],
  // (a dark throat ringed by the starlight it bends: a thin bright ring at the edge, a fainter
  // one further out, and arcs of smeared stars; no painted spiral)
  wormhole: () => [
    { name: 'throat', geometry: new THREE.SphereGeometry(0.42, 32, 20), material: new THREE.MeshBasicMaterial({ color: '#000000' }) },
    { name: 'ring', geometry: new THREE.RingGeometry(0.425, 0.438, 128, 1), material: new THREE.MeshBasicMaterial({ color: hot('#e6eeff', 2.4), toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), additive: true, billboard: true },
    { name: 'halo', geometry: fading(0.44, 0.75), material: new THREE.MeshBasicMaterial({ vertexColors: true, color: hot('#b9c8ff', 0.9), toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), additive: true, billboard: true },
    { name: 'arcs', geometry: new THREE.RingGeometry(0.5, 0.505, 48, 1, 0, 0.8), material: new THREE.MeshBasicMaterial({ color: hot('#ffffff', 1.2), toneMapped: false, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), additive: true, billboard: true, many: 'arcs' },
  ],
};

// (the level a built thing's maps and detail are: the tier's, and past it the device's own detail)
const levelOf = (tier) => {
  if (tier !== 'high') return tier === 'low' ? 'low' : 'mid';
  try {
    return detailLevel();
  } catch {
    return 'high';
  }
};

export const DRAWN = Object.keys(SHAPES);
// A kind built from the hull's kit (built.js) has that in its part's place, a part a material, each `of` the
// part it stands for, and no model to wait for: the same structure on every level.
export function partsOf(kind, tier = 'mid') {
  const parts = SHAPES[kind]?.(tier) ?? [];
  const kit = BUILT[kind];
  if (!kit) return parts;
  const made = builtParts(kind, { level: levelOf(tier) });
  return parts.flatMap((p) => {
    if (p.name !== kit.part) return [p];
    p.geometry.dispose();
    p.material.dispose();
    return made;
  });
}
