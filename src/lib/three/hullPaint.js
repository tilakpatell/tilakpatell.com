// The Star Destroyer's paint layer, what both renderers share: its numbers,
// its switch, a hull's light and its marks. Pure: no GLSL, no TSL. The layer
// itself is drawn by ./hullSurface.js on the classic renderer and by
// ./hullSurfaceNodes.js on the node renderer, each importing this file so the
// two draw the same numbers from the same uniforms.
//
//   SCARS, SURFACE, fieldTone(h)   the fields' sizes and depths; a field's tone from its hash, 0 … 1 → round 1
//   blockTone(h)                   a panel block's, the same at the blocks' depth
//   SURFACE_ON                     1 on, 0 the paint as the file has it (a check's switch, every hull's, both renderers')
//   hullState(root)                the hull's live numbers ({ uHsGain, uHsScars, uHsScarCount, next }), made once
//   setHullLight(root, white)      the gain for a scene where a white face square to its key reads `white`
//   scar(root, { kind, at, size }) a mark on the paint, in the hull's metres; the newest SCARS are kept
import * as THREE from 'three';
import { paintGain } from './hullLevel';

export const SCARS = 16;
export const SURFACE = Object.freeze({
  field: [96, 64], // a field of plates, metres along the hull and across it
  plate: [24, 16], // a plate in it
  // panel blocks, the breakup that reads from 2 to 20 km, where the fields and plates are under a pixel and the
  // hull would be one grey: a quarter of the hull long at most, a sixth lighter or darker (the research's ±15 to
  // 30 %, docs/superpowers/left/universe/the-destroyers-hull-outside-hand-over.md's step 2), the level alone
  block: [384, 256],
  slab: [192, 96], // asymmetrical longitudinal Devastator armor slabs
  blockDepth: 0.36, // ±18 % block to block
  slabDepth: 0.14, // ±7 % slab to slab
  fieldDepth: 0.2, // ±10 % field to field
  plateDepth: 0.1, // ±5 % plate to plate
  seamAO: 0.042, // delicate hairline panel-seam cavity AO, faded with fwidth so zero shimmer
  grime: 0.022, // gentle cool weathering (<= 0.025), zero dark soot blotches or brown mud
  rough: [0.08, 0.035], // a field's and a plate's own roughness, about the map's
  specAA: 0.45, // derivative normal variance roughness widening (Toksvig specular AA)
  names: /^(Painted alloy|Drive casings)$/, // the whole layer: level, fields, plates, grime, marks
  // the level alone: the galleries' boxes are instanced, so the fields (laid out in the hull's metres) are not drawn
  // on them, but they keep his paint's level beside the plating, as in his viewer, not two stops under it
  level: /^(Painted alloy|Drive casings|Service galleries)$/,
  // Targeted dark-spot softening (#3475; owner 18 Dec: keep 47b filmic neutral-cool grey hull, soften only dark-gray
  // outlier spots that popped out). For `Painted alloy`, every plate at or above ref (0.26 linear) is untouched
  // (high: 1), preserving 47b's exact hull tone and trench contrast; only dark COLOR_0 outliers below 0.26 are gently
  // lifted into [0.218..0.26]. For `Service galleries`, dark instanceColor outlier boxes are smoothly held in
  // [0.246..0.313] (~82-87% of Painted alloy) so deck, bridge-neck, belly and stern greebles blend cleanly.
  soften: {
    'Painted alloy': { gain: 1, ref: 0.26, low: 0.38, floor: 0.84, high: 1, ceil: 8 },
    'Service galleries': { gain: 1, ref: 0.29, low: 0.35, floor: 0.85, high: 0.45, ceil: 1.08 },
  },
});

// A luminance through a material's softening (SURFACE.soften[name]; none: as it is). The shaders' hsSoft, in JS.
export function softLum(l, s) {
  if (!s || !(s.ref > 0)) return l;
  const r = (l * s.gain) / s.ref;
  return s.ref * (r < 1 ? Math.max(1 - (1 - r) * s.low, s.floor) : Math.min(1 + (r - 1) * s.high, s.ceil));
}
// (the two uniforms' values for a material: [gain, ref, low, floor] and [high, ceil]; ref 0 turns it off)
export function softOf(name) {
  const s = SURFACE.soften[name];
  return s ? [new THREE.Vector4(s.gain, s.ref, s.low, s.floor), new THREE.Vector2(s.high, s.ceil)] : [new THREE.Vector4(1, 0, 1, 0), new THREE.Vector2(1, 1)];
}

export const fieldTone = (h, depth = SURFACE.fieldDepth) => 1 + depth * (h - 0.5);
export const blockTone = (h) => fieldTone(h, SURFACE.blockDepth);

export const SURFACE_ON = { value: 1 };

const scarsOf = (root) => root?.userData?.hullScars ?? null;

export function hullState(root, { white = null } = {}) {
  if (!root.userData.hullScars) {
    Object.defineProperty(root.userData, 'hullScars', { enumerable: false, configurable: true, value: { uHsGain: { value: 1 }, uHsScars: { value: Array.from({ length: SCARS }, () => new THREE.Vector4()) }, uHsScarCount: { value: 0 }, next: 0 } });
  }
  const scars = root.userData.hullScars;
  if (white != null) scars.uHsGain.value = paintGain(white);
  return scars;
}

// The hull's level for the light it is drawn in: `white`, what a white face square to the scene's key reads
// there (0.84 on the map). A live number: a scene whose exposure moves hands in the new one. Returns the gain.
export function setHullLight(root, white) {
  const scars = scarsOf(root);
  if (!scars) return 1;
  scars.uHsGain.value = paintGain(white);
  return scars.uHsGain.value;
}

const KINDS = { scorch: 1, hole: 1, fire: 1 };
export function scar(root, { kind = 'scorch', at, size } = {}) {
  const scars = scarsOf(root);
  if (!scars || !KINDS[kind] || !Array.isArray(at) || at.length < 3 || !at.every(Number.isFinite) || !(size > 0)) return false;
  // (a hole is burnt deeper than its rim: a scorch half again as wide round it reads as the rim)
  scars.uHsScars.value[scars.next % SCARS].set(at[0], at[1], at[2], kind === 'hole' ? size * 1.5 : size);
  scars.next++;
  scars.uHsScarCount.value = Math.min(SCARS, scars.next);
  return true;
}
