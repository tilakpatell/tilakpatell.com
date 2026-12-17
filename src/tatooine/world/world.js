// Tatooine, the standalone world: its renderer, camera, ground and frame
// loop. Nothing here comes from the site's other worlds (the import fence,
// fence.test.js). The light, air and life lane's sky lights the scene when
// it is present (src/tatooine/sky/light.js); until it is, a plain stand-in
// sun and sky light the ground so the land can be judged.

import * as THREE from 'three'
import { groundAllows, groundWorld, loadGround, tatooineHeight } from '../land/ground.js'
import { createGroundMesh } from '../land/groundMesh.js'
import { loadSurfaces } from '../land/surfaceTextures.js'
import { layersOf } from '../land/surfaces.js'
import { readInstances } from '../land/instances.js'
import { placeProps } from '../land/props.js'
import { createProps } from '../land/propsDraw.js'
import { fly, lookDirection, walk, WALK } from './view.js'

// the light lane's module, if it is in this build (an empty map until it lands)
const SKY = import.meta.glob('../sky/light.js')
const LIFE = import.meta.glob('../life/draw.js')
const SKY_STATE = import.meta.glob('../sky/state.js')
const PATH = import.meta.glob('../path/walk.js')

function standInLight(scene) {
  const sun = new THREE.DirectionalLight(0xfff1dc, 3.2)
  sun.position.set(-0.55, 0.42, -0.72).normalize()
  const sky = new THREE.HemisphereLight(0xa9c3e6, 0xcdb89a, 0.9)
  scene.background = new THREE.Color(0x9fb8d6)
  scene.add(sun, sky)
  return { update() {}, applyAir() {}, dispose() { scene.remove(sun, sky) } }
}

export async function createTatooineWorld({ canvas, view }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', reversedDepthBuffer: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 300000)
  // the baked land; slice 1's test land if it cannot be fetched
  const ground = await loadGround(`${import.meta.env?.BASE_URL ?? '/'}tatooine/land/`).catch((e) => {
    console.warn(e.message)
    return groundWorld()
  })
  const drawn = createGroundMesh(ground, { quality: view.quality })
  scene.add(drawn.mesh)
  // the scanned surfaces stream in after the first frames; the ground draws plain till then
  // (a proof reads which: false while they come, true, or 'missing')
  let surfaces = false
  if (ground.classes) {
    loadSurfaces(`${import.meta.env?.BASE_URL ?? '/'}textures/tatooine/`, layersOf(ground.classes.names), view.quality)
      .then((s) => {
        drawn.setSurfaces(s)
        surfaces = true
      })
      .catch((e) => {
        // a proof says the ground drew plain, and does not wait for it
        surfaces = 'missing'
        console.warn(e.message)
      })
  }

  const load = SKY['../sky/light.js']
  // The sky's instant is the world's, shared by every player: seconds since the
  // epoch, or a proof's own instant (?t=) running on from when the page opened.
  const opened = performance.now()
  const worldTime = () => (view.t ?? null) !== null ? view.t + (view.after ?? 0) + (performance.now() - opened) / 1000 : Date.now() / 1000
  // a proof's moment (?pin=noon|low|sunset|night), at the same instant update is given
  const pinOf = view.pin && SKY_STATE['../sky/state.js'] ? (await SKY_STATE['../sky/state.js']()).proofPin : null
  // the pin is set at the proof's own instant; t0 holds a storm's front where
  // the proof put it, however late the first frame comes
  const pinAt = (view.t ?? null) !== null ? view.t : worldTime()
  const pin = pinOf ? { ...pinOf(view.pin, pinAt, 'tatooine'), t0: pinAt } : undefined
  const light = load
    ? (await load()).createTatooineLight({ renderer, scene, camera, quality: view.quality, seed: 'tatooine', ...(pin ? { pin } : {}) })
    : standInLight(scene)
  light.applyAir(drawn.material, { ground: true })
  light.setGround?.(tatooineHeight)
  // the brinks, so the storms stream sand off the crests (uv 0,0 at the region's north-west corner, +x right, +z down)
  if (ground.crests && light.setCrests) {
    const c = new THREE.DataTexture(ground.crests.data, ground.crests.n, ground.crests.n, THREE.RGFormat, THREE.UnsignedByteType)
    c.minFilter = c.magFilter = THREE.LinearFilter
    c.needsUpdate = true
    light.setCrests({ texture: c, origin: [-ground.field.size / 2, -ground.field.size / 2], size: ground.field.size })
  }
  const loadLife = load && LIFE['../life/draw.js']
  const life = loadLife
    ? (await loadLife()).createLife({ scene, light, quality: view.quality, groundHeight: tatooineHeight, allowed: groundAllows })
    : null

  // the rocks, the homestead, the vaporators, the sandcrawler and the houses: where
  // Houdini placed them when its land carries an instance list (instances.js), else props.js
  const base = (import.meta.env?.BASE_URL ?? '/').replace(/\/$/, '')
  const manifest = await fetch(`${base}/models/tatooine/manifest.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}))
  const props = ground.classes
    ? createProps({ scene, light, placements: ground.instances ? readInstances(ground.instances.data, ground.instances.models).placements : placeProps(ground.share, ground.seed, 12288, ground.sites), ground, quality: view.quality, manifest, base })
    : null

  const state = { ...view, mode: view.walk ? 'walk' : 'fly', stride: 0, bob: 0 }
  const path = /[?&]path\b/.test(location.hash) && PATH['../path/walk.js'] ? (await PATH['../path/walk.js']()).createPath({ scene, camera, canvas, ground, light, quality: view.quality, state }) : null
  const keys = new Set()
  const at = [0, 0, 0, 0]
  const sampleAt = (x, z) => ground.sample(x, z)
  const place = () => {
    ground.sample(state.x, state.z, at)
    const eye = state.mode === 'walk' ? WALK.eye + state.bob : state.eye
    camera.position.set(state.x, at[0] + eye, state.z)
    const d = lookDirection(state.yaw, state.pitch)
    camera.lookAt(camera.position.x + d[0], camera.position.y + d[1], camera.position.z + d[2])
  }

  const resize = () => {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  resize()
  window.addEventListener('resize', resize)

  // F switches between walking on the ground and flying over it; walking
  // looks round with the pointer locked, as a game does
  const down = (e) => {
    keys.add(e.code)
    if (e.code === 'KeyF' && !e.repeat) {
      state.mode = state.mode === 'walk' ? 'fly' : 'walk'
      if (state.mode === 'fly') document.exitPointerLock?.()
    }
  }
  const up = (e) => keys.delete(e.code)
  let drag = null
  const press = (e) => {
    if (state.mode === 'walk') canvas.requestPointerLock?.()
    else drag = [e.clientX, e.clientY]
  }
  const move = (e) => {
    if (document.pointerLockElement === canvas) {
      state.yaw += e.movementX * 0.12
      state.pitch = Math.min(89.9, Math.max(-89.9, state.pitch - e.movementY * 0.12))
      return
    }
    if (!drag) return
    state.yaw += (e.clientX - drag[0]) * 0.15
    state.pitch = Math.min(89.9, Math.max(-89.9, state.pitch - (e.clientY - drag[1]) * 0.15))
    drag = [e.clientX, e.clientY]
  }
  const release = () => (drag = null)
  window.addEventListener('keydown', down)
  window.addEventListener('keyup', up)
  canvas.addEventListener('pointerdown', press)
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', release)

  const hook = { ready: false, frames: 0, patches: 0, view: state, get surfaces() { return surfaces } }
  // a proof's picture: a frame drawn and read back at once, before the buffer clears
  hook.snap = (type = 'image/png') => {
    place()
    hook.patches = drawn.update(camera)
    renderer.render(scene, camera)
    return canvas.toDataURL(type)
  }
  if (import.meta.env?.DEV || /[?&]proof\b/.test(location.hash)) window.__tatooine__ = hook

  let last = performance.now()
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    if (path) path.update(dt)
    else if (state.mode === 'walk') {
      const s = walk(state, keys, dt, sampleAt)
      state.x = s.x
      state.z = s.z
      state.stride = s.stride
      state.bob = s.bob
    } else if (keys.size) [state.x, state.z, state.eye] = fly(state, keys, dt)
    if (!path) place()
    const t = worldTime()
    light.update(t, dt)
    life?.update(t, dt, camera, light.state, light.heat)
    hook.patches = drawn.update(camera)
    props?.update(camera)
    renderer.render(scene, camera)
    hook.frames++
    hook.ready = hook.frames > 2
  })

  return {
    dispose() {
      renderer.setAnimationLoop(null)
      window.removeEventListener('resize', resize)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      canvas.removeEventListener('pointerdown', press)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', release)
      path?.dispose()
      life?.dispose()
      props?.dispose()
      light.dispose?.()
      drawn.dispose()
      renderer.dispose()
      if (window.__tatooine__ === hook) delete window.__tatooine__
    },
  }
}
