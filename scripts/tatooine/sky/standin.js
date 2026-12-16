// A stand-in scene for Tatooine's light and air until the land lane's ground
// lands: rolling sand and a few rounded casters under the real sky and suns.
// Dev only (Vite serves it at /scripts/tatooine/sky/standin.html); never built.
//   ?hour=11.5  local hour (0..23)    ?moment=noon|low|sunset (the day's own key hours)
//   ?t=<seconds> the shared instant    ?storm=0..1    ?kind=clear|haze|overcast    ?quality=ultra|high|mid|low
//   ?view=ground|sunset|high|tele|sky|devil|life the camera (life: a long lens on the nearest ?kind_of=bantha|dewback|womp-rat|carrion-bird) (tele: a long lens on the suns, as the films shoot them)
// Hook: window.__tatooineSky__ = { ready, state, ev100 }
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { HeatShimmerShader } from '../../../src/tatooine/air/shimmer.js'
import { createLife } from '../../../src/tatooine/life/draw.js'
import { lifeNear } from '../../../src/tatooine/life/herds.js'
import { createTatooineLight } from '../../../src/tatooine/sky/light.js'
import { keyHours } from '../../../src/tatooine/sky/state.js'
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
const pin = { hour: num('hour') ?? moments[q.get('moment')], storm: num('storm'), kind: q.get('kind') ?? undefined }
const quality = q.get('quality') ?? 'high'

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.setSize(innerWidth, innerHeight)
document.body.appendChild(renderer.domElement)

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 60000)

// rolling sand: a few long swells and ripples, normals from the height (a stand-in only)
const height = (x, z) =>
  6 * Math.sin(x * 0.011 + Math.sin(z * 0.004) * 2) * Math.cos(z * 0.007) + 2.5 * Math.sin((x + z) * 0.03) + 0.06 * Math.sin(x * 2.1 + z * 0.4)
const geo = new THREE.PlaneGeometry(4000, 4000, 800, 800)
geo.rotateX(-Math.PI / 2)
const pos = geo.attributes.position
for (let i = 0; i < pos.count; i++) pos.setY(i, height(pos.getX(i), pos.getZ(i)))
geo.computeVertexNormals()
const sand = new THREE.MeshPhysicalMaterial({ color: new THREE.Color().setRGB(0.52, 0.4, 0.27, THREE.LinearSRGBColorSpace), roughness: 0.92, sheen: 0.3, sheenRoughness: 0.8, sheenColor: new THREE.Color(0.9, 0.75, 0.55) })
const ground = new THREE.Mesh(geo, sand)
ground.receiveShadow = true
scene.add(ground)

// casters: a rounded rock and a pole, so each sun's shadow shows
const rockMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color().setRGB(0.35, 0.24, 0.16, THREE.LinearSRGBColorSpace), roughness: 0.85 })
const rock = new THREE.Mesh(new THREE.SphereGeometry(2.2, 64, 48), rockMat)
rock.scale.set(1.4, 0.8, 1)
rock.position.set(6, height(6, -14) + 0.9, -14)
const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 4, 32), rockMat)
pole.position.set(-2, height(-2, -9) + 2, -9)
for (const m of [rock, pole]) {
  m.castShadow = true
  m.receiveShadow = true
  scene.add(m)
}

const views = {
  ground: { at: [0, 1.7, 0], look: [2, 1.2, -20] },
  sunset: { at: [0, 1.7, 0], look: [-40, 4, 4] },
  high: { at: [0, 120, 80], look: [0, 0, -200] },
  sky: { at: [0, 1.7, 0], look: [0, 60, -100] },
  devil: { at: [0, 1.7, 0], look: [180, 60, -523] },
  life: { at: [0, 30, 0], look: [0, 0, -100] },
}
const v = views[q.get('view') ?? 'ground'] ?? views.ground
camera.position.set(v.at[0], height(v.at[0], v.at[2]) + v.at[1], v.at[2])
camera.lookAt(v.look[0], height(v.look[0], v.look[2]) + v.look[1], v.look[2])

const light = createTatooineLight({ renderer, scene, camera, quality, pin, seed })
light.applyAir(sand, { ground: true })
light.applyAir(rockMat)
light.setGround(height)
const life = createLife({ scene, light, seed, quality, groundHeight: height })

// far casters, so the air between shows: a ridge of rock knolls a few kilometres off
for (let i = 0; i < 14; i++) {
  const k = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), rockMat)
  const x = -1800 + i * 260 + 90 * Math.sin(i * 7.1)
  const z = -1500 - 600 * Math.abs(Math.sin(i * 2.3))
  k.scale.set(140 + 60 * Math.sin(i), 60 + 50 * Math.abs(Math.cos(i * 1.7)), 120)
  k.position.set(x, height(x, z) - 10, z)
  k.castShadow = true
  scene.add(k)
}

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
const hook = (window.__tatooineSky__ = { ready: false, state: null, ev100: NaN, frames: 0 })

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
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  // a pinned hour holds still; the adaptation settles at once for a shot
  const t = num('t') !== undefined ? t0 : Date.now() / 1000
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
  if (++hook.frames > 3 && (q.get('view') !== 'life' || life.count > 0)) hook.ready = true
})
