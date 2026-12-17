// The body drawn: one of the universe's own people (rig.js's FIGURE) on
// Meshy's skeleton, loaded with three's own GLTFLoader and played by its own
// AnimationMixer. Each clip is fitted to the figure and its stride measured on
// it as it loads (sample.js, stride.js), so gait.js's rate matches the ground
// covered by the clip's own numbers. A frame: the clips' weights eased toward
// the gait's, the moving ones played at the gait's shared phase from where
// their left foot lands; a one-shot (a turn on the spot, a landing) laid over
// them; the feet then held by plant.js and put there by two-bone IK (ik.js),
// laid along the ground's slope while planted.
//
//   loadFigure({ quality }) → Promise<figure>
//   figure.root                     the Object3D to add to a scene
//   figure.clips                    { [role]: { speed, cycle, plants, offset } }: gait.js's clips
//   figure.update(body, gait, ground, dt, wish)
//   figure.read()                   what a proof measures: the bones, the soles, the clips' weights
//   figure.dispose()

import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { NUMBERS } from '../numbers.js'
import { twoBone } from './ik.js'
import { newPlants, plantStep } from './plant.js'
import { FIGURE, MESHY, ROLES } from './rig.js'
import { fitClip, sampleClip } from './sample.js'
import { strideOf } from './stride.js'

const EASE = 0.15 // s: a clip's weight eases to the gait's over about this
const ONE_IN = 0.12, ONE_OUT = 0.2 // s: a one-shot's way in and out
const LEG = ['thigh', 'shin', 'foot']
const TILT = 0.15 // s: a foot laid along the slope or lifted off it
const ONE_SHOTS = new Set(['turnLeft', 'turnRight', 'land'])
const MOVERS = new Set(['walk', 'run', 'sprint', 'walkBack', 'runBack', 'walkLeft', 'runLeft', 'walkRight', 'runRight'])

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const v3 = () => new THREE.Vector3()

/** The figure, loaded with its clips, at `quality` ('low' takes its light build, 'ultra' its finest). */
export async function loadFigure({ quality = 'high' } = {}) {
  const loader = new GLTFLoader()
  loader.setMeshoptDecoder(MeshoptDecoder)
  const url = quality === 'low' ? FIGURE.lo : quality === 'ultra' ? FIGURE.hq : FIGURE.url
  const roles = Object.keys(ROLES)
  const [fig, ...files] = await Promise.all([loader.loadAsync(url), ...roles.map((r) => loader.loadAsync(ROLES[r].url))])
  return makeFigure(fig.scene, Object.fromEntries(roles.map((r, i) => [r, files[i].animations[0]])))
}

/** A figure from a loaded scene and a clip a role (exported for the tests' own skeletons). */
export function makeFigure(scene, raw, { hold = true } = {}) {
  const root = new THREE.Group()
  root.name = 'character'
  root.add(scene)
  scene.traverse((o) => {
    if (o.isSkinnedMesh) {
      o.frustumCulled = false
      o.castShadow = true
      o.receiveShadow = true
    }
  })
  const bone = (n) => scene.getObjectByName(n)
  const hipsY = bone(MESHY.hips).position.y
  scene.updateMatrixWorld(true)

  // each clip fitted and measured on this figure
  const clips = {}, played = {}, turnYaw = {}
  let ankle = Infinity
  for (const [role, clip] of Object.entries(raw)) {
    if (!clip) continue
    const fit = fitClip(clip, MESHY, hipsY)
    const m = sampleClip(scene, fit, MESHY, MOVERS.has(role) ? 240 : 60)
    played[role] = fit
    if (MOVERS.has(role)) {
      const s = strideOf(m.feet, fit.duration)
      clips[role] = { speed: s.speed, cycle: s.cycle, plants: s.plants, offset: s.offset, dir: s.dir }
    } else clips[role] = { cycle: fit.duration }
    if (role === 'idle') ankle = m.ankle
    if (role.startsWith('turn')) {
      turnYaw[role] = m.yaw.map((y) => y - m.yaw[0])
      played[role] = unturned(fit, turnYaw[role])
    }
  }
  if (!Number.isFinite(ankle)) ankle = 0.1

  // a turn's clip with its hips' turn taken out about the world's up (the figure is turned
  // instead, along the clip's own progress), its steps and lean left as they are
  function unturned(clip, yaw) {
    const hips = bone(MESHY.hips)
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(hips.parent.getWorldQuaternion(new THREE.Quaternion()).invert())
    const q = new THREE.Quaternion(), r = new THREE.Quaternion()
    const tracks = clip.tracks.map((t) => {
      if (t.name !== `${MESHY.hips}.quaternion`) return t
      const c = t.clone()
      const v = c.values.slice()
      for (let i = 0; i < c.times.length; i++) {
        const k = Math.min(1, c.times[i] / clip.duration) * (yaw.length - 1), j = Math.min(yaw.length - 2, Math.floor(k))
        const θ = yaw[j] + (yaw[j + 1] - yaw[j]) * (k - j)
        r.setFromAxisAngle(up, -θ).multiply(q.fromArray(v, i * 4)).toArray(v, i * 4)
      }
      c.values = v
      return c
    })
    return new THREE.AnimationClip(clip.name, clip.duration, tracks)
  }

  const mixer = new THREE.AnimationMixer(scene)
  const actions = {}
  for (const [role, clip] of Object.entries(played)) {
    const a = mixer.clipAction(clip)
    if (!ROLES[role].loop) {
      a.setLoop(THREE.LoopOnce, 1)
      a.clampWhenFinished = true
    }
    a.play()
    a.setEffectiveWeight(0)
    actions[role] = { action: a, w: role === 'idle' ? 1 : 0, t: 0 }
  }

  let plants = newPlants()
  let one = null // { role, t, delta, fade }
  const legs = ['left', 'right'].map((side) => ({ side, thigh: bone(MESHY[side].thigh), shin: bone(MESHY[side].shin), foot: bone(MESHY[side].foot) }))
  const tmp = { a: v3(), b: v3(), c: v3(), q: new THREE.Quaternion(), p: new THREE.Quaternion(), n: [0, 1, 0], up: new THREE.Vector3(0, 1, 0) }
  const last = { soles: null, drawn: null }

  // turn `b` in the world so its child's direction goes from `from` to `to`
  function turnBone(b, from, to) {
    tmp.q.setFromUnitVectors(from.normalize(), to.normalize())
    b.getWorldQuaternion(tmp.p)
    tmp.p.premultiply(tmp.q)
    const parent = new THREE.Quaternion()
    b.parent.getWorldQuaternion(parent)
    b.quaternion.copy(parent.invert().multiply(tmp.p))
    b.updateMatrixWorld(true)
  }

  function update(body, gait, ground, dt, wish = {}) {
    // a one-shot called: a turn on the spot or a landing (a start and a stop have no clip here)
    if (gait.call && ONE_SHOTS.has(gait.call) && actions[gait.call]) {
      const face = gait.call.startsWith('turn') ? (wish.face ?? body.yaw) : body.yaw
      one = { role: gait.call, t: 0, fade: 1, face, delta: wrap(face - (last.drawn ?? body.yaw)) }
    }
    const speed = Math.hypot(body.velocity[0], body.velocity[2])
    let w1 = 0, progress = 1
    if (one) {
      const dur = played[one.role].duration
      one.t += dt
      if ((one.role.startsWith('turn') && speed >= NUMBERS.ground.still) || !body.grounded) one.fade = Math.max(0, one.fade - dt / ONE_OUT)
      w1 = Math.min(1, one.t / ONE_IN, Math.max(0, (dur - one.t) / ONE_OUT)) * one.fade
      if (one.t >= dur || one.fade <= 0) one = null
      else if (one.role.startsWith('turn')) {
        const yaw = turnYaw[one.role], k = Math.min(1, one.t / dur) * (yaw.length - 1)
        const i = Math.min(yaw.length - 2, Math.floor(k))
        const θ = yaw[i] + (yaw[i + 1] - yaw[i]) * (k - i), total = yaw[yaw.length - 1] || 1
        progress = θ / total
      }
    }

    // the weights: eased toward the gait's, under the one-shot's
    const want = {}
    for (const r of gait.roles) want[r.role] = r.weight * (1 - w1)
    if (one) want[one.role] = (want[one.role] ?? 0) + w1
    const ease = Math.min(1, dt / EASE)
    let sum = 0
    for (const [role, s] of Object.entries(actions)) {
      const before = s.w
      s.w += ((want[role] ?? 0) - s.w) * ease
      if (s.w < 1e-4 && !(want[role] > 0)) s.w = 0
      // a clip's time: the movers at the gait's phase from their left foot's landing; the rest their own
      const dur = played[role].duration
      if (MOVERS.has(role)) s.t = (((gait.phase + clips[role].offset) % 1) + 1) % 1 * dur
      else if (one && role === one.role) s.t = Math.min(one.t, dur)
      else if (ROLES[role].loop) s.t = (s.t + dt) % dur
      else s.t = before === 0 ? 0 : Math.min(s.t + dt, dur)
      sum += s.w
    }
    for (const s of Object.values(actions)) {
      s.action.time = s.t
      s.action.setEffectiveWeight(sum > 0 ? s.w / sum : 0)
    }
    // the legs as the clips left them last frame: the mixer writes a bone only when its clips'
    // value changes, so a turn the feet gave it would otherwise stay into this frame's pose
    for (const l of legs) for (const k of LEG) if (l.pre) l[k].quaternion.copy(l.pre[k])
    mixer.update(0)
    for (const l of legs) {
      l.pre = l.pre ?? {}
      for (const k of LEG) l.pre[k] = (l.pre[k] ?? new THREE.Quaternion()).copy(l[k].quaternion)
    }

    // the figure stood where the body is, turned as it faces (less what a turn's clip turns)
    const turning = one?.role.startsWith('turn') ? one.face - one.delta * (1 - progress) : body.yaw
    const yaw = body.yaw + wrap(turning - body.yaw) * (one?.fade ?? 1)
    last.drawn = yaw
    root.position.set(body.at[0], body.at[1], body.at[2])
    root.rotation.set(0, yaw, 0)
    root.updateMatrixWorld(true)

    // the feet: where the clip has them, held by plant.js, the hips lowered for the lower one
    const anim = {}
    for (const l of legs) anim[l.side] = l.foot.getWorldPosition(tmp.a).toArray()
    const feet = w1 > 0.5 ? { left: { planted: false }, right: { planted: false } } : gait.feet
    const near = body.at[1]
    const heightAt = (x, z) => ground.heightAt(x, z, near)
    const upAt = (x, z) => ground.normalAt(x, z, near, tmp.n)[1]
    plants = plantStep(plants, feet, anim, body.at, heightAt, ankle, dt, upAt)
    root.position.y = body.at[1] - plants.drop
    root.updateMatrixWorld(true)
    const soles = {}
    for (const l of hold ? legs : []) {
      const keep = l.foot.getWorldQuaternion(new THREE.Quaternion())
      const hip = l.thigh.getWorldPosition(v3()).toArray(), knee = l.shin.getWorldPosition(v3()).toArray(), ank = l.foot.getWorldPosition(v3()).toArray()
      const r = twoBone(hip, knee, ank, plants.targets[l.side], [Math.sin(yaw), 0, Math.cos(yaw)])
      turnBone(l.thigh, tmp.a.fromArray(knee).sub(tmp.b.fromArray(hip)), tmp.c.fromArray(r.knee).sub(tmp.b))
      const kneeNow = l.shin.getWorldPosition(v3()), ankNow = l.foot.getWorldPosition(v3())
      turnBone(l.shin, ankNow.clone().sub(kneeNow), tmp.c.fromArray(r.ankle).sub(kneeNow))
      // the foot as the clip turned it, laid along the ground as it is held
      const at = l.foot.getWorldPosition(v3())
      const n = ground.normalAt(at.x, at.z, near, [0, 1, 0])
      // laid down and lifted off the slope over a short ease, never in a frame
      const want = plants[l.side].hold
      l.tilt = (l.tilt ?? 0) + Math.max(-dt / TILT, Math.min(dt / TILT, want - (l.tilt ?? 0)))
      const hold = l.tilt
      const tilt = new THREE.Quaternion().setFromUnitVectors(tmp.up, new THREE.Vector3(n[0], n[1], n[2])).slerp(new THREE.Quaternion(), 1 - hold)
      const world = tilt.multiply(keep)
      const parent = l.foot.parent.getWorldQuaternion(new THREE.Quaternion())
      l.foot.quaternion.copy(parent.invert().multiply(world))
      l.foot.updateMatrixWorld(true)
      soles[l.side] = { at: at.toArray(), planted: Boolean(feet[l.side]?.planted) && plants[l.side].set >= 1, sole: at.y - ankle / n[1] - heightAt(at.x, at.z) }
    }
    last.soles = soles
  }

  function read() {
    const bones = {}
    scene.traverse((o) => {
      if (o.isBone) bones[o.name] = o.quaternion.toArray()
    })
    const weights = {}
    for (const [role, s] of Object.entries(actions)) if (s.w > 0.01) weights[role] = Math.round(s.w * 1000) / 1000
    // the legs as the clips had them before the feet were held, so a proof can tell apart what
    // the holding turns from what the clips do
    const pre = {}
    for (const l of legs) for (const k of LEG) if (l.pre?.[k]) pre[l[k].name] = l.pre[k].toArray()
    return { at: root.position.toArray(), yaw: root.rotation.y, bones, pre, soles: last.soles, weights, one: one?.role ?? null, drop: plants.drop }
  }

  function dispose() {
    mixer.stopAllAction()
    mixer.uncacheRoot(scene)
    scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose()
      for (const m of [o.material].flat().filter(Boolean)) {
        for (const v of Object.values(m)) if (v?.isTexture) v.dispose()
        m.dispose()
      }
    })
    root.removeFromParent()
  }

  return { root, clips, ankle, update, read, dispose }
}
