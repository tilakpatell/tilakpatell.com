// The Shipyard's floor (./showroom.js): the disc the ship turns on, a worn
// deck of metal plates. It wears the house's photo-scanned plate
// (public/cc0/galaxy/metal, Poly Haven's metal_plate_02, CC0, 2 m panels, as
// lib/three/core loads it once for the page; the finer tread of `deck`, half
// a metre, read as a weave from a ship's distance) through its own UVs: the colour, the relief,
// and the ARM map's occlusion, roughness and metalness, read as three reads
// them (red, green, blue), so the plates' edges and scuffs catch the key and
// the sky's reflection as painted plate does. The scan is drawn at its real size
// against the ship's: a ship of LENGTH is a fighter some METRES long.
//
//   FLOOR: { role, tint, metal, metres }: the scan, the paint's colour, the paint's metalness (it scales
//     the ARM's) and the ship's length in metres
//   dressFloor(material, { radius, small, load }) → Promise<boolean>: the scan on `material`
//     (`radius` the disc's, `small` the lowest tier's -sm set), false if it couldn't be had
//   floorRepeat(radius, metresPerRepeat) → how many repeats across the disc

import * as THREE from 'three';
import { coreOf, loadCore } from '../../../lib/three/core';
import { LENGTH } from '../shipModels';

export const FLOOR = Object.freeze({ role: 'metal', tint: 0x40474f, metal: 0.15, metres: 13 });

// the scan's own repeat (metres), in the ship's units, across the disc's diameter
export const floorRepeat = (radius, metresPerRepeat) => (2 * radius) / ((metresPerRepeat * LENGTH) / FLOOR.metres);

export async function dressFloor(material, { radius, small = false, load = loadCore } = {}) {
  const scan = await load(FLOOR.role, { small });
  if (!scan?.map || !material || material.userData.floor) return false;
  const n = floorRepeat(radius, coreOf(FLOOR.role)?.metres ?? 2);
  // (copies of the page's shared textures, so this disc's repeat is its own)
  const own = (t) => {
    if (!t) return null;
    const c = t.clone();
    c.wrapS = c.wrapT = THREE.RepeatWrapping;
    c.repeat.set(n, n);
    c.needsUpdate = true;
    return c;
  };
  const arm = own(scan.arm);
  Object.assign(material, {
    color: new THREE.Color(FLOOR.tint),
    map: own(scan.map),
    normalMap: own(scan.normalMap),
    aoMap: arm,
    roughnessMap: arm,
    metalnessMap: arm,
    // Painted plate: the scan is bare steel (metal over all but a few of its texels), and at full
    // metalness the tint would be the metal's own reflectance, a steel reflecting no more than
    // plastic. So the ARM's metalness is scaled to paint's (`FLOOR.metal`), the tint the paint's
    // colour; its relief, occlusion and roughness are the scan's.
    roughness: 1,
    metalness: FLOOR.metal,
  });
  Object.defineProperty(material.userData, 'floor', { value: true, enumerable: false, configurable: true });
  material.needsUpdate = true;
  return true;
}

// the disc's own copies, given back with it
export function disposeFloor(material) {
  if (!material?.userData.floor) return;
  for (const t of new Set([material.map, material.normalMap, material.aoMap])) t?.dispose();
}
