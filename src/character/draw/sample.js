// A clip made ready for the figure and measured on it, with three.js: the
// tracks a figure of another build can take (every bone's turn and the hips'
// place, scaled to the figure's hips; no other bone's place or scale, which
// would give it the clip's maker's bones), then the feet against the hips and
// the hips' heading sampled over the cycle, for stride.js and the turns.
//
//   fitClip(clip, rig, hipsY) → a copy for a figure whose hips rest hipsY high (in its own units)
//   sampleClip(root, clip, rig, n) → { feet: [{ left, right }], yaw: [rad], ankle } over n + 1 times
//     ankle: the lowest the ankles come, over the figure's floor (m)

import * as THREE from 'three'

/** A copy of `clip` that `rig`'s figure, hips `hipsY` high at rest, can play. */
export function fitClip(clip, rig, hipsY) {
  const tracks = []
  for (const t of clip.tracks) {
    const dot = t.name.lastIndexOf('.')
    const bone = t.name.slice(0, dot), what = t.name.slice(dot + 1)
    if (what === 'quaternion') tracks.push(t.clone())
    else if (what === 'position' && bone === rig.hips) {
      const c = t.clone()
      let ys = 0
      for (let i = 1; i < c.values.length; i += 3) ys += c.values[i]
      const k = hipsY / (ys / (c.values.length / 3))
      const fresh = c.values.slice()
      for (let i = 0; i < fresh.length; i++) fresh[i] *= k
      c.values = fresh
      tracks.push(c)
    }
  }
  return new THREE.AnimationClip(clip.name, clip.duration, tracks)
}

/** The feet and the hips' heading of `root` playing `clip`, at n + 1 even times over it. */
export function sampleClip(root, clip, rig, n = 240) {
  const mixer = new THREE.AnimationMixer(root)
  const action = mixer.clipAction(clip)
  action.setLoop(THREE.LoopOnce, 1)
  action.clampWhenFinished = true // the last time is the clip's end, not its start again
  action.play()
  const hips = root.getObjectByName(rig.hips)
  const lf = root.getObjectByName(rig.left.foot), rf = root.getObjectByName(rig.right.foot)
  const base = new THREE.Vector3()
  root.getWorldPosition(base)
  const h = new THREE.Vector3(), p = new THREE.Vector3(), fwd = new THREE.Vector3(), q = new THREE.Quaternion()
  // the hips' own forward at rest, so a heading is the turn from there
  root.updateMatrixWorld(true)
  const rest = new THREE.Quaternion()
  hips.getWorldQuaternion(rest)
  const feet = [], yaw = []
  let ankle = Infinity
  for (let i = 0; i <= n; i++) {
    mixer.setTime((clip.duration * i) / n)
    root.updateMatrixWorld(true)
    hips.getWorldPosition(h)
    const rel = (b) => {
      b.getWorldPosition(p)
      ankle = Math.min(ankle, p.y - base.y)
      return [p.x - h.x, p.y - base.y, p.z - h.z]
    }
    feet.push({ left: rel(lf), right: rel(rf) })
    hips.getWorldQuaternion(q)
    fwd.set(0, 0, 1).applyQuaternion(q.multiply(rest.clone().invert()))
    yaw.push(Math.atan2(fwd.x, fwd.z))
  }
  action.stop()
  mixer.uncacheRoot(root)
  // unwrapped, so a turn past π reads as one
  for (let i = 1; i < yaw.length; i++) {
    while (yaw[i] - yaw[i - 1] > Math.PI) yaw[i] -= 2 * Math.PI
    while (yaw[i] - yaw[i - 1] < -Math.PI) yaw[i] += 2 * Math.PI
  }
  return { feet, yaw, ankle }
}
