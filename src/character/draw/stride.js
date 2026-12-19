// A clip's own stride, measured from its feet: how fast a planted foot slides
// back under the hips while it is low (the speed the clip covers ground at, at a rate of 1),
// which way, and the share of the cycle each foot is planted. Pure: the
// samples are handed in (draw/sample.js takes them from a clip with three.js).
//
//   strideOf(samples, cycle) → { speed, dir, cycle, offset, plants }
//     samples  [{ left: [x, y, z], right: [x, y, z] }], the feet against the hips (x and z)
//              over one cycle, evenly, the last at the cycle's end
//     dir      the travel's yaw against the clip's facing (0 forward, +π/2 its left, +x)
//     offset   the share of the cycle where the left foot lands: the clip is played from there,
//              so that every clip's left foot lands at a phase of 0
//     plants   gait.js's { left: [from, to], right: [from, to] }, from the offset

const EPS = 1e-6
const LOW = 0.03 // m: a foot within this of its lowest is on the ground

// the longest run of marks round a loop, as [start, length] in samples
function longest(marks) {
  const n = marks.length
  if (marks.every(Boolean)) return [0, n]
  let best = [0, 0]
  const first = marks.indexOf(false)
  for (let k = 0, i = first + 1; k < n; k++, i++) {
    const at = i % n
    if (!marks[at]) continue
    let len = 0
    while (len < n && marks[(at + len) % n]) len++
    if (len > best[1]) best = [at, len]
    k += len
    i += len
  }
  return best
}

/** The stride of a clip whose feet are `samples` over a cycle of `cycle` seconds. */
export function strideOf(samples, cycle) {
  const n = samples.length - 1
  const feet = ['left', 'right']
  // the direction of travel: against the feet's motion while they are low
  let ux = 0, uz = 0
  for (const k of feet) {
    const low = Math.min(...samples.map((s) => s[k][1])) + 0.05
    for (let i = 0; i < n; i++) {
      if (samples[i][k][1] > low) continue
      ux -= samples[i + 1][k][0] - samples[i][k][0]
      uz -= samples[i + 1][k][2] - samples[i][k][2]
    }
  }
  const len = Math.hypot(ux, uz)
  const none = { speed: 0, dir: 0, cycle, offset: 0, plants: { left: [0, 0.5], right: [0.5, 1] } }
  if (len < EPS * n) return none
  ux /= len
  uz /= len
  // each foot: planted while it is low and slides back along the travel; its speed then
  const each = {}
  let speed = 0
  for (const k of feet) {
    const along = samples.map((s) => s[k][0] * ux + s[k][2] * uz)
    const low = Math.min(...samples.map((s) => s[k][1])) + LOW
    const marks = []
    let back = 0, steps = 0
    for (let i = 0; i < n; i++) {
      const d = along[i + 1] - along[i]
      const on = d < -EPS && samples[i][k][1] <= low && samples[i + 1][k][1] <= low
      marks.push(on)
      if (on) {
        back -= d
        steps++
      }
    }
    if (!steps) return none
    speed += back / ((steps * cycle) / n) / feet.length
    const [start, run] = longest(marks)
    each[k] = [start / n, run / n]
  }
  const offset = each.left[0]
  const from = (k) => (((each[k][0] - offset) % 1) + 1) % 1
  return {
    speed,
    dir: Math.atan2(ux, uz),
    cycle,
    offset,
    plants: { left: [0, each.left[1]], right: [from('right'), from('right') + each.right[1]] },
  }
}
