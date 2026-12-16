// A stand-in scene for Tatooine's light and air until the land lane's ground
// lands: a scanned hardpan pan and dunes, sandstone outcrops and the assets
// lane's homestead and vaporators (standinWorld.js) under the real sky and suns.
// Dev only (Vite serves it at /scripts/tatooine/sky/standin.html); never built.
//   ?hour=11.5  local hour (0..23)    ?moment=noon|low|sunset (the day's own key hours)
//   ?pin=noon|low|sunset|night  a proof pin: that moment on a clear day (state.js's proofPin)
//   ?t=<seconds> the shared instant    ?storm=0..1    ?kind=clear|haze|overcast    ?quality=ultra|high|mid|low
//   ?view=ground|sunset|high|tele|sky|devil|life|km|kmdown|storm|dunes|moon the camera (kmdown: 1 km up, 25° down) (moon: a long lens on ?which=0|1|2) (storm: upwind, where a haboob comes from) (km: 1 km up, over the land's far edge) (life: a long lens on the nearest ?kind_of=bantha|dewback|womp-rat|carrion-bird) (tele: a long lens on the suns, as the films shoot them)
// Hook: window.__tatooineSky__ = { ready, state, ev100 }
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { HeatShimmerShader } from '../../../src/tatooine/air/shimmer.js'
import { createLife } from '../../../src/tatooine/life/draw.js'
import { buildStandinWorld } from './standinWorld.js'
import { lifeNear } from '../../../src/tatooine/life/herds.js'
import { createTatooineLight } from '../../../src/tatooine/sky/light.js'
import { keyHours, proofPin } from '../../../src/tatooine/sky/state.js'
import { skyTime } from '../../../src/tatooine/sky/clock.js'

const q = new URLSearchParams(location.search)
const num = (k) => (q.has(k) ? Number(q.get(k)) : undefined)
const t0 = num('t') ?? Date.now() / 1000
const seed = 'tatooine'
const moments = (() => {
  const t = skyTime(t0, seed)
  const k = keyHours(t.day, t.yearFraction)
  return { noon: k.noon, low: k.lowSun, sunset: k.binarySunset }
})()
const pin = q.has('pin') ? { ...proofPin(q.get('pin'), t0, seed), t0, ...(q.has('hour') ? { hour: num('hour') } : {}) } : { hour: num('hour') ?? moments[q.get('moment')], storm: num('storm'), kind: q.get('kind') ?? undefined }
const quality = q.get('quality') ?? 'high'

// ?reversed=1: a reversed depth buffer, as the land lane's renderer has
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', reversedDepthBuffer: q.get('reversed') === '1' })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.setSize(innerWidth, innerHeight)
document.body.appendChild(renderer.domElement)

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 60000)

// the world: scanned ground, outcrops and the assets lane's homestead (standinWorld.js)
const world = buildStandinWorld({ scene, renderer, quality })
const height = world.height

const views = {
  ground: { at: [0, 1.7, 0], look: [-20, 2, -60] },
  sunset: { at: [0, 1.7, 0], look: [-40, 4, 4] },
  high: { at: [0, 120, 80], look: [0, 0, -200] },
  sky: { at: [0, 1.7, 0], look: [0, 60, -100] },
  devil: { at: [0, 1.7, 0], look: [180, 60, -523] },
  life: { at: [0, 30, 0], look: [0, 0, -100] },
  km: { at: [0, 1000, 0], look: [0, 700, -3000] },
  kmdown: { at: [0, 1000, 0], look: [0, 0, -2145] },
  dunes: { at: [120, 12, -120], look: [380, 10, -330] },
}
const v = views[q.get('view') ?? 'ground'] ?? views.ground
camera.position.set(v.at[0], height(v.at[0], v.at[2]) + v.at[1], v.at[2])
camera.lookAt(v.look[0], height(v.look[0], v.look[2]) + v.look[1], v.look[2])

const light = createTatooineLight({ renderer, scene, camera, quality, pin, seed })
light.applyAir(world.materials[0], { ground: true })
light.applyAir(world.materials[1])
world.props.then((mats) => {
  for (const m of mats) light.applyAir(m)
  hook.props = mats.length
})
light.setGround(height)
// the dunes' crests, for the sand that blows off them
light.setCrests({ origin: [-1500, -1500], size: 3000, res: 512 })
const life = createLife({ scene, light, seed, quality, groundHeight: height })

// the composer: the scene with a depth texture, the heat shimmer, then the film (tone map, sRGB)
const target = new THREE.WebGLRenderTarget(innerWidth * renderer.getPixelRatio(), innerHeight * renderer.getPixelRatio(), { type: THREE.HalfFloatType, samples: 4 })
target.depthTexture = new THREE.DepthTexture(target.width, target.height)
const composer = new EffectComposer(renderer, target)
composer.addPass(new RenderPass(scene, camera))
const shimmer = new ShaderPass(HeatShimmerShader)
shimmer.uniforms.tDepth.value = target.depthTexture
shimmer.uniforms.cameraNear.value = camera.near
shimmer.uniforms.cameraFar.value = camera.far
shimmer.uniforms.uResolution.value = [target.width, target.height]
composer.addPass(shimmer)
composer.addPass(new OutputPass())
const hook = (window.__tatooineSky__ = {
  ready: false,
  state: null,
  ev100: NaN,
  frames: 0,
  // stop drawing after the next frame, so a screenshot of a 4K page does not wait on frames being drawn
  // a named object's state, for checks: whether it draws, and its uniforms' plain values
  probe(name) {
    const o = scene.getObjectByName(name)
    if (!o) return null
    const u = o.material?.uniforms ?? {}
    const plain = Object.fromEntries(Object.entries(u).filter(([, v]) => typeof v.value === 'number' || v.value?.isVector2 || v.value?.isVector3).map(([k, v]) => [k, typeof v.value === 'number' ? v.value : v.value.toArray()]))
    return { visible: o.visible, position: o.position.toArray(), scale: o.scale.toArray(), uniforms: plain }
  },
  // one column of the sky table at an azimuth, rows bottom to top: [v, r, g, b, a] (checks)
  table(column = 0) {
    const t = light.table
    const out = new Uint16Array(4 * t.height)
    renderer.readRenderTargetPixels(t, column, 0, 1, t.height, out)
    const half = (h) => THREE.DataUtils.fromHalfFloat(h)
    return Array.from({ length: t.height }, (_, i) => [(i + 0.5) / t.height, ...Array.from(out.slice(4 * i, 4 * i + 4), half)])
  },
  hold() {
    holding = true
    return new Promise((resolve) => (held = resolve))
  },
})
let holding = false
let held = null

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight)
  composer.setSize(innerWidth, innerHeight)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
})

function aimAtSuns(state) {
  const d = state.suns[0].direction
  camera.fov = 14
  camera.updateProjectionMatrix()
  camera.lookAt(camera.position.x + d[0] * 100, camera.position.y + Math.max(d[1], 0.02) * 100 + 2, camera.position.z + d[2] * 100)
}

let last = performance.now()
const start = performance.now()
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  // a pinned hour holds still; the adaptation settles at once for a shot
  // a pinned instant runs on from the page's start, shifted by ?after= seconds (a storm arriving)
  const t = num('t') !== undefined ? t0 + (num('after') ?? 0) + (q.has('run') ? (now - start) / 1000 : 0) : Date.now() / 1000
  hook.state = light.update(t, Number.isFinite(pin.hour) ? 10 : dt)
  if (q.get('view') === 'life' && hook.frames === 0) {
    camera.position.y = height(0, 0) + 30
    // a long lens on the nearest herd
    const kind = q.get('kind_of') ?? 'bantha'
    const all = lifeNear(t, seed, [0, 0], { hour: hook.state.time.hour, shimmer: light.heat?.shimmer, storm: hook.state.weather.storm }).filter((a) => a.kind === kind)
    all.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))
    if (all[0]) {
      camera.fov = 8
      camera.updateProjectionMatrix()
      camera.lookAt(all[0].x, height(all[0].x, all[0].z) + (all[0].y ?? 1.5), all[0].z)
    }
  }
  if (q.get('view') === 'storm' && hook.frames === 0) {
    // upwind, where a haboob comes from
    const w = hook.state.weather.wind
    camera.lookAt(camera.position.x - w[0] * 100, camera.position.y + 9, camera.position.z - w[2] * 100)
  }
  if (q.get('view') === 'moon' && hook.frames === 0) {
    // a long lens on one moon: ?which=0|1|2 (Ghomrassen, Guermessa, Chenini)
    const m = hook.state.moons[num('which') ?? 0]
    camera.fov = 6
    camera.updateProjectionMatrix()
    camera.lookAt(camera.position.x + m.direction[0] * 100, camera.position.y + m.direction[1] * 100, camera.position.z + m.direction[2] * 100)
  }
  if (q.get('view') === 'tele' && hook.frames === 0) {
    aimAtSuns(hook.state)
    hook.state = light.update(t, 10)
  }
  hook.ev100 = light.ev100
  shimmer.uniforms.uStrength.value = light.heat?.shimmer ?? 0
  shimmer.uniforms.uTime.value = now / 1000
  hook.heat = light.heat
  life.update(t, Number.isFinite(pin.hour) ? 1 : dt, camera, hook.state, light.heat)
  hook.life = life.count
  composer.render()
  // ready once the frame has settled, and for the life view once its animals stand
  if (holding) {
    renderer.setAnimationLoop(null)
    held?.()
    return
  }
  if (++hook.frames > 3 && hook.props !== undefined && (q.get('view') !== 'life' || life.count > 0)) hook.ready = true
})
