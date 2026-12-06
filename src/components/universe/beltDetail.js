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
function branch(rocks, radii, order, start, end) {
  if (end - start > 20) {
    const middle = (start + end) >> 1;
    const left = branch(rocks, radii, order, start, middle);
    const right = branch(rocks, radii, order, middle, end);
    return { box: left.box.clone().union(right.box), largest: Math.max(left.largest, right.largest), left, right };
  }
  const box = new THREE.Box3();
  let largest = 0;
  for (let k = start; k < end; k++) {
    const i = order[k];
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
  return { box, largest, start, end };
}

export function detailSelection(rocks, radii, limit) {
  // The belt is a ring. A single angular sort gives each leaf a short arc;
  // parent bounds are unions, so every rock expands a box just once at load.
  const angles = rocks.map((r) => Math.atan2(r.z, r.x));
  const order = rocks.map((_, i) => i).sort((a, b) => angles[a] - angles[b]);
  const root = branch(rocks, radii, order, 0, order.length);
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
      if (node.left) {
        stack.push(node.left, node.right);
        continue;
      }
      for (let k = node.start; k < node.end; k++) {
        const i = order[k];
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
