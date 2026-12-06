// The island's stone hangs below its gilded rim. The rings share their first
// and last vertex and end at one tip, so the light crosses the whole face
// without a seam. Strata and mineral stains are painted in the vertices.
import * as THREE from 'three';

const TURN = Math.PI * 2;
const DEPTH = 34;

export function islandRockGeometry(radius, { low = false } = {}) {
  const around = low ? 72 : 96;
  const down = low ? 18 : 30;
  const positions = [];
  const colours = [];
  const indices = [];
  const shale = new THREE.Color(0x36201e);
  const iron = new THREE.Color(0x80453a);
  const colour = new THREE.Color();

  for (let i = 0; i < down; i++) {
    const t = i / down;
    const taper = radius * (1 - t) ** 0.89;
    const ledge = Math.min(1, t * 8);
    for (let j = 0; j < around; j++) {
      const angle = (j / around) * TURN;
      const ridge = Math.sin(5 * angle + t * 6) * 0.06 + Math.cos(9 * angle - t * 11) * 0.035;
      const strata = Math.sin(t * 34 + Math.cos(3 * angle) * 1.5);
      const r = taper * (1 + ledge * (ridge + 0.026 * strata));
      positions.push(r * Math.cos(angle), -DEPTH * t, r * Math.sin(angle));

      const vein = Math.sin(13 * angle + t * 16) * Math.cos(7 * angle - t * 21);
      const tint = 0.32 + 0.19 * strata + 0.13 * vein + 0.1 * (1 - t);
      colour.copy(shale).lerp(iron, tint).multiplyScalar(1 - 0.28 * t).toArray(colours, colours.length);

      const a = i * around + j;
      const b = i * around + ((j + 1) % around);
      if (i + 1 < down) indices.push(a, b, a + around, b, b + around, a + around);
      else indices.push(a, b, around * down);
    }
  }
  positions.push(0, -DEPTH, 0);
  shale.clone().multiplyScalar(0.72).toArray(colours, colours.length);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
