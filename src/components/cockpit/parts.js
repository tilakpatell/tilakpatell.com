// The real-world parts a cockpit is fitted with in place of hand-built ones (scripts/cockpit-parts.mjs fetched them:
// public/models/cockpit/parts/, credited as cockpit/<name>): a real aircraft's or spacecraft's, never any film's, so
// the cockpits stay the site's own design.
//
//   partUrl(name, level) → the cut for a quality level: `hq` at high and ultra, the full file at mid, `lo` at low
//   loadPart(name, level) → Promise<Object3D>: a copy of the part, its meshes casting and taking shadows
//   lipOf(positions) → [y, z]: where a seat's pan meets its front edge, from its points (x, y, z, … in its own frame,
//     facing −z): the most forward point is the pan's lip on any seat seen from the side   (pure)
//   seatFit({ lip, width }, { at, wide }) → { scale, position: [x, y, z] }: the seat at its true size, narrowed only
//     if it is wider than `wide`, moved so its lip lies at `at` ([y, z] in the cockpit, the hand-built seat's)   (pure)
import * as THREE from 'three';
import { cloneScene, loadGLTF } from '../../lib/three/gltfCache';

const CUT = { ultra: 'hq', high: 'hq', mid: '', low: 'lo' };
export const partUrl = (name, level = 'high') => `${import.meta.env?.BASE_URL ?? '/'}models/cockpit/parts/${name}${CUT[level] ?? ''}.glb`.replace(/\/\/+/g, '/');

export function lipOf(positions) {
  let best = Infinity;
  let y = 0;
  for (let i = 0; i < positions.length; i += 3)
    if (positions[i + 2] < best) {
      best = positions[i + 2];
      y = positions[i + 1];
    }
  return [y, best];
}

export function seatFit({ lip, width }, { at, wide = Infinity }) {
  const scale = width > wide ? wide / width : 1;
  return { scale, position: [0, at[0] - lip[0] * scale, at[1] - lip[1] * scale] };
}

export async function loadPart(name, level) {
  const gltf = await loadGLTF(partUrl(name, level));
  const root = cloneScene(gltf);
  root.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  return root;
}

// every point of a part in its own frame, flattened (for lipOf)
export function pointsOf(root) {
  const out = [];
  const v = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const p = o.isMesh && o.geometry.getAttribute('position');
    if (!p) return;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      out.push(v.x, v.y, v.z);
    }
  });
  return out;
}
