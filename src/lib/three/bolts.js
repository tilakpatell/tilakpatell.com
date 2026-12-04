// A blaster bolt: a white-hot core, long and thin and pointed at both ends,
// inside shells of its own colour, each wider and fainter than the last, so
// its glow falls away from the core and has no edge. One geometry in two
// groups, worn by a pair of plain additive materials (no shader of its own,
// so it draws the same on every renderer): the shells in the bolt's colour,
// their light in the vertex colours, and the core nearly white and well past
// the bloom's threshold, which is what makes a bolt look lit and not painted.
// (A bare cylinder a pixel or two wide, in one flat colour, was a thin red
// line; one wide shell round a core was a flat pink lozenge.)
//
// boltGeometry(radius, length) → BufferGeometry along z, `radius` its body's
//   (its glow goes out to 2.6 of that); group 0 the shells, group 1 the core
// boltMaterials(colour, Material) → [glow, core] for a mesh of it; `colour` a
//   THREE.Color, as hot as the bolt's glow is to be (HDR). `Material`: the
//   basic material of the renderer (MeshBasicMaterial, or the nodes' twin)
// tintBolt(materials, colour): the same pair, recoloured
// coreColour(colour, into) → the core's: nearly white, CORE bright
// boltShells(radius, length) → [{ radius, length, light, core }], pure
// BOLT_OPTS: what a bolt's material needs besides a colour

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// each shell: how wide (of the body), how long (of the bolt), how bright (of
// the colour), and whether it's the core. A bolt's colour is several times
// white (6.5 at its brightest, the fleets'), so the shells are faint each:
// together, through the middle, under a third of it, which keeps the body
// its colour (all of it would burn out to white) and leaves white to the core
const SHELLS = [
  [0.3, 1, 1, true],
  [0.6, 1.02, 0.12, false],
  [1, 1.04, 0.08, false],
  [1.5, 1.08, 0.05, false],
  [2, 1.12, 0.03, false],
  [2.6, 1.16, 0.015, false],
];
// the core: how bright its brightest channel is, and how far to white it goes
const CORE = 3.4;
const WHITE = 0.7;

export const boltShells = (radius, length) => SHELLS.map(([w, l, light, core]) => ({ radius: radius * w, length: length * l, light, core }));

export const BOLT_OPTS = Object.freeze({ vertexColors: true, toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });

export function boltGeometry(radius, length) {
  const parts = boltShells(radius, length).map((s) => {
    // (round across and drawn to a point along: a ball pulled out)
    const g = new THREE.SphereGeometry(1, 12, 8).rotateX(Math.PI / 2).scale(s.radius, s.radius, s.length / 2);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(s.light), 3));
    g.deleteAttribute('uv');
    return g;
  });
  const merged = mergeGeometries(parts);
  // (the core first in the buffer: SHELLS' order)
  const core = parts[0].index.count;
  merged.clearGroups();
  merged.addGroup(0, core, 1);
  merged.addGroup(core, merged.index.count - core, 0);
  for (const g of parts) g.dispose();
  return merged;
}

export function coreColour(colour, into = new THREE.Color()) {
  const most = Math.max(colour.r, colour.g, colour.b, 1e-6);
  return into.setRGB(colour.r / most, colour.g / most, colour.b / most).lerp(ONE, WHITE).multiplyScalar(CORE);
}
const ONE = new THREE.Color(1, 1, 1);

export function boltMaterials(colour, Material = THREE.MeshBasicMaterial) {
  return [new Material({ color: colour.clone(), ...BOLT_OPTS }), new Material({ color: coreColour(colour), ...BOLT_OPTS })];
}

export function tintBolt([glow, core], colour) {
  glow.color.copy(colour);
  coreColour(colour, core.color);
}
