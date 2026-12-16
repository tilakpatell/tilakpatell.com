// The sun's shadow on Astra's own ground, read from Astra's depth (the Astra
// coordinator's R16 hand-over, #3141 and its follow-up): with `host-depth` on,
// Astra writes its ground's depth between the flight camera's planes and the
// site's hosted leaves are not drawn, so the leaf receiver (hosted/depth.js's
// hostedShade) has nothing to draw on. Instead a pass in the hook reads that
// depth, turns it back into metres, rebuilds the point, looks it up in the
// sun's squares and darkens Astra's colour by the light kept there.
//
// Here, pure, the arithmetic the pass's shader does, tested in Node; the pass
// itself follows once the depth texture reaches the host (the coordinator's
// follow-up to #3141).
//
//   metresOf([near, far], depth) → z metres ahead: the inverse of src/astra/depthplanes.js's windowDepth
//   pointOf({ ndc: [x, y], z, inverse }) → [x, y, z] the world point at that depth (inverse: the
//     camera's projection-inverse then world matrix, column-major 16, as three keeps them)

export function metresOf([near, far], depth) {
  const d = Math.min(1, Math.max(0, depth));
  const k = 1 - (d * (far - near)) / far;
  return k <= near / far ? far : near / k;
}

const mul = (m, [x, y, z, w]) => [0, 1, 2, 3].map((r) => m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r] * w);

export function pointOf({ ndc: [x, y], z, projectionInverse, world }) {
  // (a ray through the pixel in the camera's space, scaled to the depth's metres ahead)
  const [vx, vy, vz, vw] = mul(projectionInverse, [x, y, 1, 1]);
  const dir = [vx / vw, vy / vw, vz / vw];
  const s = z / -dir[2];
  return mul(world, [dir[0] * s, dir[1] * s, dir[2] * s, 1]).slice(0, 3);
}
