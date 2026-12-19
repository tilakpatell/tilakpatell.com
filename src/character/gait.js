// Which clips play, from the body's speed and the direction of its motion
// against its facing: their roles, their weights, and the rate that makes
// the stride match the ground covered (a clip's own speed is data handed
// in, so any rig's clips can be mapped to these roles); when a start, a
// stop, a turn on the spot, a jump and a landing are called for; where each
// foot is in its stride. Pure: no three.js, no clips of its own.
//
//   clips   { [role]: { speed, cycle, plants } }: a moving clip's speed (m/s at a rate of
//           1), its cycle (s) and the share of its cycle each foot is planted for,
//           { left: [from, to], right: [from, to] }. The roles: idle; walk, run, sprint;
//           walkBack, runBack; walkLeft, runLeft; walkRight, runRight; and the one-shots
//           turnLeft, turnRight, start, stop, jump, fall, land.
//   gait    { roles: [{ role, weight }], rate, phase, call, feet, held }
//
// From standing, the stride is entered half through the left foot's plant.
// The rate is the speed over the blend's own speed, so a planted foot is
// still (proofs/Proofs/Character.lean, foot_still, blend_mem, rate_mem).

import { NUMBERS } from './numbers.js'

const TIERS = {
  forward: ['walk', 'run', 'sprint'],
  back: ['walkBack', 'runBack'],
  left: ['walkLeft', 'runLeft'],
  right: ['walkRight', 'runRight'],
}
const PLANTS = { left: [0, 0.5], right: [0.5, 1] }
const QUARTER = Math.PI / 2

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const flat = (b) => Math.hypot(b.velocity[0], b.velocity[2])

/** A gait at rest. */
export function newGait() {
  return {
    roles: [{ role: 'idle', weight: 1 }],
    rate: 1,
    phase: 0,
    call: null,
    held: null,
    feet: { left: { planted: true, t: 0 }, right: { planted: true, t: 0 } },
  }
}

/** The weights of the four directions for motion at `dir` radians from the facing (−π/2 is the right). */
export function directions(dir) {
  const a = wrap(dir) / QUARTER
  if (a >= 0 && a <= 1) return [['forward', 1 - a], ['left', a]]
  if (a > 1) return [['left', 2 - a], ['back', a - 1]]
  if (a >= -1) return [['forward', 1 + a], ['right', -a]]
  return [['right', 2 + a], ['back', -1 - a]]
}

// the tiers of one direction a rig has, slowest first; the forward ones when it has none
function tiersOf(direction, clips) {
  const have = (names) => names.filter((r) => clips[r] && clips[r].speed > 0).sort((p, q) => clips[p].speed - clips[q].speed)
  const own = have(TIERS[direction])
  return own.length ? own : have(TIERS.forward)
}

/** The weights of a direction's tiers at `speed`: linear between two clips' speeds, one clip below the first and past the last. */
export function tierWeights(tiers, clips, speed) {
  if (speed <= clips[tiers[0]].speed) return [[tiers[0], 1]]
  const last = tiers[tiers.length - 1]
  if (speed >= clips[last].speed) return [[last, 1]]
  for (let i = 0; i < tiers.length - 1; i++) {
    const lo = clips[tiers[i]].speed, hi = clips[tiers[i + 1]].speed
    if (speed < hi) {
      const k = (speed - lo) / (hi - lo)
      return [
        [tiers[i], 1 - k],
        [tiers[i + 1], k],
      ].filter(([, w]) => w > 0)
    }
  }
  return [[last, 1]]
}

function footAt(phase, [from, to]) {
  const len = to - from
  const into = (((phase - from) % 1) + 1) % 1
  return into < len ? { planted: true, t: into / len } : { planted: false, t: (into - len) / (1 - len) }
}

// the one-shot called for this frame, and what stays held until its condition ends
function callOf(prevGait, prev, body, wish, speed) {
  const before = flat(prev)
  if (prev.grounded && !body.grounded) return body.velocity[1] > 0 ? 'jump' : 'fall'
  if (!prev.grounded && body.grounded) return 'land'
  if (!body.grounded) return null
  if (before < NUMBERS.ground.still && speed > before && (wish.want ?? speed) >= NUMBERS.speed.walk) return 'start'
  if (wish.want === 0 && before >= 0.8 * NUMBERS.speed.run && speed < before) return 'stop'
  if (speed < NUMBERS.ground.still && wish.face !== undefined) {
    const err = wrap(wish.face - body.yaw)
    if (Math.abs(err) > Math.PI / 4) return err > 0 ? 'turnLeft' : 'turnRight'
  }
  return null
}

/**
 * The gait after `dt` seconds, from the last one (`prevGait`, `prev`, the body then)
 * to `body` now, for the rig's `clips`. `wish` is what the hands ask: `want`, the
 * speed (move.js's speedFor), and `face`, the yaw the body is turning to.
 */
export function gaitOf(prevGait, prev, body, clips, dt, wish = {}) {
  const speed = flat(body)
  let call = callOf(prevGait, prev, body, wish, speed)
  // a one-shot is called once: held while it lasts, called again only after
  const held = call ?? (prevGait.held === 'stop' && speed >= NUMBERS.ground.still ? 'stop' : null)
  if (call && call === prevGait.held) call = null

  if (!body.grounded) {
    const role = body.velocity[1] > 0 ? 'jump' : 'fall'
    return { roles: [{ role, weight: 1 }], rate: 1, phase: prevGait.phase, call, held, feet: { left: { planted: false, t: 0 }, right: { planted: false, t: 0 } } }
  }
  if (speed < NUMBERS.ground.still) {
    return { roles: [{ role: 'idle', weight: 1 }], rate: 1, phase: prevGait.phase, call, held, feet: { left: { planted: true, t: 0 }, right: { planted: true, t: 0 } } }
  }

  // the roles: each direction's share, times each of its tiers' share
  const dir = Math.atan2(body.velocity[0], body.velocity[2]) - body.yaw
  const weights = new Map()
  for (const [direction, dw] of directions(dir)) {
    if (dw <= 0) continue
    const tiers = tiersOf(direction, clips)
    if (!tiers.length) continue
    for (const [role, tw] of tierWeights(tiers, clips, speed)) weights.set(role, (weights.get(role) ?? 0) + dw * tw)
  }
  const roles = [...weights].filter(([, w]) => w > 1e-12).map(([role, weight]) => ({ role, weight }))
  if (!roles.length) return { ...newGait(), call, held }

  // the stride matched: the rate is the speed over the blend's own speed
  let natural = 0, cycle = 0, heaviest = roles[0]
  for (const r of roles) {
    natural += r.weight * clips[r.role].speed
    cycle += r.weight * (clips[r.role].cycle ?? 1)
    if (r.weight > heaviest.weight) heaviest = r
  }
  const rate = speed / natural
  const plants = clips[heaviest.role].plants ?? PLANTS
  // from standing, the stride is entered with the left foot planted under the body, half
  // through its plant, so the right lifts first and neither is left behind
  const from = flat(prev) < NUMBERS.ground.still ? plants.left[0] + (plants.left[1] - plants.left[0]) / 2 : prevGait.phase
  const phase = (from + (rate * dt) / cycle) % 1
  return { roles, rate, phase, call, held, feet: { left: footAt(phase, plants.left), right: footAt(phase, plants.right) } }
}
