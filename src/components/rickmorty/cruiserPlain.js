// The cruiser and its cast in a plain lit paint: the same models, the same
// skeletons and clips, the same glass dome and crew in their seats, with a
// material that takes a world's own light where the page's (./cruiser3d.js,
// portal/meshyCast.js) step it down a toon ramp and ink a line round it. A
// world of another art (docs/health/RULES.md: one art a world) draws Rick's
// ship and Rick himself from here, so it stays one picture.
//
// What the paint leaves off is the paint's: no ink line, no rim of light,
// and nothing of the wardrobe put on (its gear is painted in the ramp); a
// look's body is still the body shown (wardrobe/wearBodies.js).
//
// createPlainCast(opts) → a cast (portal/meshyCastCore.js's), plainly lit
// buildPlainCruiser(opts) → the cruiser (./cruiser3dCore.js's), plainly lit
// PLAIN: the material's numbers
// plainPaint(map) → the material a model's mesh gets

import * as THREE from 'three';
import { sharpenMaterial } from '../../lib/three/textures';
import { buildCruiserWith } from './cruiser3dCore';
import { glassDome } from './cruiserGlass';
import { meshyCastWith } from './portal/meshyCastCore';

// (a painted model's colours are its whole picture: matt, so a sky's light
// reads on it without a shine the paint never had)
export const PLAIN = Object.freeze({ roughness: 0.82, metalness: 0 });

export function plainPaint(map, extra = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, map, ...PLAIN, ...extra });
  sharpenMaterial(m);
  return m;
}

// (what the cruiser's builder is handed for a line: nothing drawn, nothing to free)
const noLine = () => ({ dispose() {} });
const unworn = () => () => {};

// (a Morty clone's shirt is the ramp's own shader: plainly lit, he keeps Morty's)
export const createPlainCast = meshyCastWith({ paint: plainPaint, shirted: (map) => plainPaint(map), inkHull: null });
export const buildPlainCruiser = buildCruiserWith({ createMeshyCast: createPlainCast, inkHull: noLine, glassDome, dress: unworn });
