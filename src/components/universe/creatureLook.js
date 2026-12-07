// The look of a creature Meshy made as a mesh alone (scripts/meshy-creatures.mjs:
// the purrgil, the rime ray, the ember skitter and the lantern jelly), painted
// here in its species' colours (events/species.js): each vertex dark above and
// pale below by which way it faces (shade), with a lighter line along the
// flank, as a sea animal is, and a faint glow of its own colour. A painted
// creature costs no texture bytes, and the same mesh can be any of a kind's
// colours.
//
// paint(geometry, species) → geometry: its `color` attribute set from its normals (made first
//   where it has none), in the frame it's drawn in, so after it's turned and fitted
// creatureMaterial(species) → a lit material that shows those colours and glows its own a little
// GLOW: how strongly each glows its own colour (the skitters' embers most)

import * as THREE from 'three';
import { SPECIES, shade } from './events/species';

export const GLOW = Object.freeze({ purrgil: 0.08, ray: 0.12, skitter: 0.7, jelly: 0.5, whale: 0.08, grazer: 0.05 });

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

export function creatureMaterial(species) {
  const s = SPECIES[species] ?? SPECIES.whale;
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    metalness: 0.05,
    emissive: new THREE.Color(s.colours.glow),
    emissiveIntensity: GLOW[species] ?? 0.08,
  });
}
