// What Houdini places on its land: the instance list a patch carries
// (#3001: the owner's 7785040345, part 4; the file is set down in the
// Tatooine lead's SPEC on #3001). Each record is eleven little-endian
// float32s, in the patch's frame (x east, y north, z up; metres from the
// centre):
//
//   model  the index of its name in meta.json's `instances.models`
//   x, y   where it stands
//   lift   metres above the ground the scene draws (negative sinks it)
//   N      three: the way the model's front (+Z in its file) faces
//   up     three: the way the model's top (+Y in its file) points
//   scale  uniform
//
// N and up are Houdini's own copy-to-points attributes, so an instancer's
// points are written as they are. The bake copies the records through
// unchanged; this reads them into the scene's frame (x east, y up, z south).
// Pure.

export const INSTANCE_FLOATS = 11

const unit = (v) => {
  const l = Math.hypot(v[0], v[1], v[2])
  return l > 1e-9 ? [v[0] / l, v[1] / l, v[2] / l] : null
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
// the patch's frame (east, north, up) to the scene's (x east, y up, z south)
const scene = (e, n, u) => [e, u, -n]

/**
 * A model's axes in the scene from its front and its top: { x, y, z }, each a
 * unit vector, right-handed, y the top, z the front made square to it. A
 * missing top stands it upright; a front along the top faces it north.
 */
export function basisOf(front, up) {
  const y = unit(up) ?? [0, 1, 0]
  let f = unit(front) ?? [0, 0, -1]
  let z = unit([f[0] - dot(f, y) * y[0], f[1] - dot(f, y) * y[1], f[2] - dot(f, y) * y[2]])
  if (!z) {
    f = Math.abs(y[2]) < 0.9 ? [0, 0, -1] : [1, 0, 0]
    z = unit([f[0] - dot(f, y) * y[0], f[1] - dot(f, y) * y[1], f[2] - dot(f, y) * y[2]])
  }
  return { x: cross(y, z), y, z }
}

/**
 * The records as placements: { model, x, z, lift, scale, turn, basis }. A
 * record whose model is not named, or whose numbers are not finite, is left
 * out and counted in `dropped`.
 */
export function readInstances(f32, models) {
  const out = []
  let dropped = 0
  const count = Math.floor(f32.length / INSTANCE_FLOATS)
  for (let r = 0; r < count; r++) {
    const v = f32.subarray(r * INSTANCE_FLOATS, (r + 1) * INSTANCE_FLOATS)
    const model = models[v[0]]
    if (!model || !Number.isInteger(v[0]) || !v.every(Number.isFinite) || !(v[10] > 0)) {
      dropped++
      continue
    }
    const basis = basisOf(scene(v[4], v[5], v[6]), scene(v[7], v[8], v[9]))
    out.push({
      model,
      x: v[1],
      z: -v[2],
      lift: v[3],
      scale: v[10],
      // the heading alone, for whatever wants it (the angle about y that turns +z to the front)
      turn: Math.atan2(basis.z[0], basis.z[2]),
      basis,
    })
  }
  return { placements: out, dropped }
}
