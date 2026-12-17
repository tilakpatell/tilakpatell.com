// The burn baked in Houdini (scripts/houdini/ships/entry_burn_bake.py), as plain numbers: which of its
// cubes a level draws, how its box, baked round the ship at its true size in metres, is fitted to the
// hull as the scene draws it, and where a point of that box is in the cube it is stacked into. Pure;
// entryBurn.js draws it and its GLSL mirrors `cubeAt`.
//
//   BURN → { cube: { level: n }, steps: { level: march steps } }
//   burnCube(level) → n: the cube's size (every level draws the burn; lower ones a smaller cut of the same bake)
//   burnFit(meta, length) → { scale, min, max }: the bake's box in the live hull's frame, its origin the
//     hull's middle (entryShell.js's spanAlong), z down the flow, at a hull `length` long down the flow
//   cubeAt([u, v, w], n, segments) → [x, y, z]: a point of the box (0…1 each: across, up, down the flow)
//     in the cube's texture coordinates. The box's run down the flow is split into `segments`, each the
//     cube's y; segment s takes the s-th block of the cube's z, its height squeezed into it. Held half a
//     texel inside its run and its block, so a sample never reads the next segment's gas.

export const BURN = Object.freeze({
  cube: Object.freeze({ ultra: 128, high: 128, mid: 64, low: 64 }),
  steps: Object.freeze({ ultra: 64, high: 48, mid: 32, low: 24 }),
});

export const burnCube = (level) => BURN.cube[level] ?? BURN.cube.mid;

export function burnFit(meta, length) {
  const [h0, h1] = meta.hull;
  const scale = length / Math.max(1e-9, h1 - h0);
  const mid = (h0 + h1) / 2;
  const { x, y, z } = meta.box;
  return { scale, min: [x[0] * scale, y[0] * scale, (z[0] - mid) * scale], max: [x[1] * scale, y[1] * scale, (z[1] - mid) * scale] };
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function cubeAt([u, v, w], n, segments) {
  const ny = n / segments;
  const along = clamp(w, 0, 1) * segments;
  const s = Math.min(segments - 1, Math.floor(along));
  const y = clamp(along - s, 0.5 / n, 1 - 0.5 / n);
  const z = (s + clamp(v, 0.5 / ny, 1 - 0.5 / ny)) / segments;
  return [clamp(u, 0.5 / n, 1 - 0.5 / n), y, z];
}

// the same, in GLSL, for the march (uSeg: the segments; uN: the cube's size)
export const CUBE_AT_GLSL = /* glsl */ `
vec3 cubeAt(vec3 b, float n, float segs) {
  float ny = n / segs;
  float along = clamp(b.z, 0.0, 1.0) * segs;
  float s = min(segs - 1.0, floor(along));
  float y = clamp(along - s, 0.5 / n, 1.0 - 0.5 / n);
  float z = (s + clamp(b.y, 0.5 / ny, 1.0 - 0.5 / ny)) / segs;
  return vec3(clamp(b.x, 0.5 / n, 1.0 - 0.5 / n), y, z);
}`;
