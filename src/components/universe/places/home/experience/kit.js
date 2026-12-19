// The docent’s drawing kit (./docent.js): a model stood at a size, lifted a
// little in its own colours, and the two shapes its eye and beam are made
// of. The rest of the hall is the owner’s, on the built kit
// (home/station/experience/). three.js; nothing here knows a role.
//
//   WARM: the hall’s lamp colour (his)
//   ball(r, seg), cone(r0, r1, h, seg): a sphere, an open cone standing on its foot
//   stood(gltf, { h, w }) → { group, inner, parts, size } | null: a model’s meshes under one group, its foot’s
//     middle at the origin, scaled so its height is h (or its width w)
//   lifted(material, k) → it, glowing a little in its own colours

import * as THREE from 'three';
import { partsOf } from '../../insideDress';

export const WARM = '#ffd9a0';

export const ball = (r, seg = 20) => new THREE.SphereGeometry(r, seg, Math.max(12, Math.round(seg * 0.7)));
export const cone = (r0, r1, h, seg = 28) => new THREE.CylinderGeometry(r0, r1, h, seg, 1, true).translate(0, h / 2, 0);

export function stood(gltf, { h = null, w = null } = {}) {
  const got = gltf && partsOf(gltf.scene);
  if (!got) return null;
  const k = h ? h / got.size[1] : w ? w / Math.max(got.size[0], got.size[2]) : 1;
  const inner = new THREE.Group();
  for (const p of got.parts) {
    p.geometry.scale(k, k, k);
    inner.add(new THREE.Mesh(p.geometry, p.material));
  }
  const group = new THREE.Group();
  group.add(inner);
  return { group, inner, parts: got.parts, size: got.size.map((v) => v * k) };
}

export function lifted(material, k = 0.5) {
  if (!material.emissive) return material;
  if (material.map) {
    material.emissiveMap = material.map;
    material.emissive.set(WARM);
  } else material.emissive.copy(material.color);
  material.emissiveIntensity = k;
  material.needsUpdate = true;
  return material;
}
