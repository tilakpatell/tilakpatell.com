// The floating origin: the eye is the origin of everything the GPU sees
// (docs/superpowers/specs/2026-12-16-astra-planet-engine-design.md,
// section 4). The eye and each chunk's centre are kept in float64, metres
// from the planet's centre; each frame a chunk is handed `centre − eye`,
// subtracted in float64 and only then rounded to float32. Its vertices are
// float32 metres from its own centre (./chunk.js), so the vertex shader adds
// two small numbers and never a planet-sized one: no jitter at 1.7 m on a
// 6,000 km world, where float32 positions from the planet's centre are good
// to only half a metre.
//
// The view is a rotation alone (the eye at the origin), and the projection
// uses a reversed or logarithmic depth (mesh.js, slice 2).
//
// Pure: runs in Node and in a worker.
//
//   chunkOffset(centre, eye, out) → out (a Float32Array of 3): centre − eye, made in float64, rounded once
//   vertex32(offset, position, target, index, k, out) → out [x, y, z]: what the vertex shader makes of a
//     vertex, rounded to float32 at every step it rounds
//   morphK32(d, range, mu) → the shader's morph factor in float32

const f = Math.fround;

export function chunkOffset(centre, eye, out = new Float32Array(3)) {
  out[0] = centre[0] - eye[0];
  out[1] = centre[1] - eye[1];
  out[2] = centre[2] - eye[2];
  return out;
}

export function morphK32(d, range, mu) {
  if (!(range < Infinity)) return 0;
  const k = f(f(d - f(f(mu) * f(range))) / f(f(1 - f(mu)) * f(range)));
  return k <= 0 ? 0 : k >= 1 ? 1 : k;
}

// local = mix(position, target, k); the vertex = offset + local
export function vertex32(offset, position, target, index, k, out = [0, 0, 0]) {
  const o = index * 3, k32 = f(k);
  for (let a = 0; a < 3; a++) {
    const p = f(position[o + a]), t = f(target[o + a]);
    out[a] = f(f(offset[a]) + f(p + f(k32 * f(t - p))));
  }
  return out;
}
