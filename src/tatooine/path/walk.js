// The character on Tatooine's path (#/tatooine?path): the one body
// (src/character/) on the land, moved by the hands (hands.js), drawn
// (character/draw/figure.js) and followed by its camera. Behind `?path` and
// off without it: world.js makes it only then, and then this moves the body,
// the figure and the camera in place of the eye's walk and flight.
//
//   createPath({ scene, camera, canvas, ground, light, quality, state }) → { update(dt), read(), put(x, z, yaw), dispose() }
//     ground  the land (land/ground.js's createGround: sample, share)
//     state   the world's view: where the walk starts, and where the body is written back

import { newCamera, stepCamera } from '../../character/camera.js'
import { gaitOf, newGait } from '../../character/gait.js'
import { intentOf } from '../../character/intent.js'
import { newBody, step, wishOf } from '../../character/move.js'
import { loadFigure } from '../../character/draw/figure.js'
import { faceOf } from './face.js'
import { handsOf, newHands } from './hands.js'

const DEG = Math.PI / 180
const STILL = Object.freeze({ walk: { speed: 1.4, cycle: 1 }, run: { speed: 3.4, cycle: 0.7 }, sprint: { speed: 6, cycle: 0.6 } })

export function createPath({ scene, camera, canvas, ground, quality = 'high', state }) {
  const face = faceOf(ground)
  // the world's view looks along (sin yaw, −cos yaw); the character's yaw of 0 faces +z
  const yaw = Math.PI - (state.yaw ?? 0) * DEG
  let body = newBody({ at: [state.x, face.heightAt(state.x, state.z, 0), state.z], yaw })
  let gait = newGait()
  let cam = newCamera({ yaw })
  let hands = newHands()
  let wish = {}
  let figure = null
  let gone = false
  let last = null

  loadFigure({ quality })
    .then((f) => {
      if (gone) return f.dispose()
      figure = f
      scene.add(f.root)
    })
    .catch((e) => console.warn(`the path's figure: ${e.message}`))

  // the hands: keys, the mouse (locked to the canvas on a press, or dragged) and a controller
  const keys = new Set()
  const mouse = [0, 0]
  const down = (e) => {
    keys.add(e.code)
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
  }
  const up = (e) => keys.delete(e.code)
  const blur = () => keys.clear()
  const press = () => canvas.requestPointerLock?.()
  const move = (e) => {
    if (document.pointerLockElement !== canvas && !e.buttons) return
    mouse[0] += e.movementX ?? 0
    mouse[1] += e.movementY ?? 0
  }
  window.addEventListener('keydown', down)
  window.addEventListener('keyup', up)
  window.addEventListener('blur', blur)
  canvas.addEventListener('pointerdown', press)
  window.addEventListener('pointermove', move)
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')

  function update(dt) {
    if (dt <= 0) return
    const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p && p.mapping === 'standard') ?? null
    hands = handsOf(hands, { keys, mouse, pad, dt })
    mouse[0] = mouse[1] = 0
    const intent = intentOf(hands.hands)
    const view = { yaw: cam.yaw, locked: false }
    const next = step(body, intent, view, face, dt)
    wish = wishOf(intent, view, next)
    gait = gaitOf(gait, body, next, figure?.clips ?? STILL, dt, wish)
    body = next
    cam = stepCamera(cam, body, { look: intent.look }, face, dt, { reduced: Boolean(reduced?.matches) })
    figure?.update(body, gait, face, dt, wish)

    const { at, look, fov } = cam.pose
    camera.position.set(at[0], at[1], at[2])
    camera.lookAt(at[0] + look[0], at[1] + look[1], at[2] + look[2])
    if (Math.abs(camera.fov - fov / DEG) > 1e-6) {
      camera.fov = fov / DEG
      camera.updateProjectionMatrix()
    }
    // the world's view follows the body, so its hook and anything reading it see where it is
    state.x = body.at[0]
    state.z = body.at[2]
    state.yaw = (Math.PI - cam.yaw) / DEG
    last = { intent, wish }
    const hook = window.__tatooine__
    if (hook && hook.path !== api) hook.path = api
  }

  // what a proof reads: the body, its gait, the camera, the figure's bones and soles
  function read() {
    return {
      ready: Boolean(figure),
      body: { at: [...body.at], yaw: body.yaw, velocity: [...body.velocity], grounded: body.grounded, aim: body.aim },
      gait: { roles: gait.roles, rate: gait.rate, phase: gait.phase, call: gait.call, feet: gait.feet },
      clips: figure?.clips ?? null,
      camera: { at: [...cam.pose.at], look: [...cam.pose.look], fov: cam.pose.fov, ground: face.heightAt(cam.pose.at[0], cam.pose.at[2], body.at[1]) },
      figure: figure?.read() ?? null,
      intent: last?.intent ?? null,
      underfoot: face.underfoot(body.at[0], body.at[2]).kind,
    }
  }

  // a proof's start: the body stood at (x, z) facing `yawDeg` (the world's view's degrees), at rest
  function put(x, z, yawDeg = state.yaw ?? 0) {
    const y = Math.PI - yawDeg * DEG
    body = newBody({ at: [x, face.heightAt(x, z, 0), z], yaw: y })
    gait = newGait()
    cam = newCamera({ yaw: y })
    state.x = x
    state.z = z
    state.yaw = yawDeg
  }

  const api = { update, read, put, dispose }
  function dispose() {
    gone = true
    window.removeEventListener('keydown', down)
    window.removeEventListener('keyup', up)
    window.removeEventListener('blur', blur)
    canvas.removeEventListener('pointerdown', press)
    window.removeEventListener('pointermove', move)
    figure?.dispose()
    if (window.__tatooine__?.path === api) delete window.__tatooine__.path
  }
  return api
}
