// Two-bone IK: a leg's knee and ankle put so the ankle is on a target, both
// bones keeping their lengths, the knee bent in the plane the clip bent it in.
// The reach is held between |l1 − l2| and l1 + l2, so the knee's angle is
// always one there is (proofs/Proofs/Character.lean, ik_cos_mem). The last
// share of the reach is soft: past SOFT of it the ankle comes on ever more
// slowly, so a knee near straight unbends smoothly and never snaps. Pure: arrays
// in, arrays out; draw/figure.js turns the bones to the points.
//
//   twoBone(hip, knee, ankle, target, pole) → { knee, ankle }
//     pole  a direction the knee leans to (the body's forward): a small share of it is
//           added to the clip's bend, so a leg the clip holds straight never flips its knee

const SLACK = 1e-4 // never quite straight, so the knee's plane is never lost
const LEAN = 0.05 // m: the pole's share of the bend
const SOFT = 0.95 // the share of the reach past which it is soft

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len = (a) => Math.sqrt(dot(a, a))
const at = (o, d, k) => [o[0] + d[0] * k, o[1] + d[1] * k, o[2] + d[2] * k]

/** Where the knee and ankle go for the ankle to be on `target` (or as near as the leg reaches). */
export function twoBone(hip, knee, ankle, target, pole = null) {
  const l1 = len(sub(knee, hip)), l2 = len(sub(ankle, knee))
  const to = sub(target, hip)
  const far = len(to)
  const most = l1 + l2 - SLACK, soft = SOFT * most
  const reach = far <= soft ? far : soft + (most - soft) * (1 - Math.exp(-(far - soft) / (most - soft)))
  const d = Math.min(Math.max(reach, Math.abs(l1 - l2) + SLACK), most)
  const dir = far > 1e-12 ? to.map((v) => v / far) : sub(ankle, hip).map((v) => v / len(sub(ankle, hip)))
  // the bend: the knee's side of the line, as the clip had it
  // the clip's own bend: its knee off its own hip-to-ankle line (not the target's line, against
  // which a straight leg would read as bent), with the pole's lean, then square to the reach
  const k = sub(knee, hip), own = sub(ankle, hip)
  const ol = len(own)
  let bend = ol > 1e-12 ? at(k, own, -dot(k, own) / (ol * ol)) : k
  if (pole) bend = at(bend, pole, LEAN)
  let side = at(bend, dir, -dot(bend, dir))
  let sl = len(side)
  if (sl < 1e-9) {
    // a straight leg: bend forward of it (any line across the reach)
    side = Math.abs(dir[2]) < 0.9 ? at([0, 0, 1], dir, -dir[2]) : at([1, 0, 0], dir, -dir[0])
    sl = len(side)
  }
  side = side.map((v) => v / sl)
  const cos = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)
  const sin = Math.sqrt(Math.max(0, 1 - cos * cos))
  const kneeAt = at(at(hip, dir, l1 * cos), side, l1 * sin)
  return { knee: kneeAt, ankle: at(hip, dir, d) }
}
