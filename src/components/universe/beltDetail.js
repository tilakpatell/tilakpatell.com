// Only the rocks large enough to show an angular silhouette use the fine mesh.
// The camera's view-projection matrix already includes the belt's current turn.
import * as THREE from 'three';

const ENTER = 18; // projected radius in drawing-buffer pixels
const LEAVE = 14;

export function beltSurfaces(rock, seed) {
  const make = (fine) => [11, 23, 37, 53].map((base, i) => {
    const geometry = rock(base + seed - 1977, { craters: i === 3, detail: fine ? 5 : undefined });
    const pos = geometry.attributes.position;
    const colors = new Float32Array(pos.count * 3).fill(1);
    // Mineral bands and grains are attached to the surface. Even the low-tier
    // material can show these in a close pass without another texture or shader.
    if (fine) {
      for (let j = 0; j < pos.count; j++) {
        const x = pos.getX(j), y = pos.getY(j), z = pos.getZ(j);
        const band = Math.sin(9 * y + 2 * x + 3 * z + 1.5 * Math.sin(4 * x - z) + base);
        const grain = Math.sin(13 * x + 6 * y) * Math.sin(11 * z - 3 * x + base);
        const shade = 0.99 + 0.12 * band + 0.13 * grain;
        colors[j * 3] = shade;
        colors[j * 3 + 1] = shade * (1 - 0.025 * band);
        colors[j * 3 + 2] = shade * (1 - 0.045 * band);
      }
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geometry;
  });
  return { coarse: make(false), fine: make(true) };
}

// Split the stationary centres once. Bounds include every rock's full reach;
// the maximum radius allows whole branches to keep their original geometry.
function branch(rocks, radii, ids) {
  const box = new THREE.Box3();
  let largest = 0;
  for (const i of ids) {
    const r = rocks[i];
    const radius = radii[i];
    box.min.x = Math.min(box.min.x, r.x - radius);
    box.min.y = Math.min(box.min.y, r.y - radius);
    box.min.z = Math.min(box.min.z, r.z - radius);
    box.max.x = Math.max(box.max.x, r.x + radius);
    box.max.y = Math.max(box.max.y, r.y + radius);
    box.max.z = Math.max(box.max.z, r.z + radius);
    largest = Math.max(largest, radius);
  }
  if (ids.length <= 20) return { box, largest, ids };
  const size = box.getSize(new THREE.Vector3());
  const axis = size.x >= size.y && size.x >= size.z ? 'x' : size.y >= size.z ? 'y' : 'z';
  ids.sort((a, b) => rocks[a][axis] - rocks[b][axis]);
  const middle = ids.length >> 1;
  return { box, largest, children: [branch(rocks, radii, ids.slice(0, middle)), branch(rocks, radii, ids.slice(middle))] };
}

export function detailSelection(rocks, radii, limit) {
  const root = branch(rocks, radii, rocks.map((_, i) => i));
  const scores = new Float64Array(rocks.length);
  const candidates = [];
  const stack = [];
  const sphere = new THREE.Sphere();
  const bySize = (a, b) => scores[b] - scores[a] || a - b;
  return (projection, frustum, focal, current, mined) => {
    candidates.length = 0;
    if (!(focal > 0) || !rocks.length) return candidates;
    // In a perspective projection w is camera-space depth. Pick the nearest
    // corner of each box to conservatively bound the largest apparent rock.
    const m = projection.elements;
    stack.push(root);
    while (stack.length) {
      const node = stack.pop();
      const { min, max } = node.box;
      const near = m[15] + m[3] * (m[3] < 0 ? max.x : min.x) + m[7] * (m[7] < 0 ? max.y : min.y) + m[11] * (m[11] < 0 ? max.z : min.z);
      if (node.largest * focal < LEAVE * near || !frustum.intersectsBox(node.box)) continue;
      if (node.children) {
        stack.push(node.children[0], node.children[1]);
        continue;
      }
      for (const i of node.ids) {
        if (mined.has(i)) continue;
        const r = rocks[i];
        const depth = m[15] + m[3] * r.x + m[7] * r.y + m[11] * r.z;
        const pixels = focal * radii[i] / Math.max(0.001, depth);
        // Favour an existing close slot until the difference shows on screen.
        const score = current.has(i) ? pixels * (ENTER / LEAVE) : pixels;
        if (score < ENTER) continue;
        sphere.center.set(r.x, r.y, r.z);
        sphere.radius = radii[i];
        if (!frustum.intersectsSphere(sphere)) continue;
        scores[i] = score;
        candidates.push(i);
      }
    }
    candidates.sort(bySize);
    candidates.length = Math.min(candidates.length, limit);
    return candidates;
  };
}
