// The debris's rock, readied for the incursion's scene (./scene.js).
//
//   pullInSpikes(geometry, keep?, room?) → how many vertices it drew back

import * as THREE from 'three';

// The full asteroid carries a few vertices far out from its body, a thin spike
// left by its generation: seen small it reads as a stem under every rock. Each
// vertex further from the centre than the body's own outer surface (the 95th
// percentile of the distances) is drawn back onto it.
export function pullInSpikes(geometry, keep = 0.95, room = 1.04) {
  const pos = geometry.attributes.position;
  const c = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 1) c.add(v.fromBufferAttribute(pos, i));
  c.divideScalar(Math.max(1, pos.count));
  const d = Array.from({ length: pos.count }, (_, i) => v.fromBufferAttribute(pos, i).distanceTo(c)).sort((a, b) => a - b);
  const most = d[Math.min(d.length - 1, Math.floor(d.length * keep))] * room;
  let pulled = 0;
  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i).sub(c);
    const r = v.length();
    if (r <= most) continue;
    v.multiplyScalar(most / r).add(c);
    pos.setXYZ(i, v.x, v.y, v.z);
    pulled += 1;
  }
  if (pulled) {
    pos.needsUpdate = true;
    geometry.computeVertexNormals();
  }
  return pulled;
}
