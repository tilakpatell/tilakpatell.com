// The feet held to the ground: a planted foot locked where it landed while the
// clip slides it (the stride's rate leaves the slide small; the lock takes the
// rest), its sole set on the ground under it; a swung foot as the clip has it,
// raised by the ground under it and never through it; a foot let go over a
// short blend as it lifts; the hips lowered so the lower foot is reached on a
// slope, at a bounded rate. Pure: the clip's feet and the ground's height are
// handed in; draw/figure.js puts the legs on the targets by two-bone IK.
//
//   plantStep(prev, feet, anim, root, heightAt, ankle, dt, upAt) → { left, right, targets, drop }
//     feet     gait.js's { left: { planted }, right: { planted } }
//     anim     where the clip puts each ankle, in the world, the figure stood at `root` on flat ground
//     ankle    the ankle's height over its sole at rest (m)
//     upAt     the up share of the ground's normal at (x, z) (1 on the flat): a sole laid on a
//              slope holds its ankle ankle / up over the ground under it
//     drop     how far the hips are lowered (m)

export const PLANT = Object.freeze({
  release: 0.15, // s: a lifted foot's blend from its lock to the clip
  settle: 0.1, // s: a foot planted above the ground let down onto it (its height only)
  reach: 0.35, // m: a lock further than this from the clip's foot is let go
  dropRate: 1.5, // m/s: how fast the hips go down or up
})

const lerp = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]

/** The feet unlocked, the hips not lowered. */
export function newPlants() {
  return { left: { lock: null, hold: 0, from: 0, set: 1 }, right: { lock: null, hold: 0, from: 0, set: 1 }, targets: { left: null, right: null }, drop: 0 }
}

function footStep(prev, planted, a, root, heightAt, ankle, dt, upAt) {
  const g = heightAt(a[0], a[2])
  const over = ankle / upAt(a[0], a[2])
  const lift = Math.max(0, a[1] - root[1] - ankle)
  const free = [a[0], g + over + lift, a[2]]
  if (planted) {
    const keep = prev.lock && Math.hypot(prev.lock[0] - a[0], prev.lock[2] - a[2]) <= PLANT.reach
    const lock = keep ? prev.lock : [a[0], g + over, a[2]]
    // where it lands: held there at once, let down onto the ground over the settle
    const from = keep ? prev.from : free[1]
    const set = keep ? Math.min(1, prev.set + dt / PLANT.settle) : from > lock[1] + 1e-9 ? 0 : 1
    const target = set < 1 ? [lock[0], lock[1] + (from - lock[1]) * (1 - set), lock[2]] : lock
    return { state: { lock, hold: 1, from, set }, target, flat: a[1] - root[1] }
  }
  if (!prev.lock) return { state: { lock: null, hold: 0, from: 0, set: 1 }, target: free, flat: a[1] - root[1] }
  const hold = Math.max(0, prev.hold - dt / PLANT.release)
  return { state: { lock: hold > 0 ? prev.lock : null, hold, from: 0, set: 1 }, target: hold > 0 ? lerp(free, prev.lock, hold) : free, flat: a[1] - root[1] }
}

/** The feet's targets after `dt` seconds. */
export function plantStep(prev, feet, anim, root, heightAt, ankle, dt, upAt = () => 1) {
  const l = footStep(prev.left, feet.left.planted, anim.left, root, heightAt, ankle, dt, upAt)
  const r = footStep(prev.right, feet.right.planted, anim.right, root, heightAt, ankle, dt, upAt)
  // the hips go down by as much as the lower foot's target is under where the clip has it
  const want = Math.max(0, root[1] + l.flat - l.target[1], root[1] + r.flat - r.target[1])
  const most = PLANT.dropRate * dt
  const drop = prev.drop + Math.max(-most, Math.min(most, want - prev.drop))
  return { left: l.state, right: r.state, targets: { left: l.target, right: r.target }, drop }
}
