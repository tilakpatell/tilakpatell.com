// Tatooine, the standalone world: its renderer, camera, ground and frame
// loop. Nothing here comes from the site's other worlds (the import fence,
// fence.test.js). It draws on three's node renderer (renderer.js) through one
// post chain (post.js: the scene, TRAA, the Houdini camera), camera-relative
// (origin.js), lit by Houdini's sky v003 (sky/nodeLight.js).

import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { groundAllows, groundWorld, loadGround } from '../land/ground.js'
import { createLiftedGround } from '../land/cliffRelief.js'
import { createGroundMesh, PATCH_CELLS } from '../land/groundMesh.js'
import { loadSurfaces } from '../land/surfaceTextures.js'
import { layersOf } from '../land/surfaces.js'
import { readInstances } from '../land/instances.js'
import { placeProps } from '../land/props.js'
import { createProps } from '../land/propsDraw.js'
import { createTatooineLight, portBase } from '../sky/nodeLight.js'
import { fly, lookDirection, walk, WALK } from './view.js'
import { createMeter, createRenderer } from './renderer.js'
import { createPost } from './post.js'
import { ORIGIN } from './origin.js'
import { createFloatingOrigin, createRapierRebaseHook, FLOATING_ORIGIN_CELL } from '../land/floatingOrigin.js'
import { createTileWorkerPool } from '../land/tileWorker.js'
import { auditGal119RtPtCoverage, createTatooineRtPt, prepareGal119Assets } from '../render/tatooineRtPt.js'
import { loadShots, shotCamera, yawPitch } from './shots.js'
import { standInGround } from './standInGround.js'
import { createPortGround } from '../land/portGround.js'
import { fitPlanetCamera } from '../land/planetView.js'
import { createLivingDesertEcology } from '../ecology/livingTownDressing.js'
import { createLivingWorldDirector } from '../ai/livingWorldDirector.js'
import { createAiHud } from '../ai/hud.js'
import { createLivePhysics } from '../physics/livePhysics.js'
import { createSpeederController } from '../vehicles/speederController.js'
import { createSpeederVisuals } from '../vehicles/speederVisuals.js'
import { combineShimmer } from '../air/shimmer.js'

const LIFE = import.meta.glob('../life/draw.js')
const PATH = import.meta.glob('../path/walk.js')

// physicsEngine & rtPtCore: handed in by pages/Tatooine.jsx so Tatooine's import fence stays 100% clean
export async function createTatooineWorld({ canvas, view, physicsEngine = null, rtPtCore = null, search = '' }) {
  const { renderer, webgpu } = await createRenderer(canvas, { forceWebGL: view.webgl })
  const maxAnisotropy = Math.min(16, renderer.capabilities?.getMaxAnisotropy?.() ?? renderer.backend?.getMaxAnisotropy?.() ?? 16)
  const deviceLimits = renderer.backend?.device?.limits ?? null

  const scene = new THREE.Scene()
  // everything the world draws hangs here, so the frame can be drawn about an origin near the camera
  const root = new THREE.Group()
  root.name = 'tatooine-root'
  scene.add(root)
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 300000)
  // the baked land; slice 1's test land if it cannot be fetched
  const ground = await loadGround(`${import.meta.env?.BASE_URL ?? '/'}tatooine/land/`).catch((e) => {
    console.warn(e.message)
    return groundWorld()
  })
  const drawn = createGroundMesh(ground, { quality: view.quality })
  // the Houdini land from the port (site-terrain) when it is exported, the baked land otherwise
  const port = await createPortGround({ renderer, quality: view.quality }).catch((e) => (console.warn('tatooine: the port ground', e), null))
  // the land lane's ground is GLSL until its TSL ground lands: a node ground in its place (standInGround.js)
  const cells = PATCH_CELLS[view.quality] ?? PATCH_CELLS.high
  if (!port && !drawn.mesh.material.isNodeMaterial) {
    drawn.mesh.material = standInGround(ground, { cells, quality: view.quality, maxAnisotropy, deviceLimits })
    drawn.mesh.customDepthMaterial = undefined
  }
  // Sync standInGround's cliff vertex lift into CPU height/normal queries so Rapier, walker, and all rocks match 1:1.
  // For static rock seating, clamp to min(lifted, base) so no rock on a distant cliff crest can hover when far vertex lift fades.
  const lifted = !port ? createLiftedGround(ground) : null
  const groundHeight = port ? (x, z) => (Number.isFinite(port.heightAt(x, z)) ? port.heightAt(x, z) : 0) : lifted.height
  const sampleAt = port ? (x, z, out) => port.sample(x, z, out) : lifted.sample
  const baseAt = [0, 0, 0, 0]
  const rockHeight = port ? groundHeight : (x, z) => Math.min(lifted.height(x, z), ground.sample(x, z, baseAt)[0])
  const groundUpdate = (cam) => (port ? (port.update(cam), port.stats.nodes) : drawn.update(cam))
  root.add(port ? port.mesh : drawn.mesh)
  // the scanned surfaces stream in after the first frames; the ground draws plain till then
  // (a proof reads which: false while they come, true, or 'missing')
  let surfaces = Boolean(port)
  if (!port && ground.classes) {
    loadSurfaces(`${import.meta.env?.BASE_URL ?? '/'}textures/tatooine/`, layersOf(ground.classes.names), view.quality)
      .then((s) => {
        drawn.setSurfaces(s)
        surfaces = true
      })
      .catch((e) => {
        surfaces = 'missing'
        console.warn(e.message)
      })
  }

  // The sky's instant is the world's, shared by every player: seconds since the
  // epoch, or a proof's own instant (?t=) running on from when the page opened.
  const opened = performance.now()
  const worldTime = () => (view.t ?? null) !== null ? view.t + (view.after ?? 0) + (performance.now() - opened) / 1000 : Date.now() / 1000

  // a Houdini shot camera (?shot=), from web-port's export; its light is the shot's unless a pin says
  const shots = view.shot ? await loadShots(portBase()) : null
  const shot = shots ? shotCamera(view.shot, shots.cameras) : null
  if (view.shot && !shot) console.warn(`tatooine: no shot camera '${view.shot}'`)
  const pinName = view.pin ?? (shot ? { morning: 'low', noon: 'noon', sunset: 'sunset' }[shot.light] : null)

  const light = createTatooineLight({ scene, root, quality: view.quality, pinName, csm: true })
  light.applyAir((port ? port.mesh : drawn.mesh).material, { ground: true })
  light.setGround(groundHeight)
  const loadLife = LIFE['../life/draw.js']
  const life = loadLife
    ? (await loadLife()).createLife({ scene: root, light, quality: view.quality, groundHeight, allowed: groundAllows })
    : null

  const state = { ...view, mode: view.walk ? 'walk' : 'fly', stride: 0, bob: 0, onShot: Boolean(shot) }
  // Prime the Houdini port tiles BEFORE placing ecology/physics so rocks seat on actual port ground rather than 0.
  if (port) await port.prime(shot ? shot.position[0] : state.x, shot ? shot.position[2] : state.z, shot?.position[1] ?? state.eye)
  // the rocks, the homestead, the vaporators, the sandcrawler and the houses: where
  // Houdini placed them when its land carries an instance list (instances.js), else props.js
  // (skipped when port ground is active: stand-in baked-land heights diverge from Houdini port elevations and cause hovering props)
  const base = (import.meta.env?.BASE_URL ?? '/').replace(/\/$/, '')
  const groundField = !port ? (drawn.mesh.material.userData.tatooine?.groundField ?? null) : null
  const [manifest, cliffKitManifest] = await Promise.all([
    !port ? fetch(`${base}/models/tatooine/manifest.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({})) : Promise.resolve({}),
    fetch(`${base}/models/tatooine/cliffs/CLIFF_KIT_MANIFEST.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ])
  const propsCenter = [shot ? shot.position[0] : state.x, shot ? shot.position[2] : state.z]
  const props = (!port && ground.classes) || cliffKitManifest
    ? createProps({
      scene: root, light,
      placements: !port && ground.classes
        ? (ground.instances ? readInstances(ground.instances.data, ground.instances.models).placements : placeProps(ground.share, ground.seed, 12288, ground.sites))
        : [],
      ground: port ?? ground, heightFn: rockHeight, quality: view.quality, manifest, base, maxAnisotropy, groundField, cliffKitManifest, center: propsCenter,
    })
    : null
  const fixedAssetBase = import.meta.env?.VITE_TATOOINE_FIXED_BASE
  const fixedLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const ecology = createLivingDesertEcology({
    heightFn: groundHeight, seed: ground.seed ?? 1977,
    // out to the mesas round the town, so their faces stand out and their feet carry talus
    bounds: 640,
    // (Ultra and High keep the sand tails and the cliffs' kitbash as well as the washes' cobbles)
    maxRocks: view.quality === 'low' ? 1400 : view.quality === 'mid' ? 3600 : 5200,
    loader: fixedLoader, fixedAssetBase,
    preferLocal: !fixedAssetBase,
    basePrefix: base,
    textureBase: `${base}/textures/tatooine/`,
    textureQuality: view.quality === 'ultra' ? '4k' : view.quality === 'high' ? '2k' : '1k',
    showSilhouettes: false,
    groundField,
    maxAnisotropy,
  })
  root.add(ecology.group)
  // the ground wears the ecology's scans once they come: the rocks' sandstone on its cliffs, sand and flats on its floor
  if (!port) {
    ecology.texturesReady.then((sets) => {
      const old = drawn.mesh.material
      if (!sets || !old.userData.tatooine) return
      drawn.mesh.material = standInGround(ground, {
        cells, sets, quality: view.quality, maxAnisotropy, deviceLimits, sharedHeights: groundField?.heights ?? null,
      })
      light.applyAir(drawn.mesh.material, { ground: true })
      old.userData.tatooine.dispose({ keepHeights: true })
      old.dispose()
    })
  }
  const ai = createLivingWorldDirector({
    seed: ground.seed ?? 1977,
    fixedAssets: fixedAssetBase ? { base: fixedAssetBase } : {},
  })
  // the AI on the screen: the lock-on, the subtitle, Wanted and the witnesses' eyes (ai/hud.js)
  const aiHud = createAiHud({ parent: document.body, ai })
  // the ground's friction and give, the wind over the land, bodies that tumble, sand ribbons and cloth (physics/)
  const physics = createLivePhysics({
    root, ground, groundHeight, sampleAt, ecology, seed: ground.seed ?? 1977,
    quality: view.quality, engine: physicsEngine, showOverlay: /[?&]physics\b/.test(location.hash),
  })

  const post = createPost(renderer, scene, camera, { temporal: webgpu, film: view.film, quality: view.quality })
  const meter = createMeter(renderer, webgpu)

  // Wave-3 open-world stack: 4096 m floating-origin rebasing, off-thread .t3tile v4 Zstd worker pool,
  // and 3-tier Hybrid-RT / Path-Tracing controller (injected Wave-1 core keeps fence.test.js 100% clean).
  const floatingOrigin = createFloatingOrigin({
    cellSize: FLOATING_ORIGIN_CELL,
    hysteresis: 0.25,
    initialWorld: [state.x, state.eye ?? 0, state.z],
    uniformNode: ORIGIN,
  })
  const tileWorker = createTileWorkerPool({ concurrency: 2 })
  const rtPtSearch = search || (typeof location !== 'undefined' ? (location.search || location.hash) : '')
  const rtPt = createTatooineRtPt({
    renderer,
    scene,
    camera,
    core: rtPtCore ?? {},
    search: rtPtSearch,
    quality: view.quality,
    skyState: light.state,
    // Calibrate Tier-3 AgX Punchy output (+1.25 EV) to match Tier-1 Houdini filmNode.js daylight brightness
    exposure: 1.25,
    enableHybridReflections: /[?&]rt_refl=1\b/.test(rtPtSearch),
    onYield: () => post.resetHistory(),
  })
  const rapierRebase = createRapierRebaseHook({})
  floatingOrigin.registerHook('rapier', rapierRebase)
  floatingOrigin.registerHook('postAndRtPt', (ev) => {
    post.resetHistory()
    rtPt.notifyOriginRebase(ev.delta)
  })
  const rtPtReady = rtPt.init().catch((e) => {
    console.warn('tatooine: rtPt init', e)
    return rtPt.getState()
  })
  // Once living landmarks, herds, Cantina interior & cast settle, prepare all gal_119 assets for RT/PT
  const lifeReadyPromise = (typeof window !== 'undefined' && window.__tatooineLife__?.readyPromise) || life?.readyPromise || true
  const gal119Prepared = Promise.resolve(lifeReadyPromise)
    .then(async () => {
      await rtPtReady
      const prep = prepareGal119Assets(root, { webgpuParity: rtPtCore?.webgpuParity ?? null, maxAnisotropy })
      rtPt.syncEmitters(light.state)
      return prep
    })
    .catch(() => null)

  if (shot) {
    const { yaw, pitch } = yawPitch(shot.forward)
    Object.assign(state, { x: shot.position[0], z: shot.position[2], yaw, pitch, eye: Math.max(0.3, shot.position[1] - groundHeight(shot.position[0], shot.position[2])) })
  }
  const sampleTerrain = (x, z, out) => (port ?? ground).sample(x, z, out)
  const speeder = createSpeederController({
    physicsWorld: physics.world,
    sampleGround: sampleTerrain,
    surfaceAt: (x, z) => physics.world.telemetry(x, z).surface.id,
    windAt: physics.field.at,
    initial: { x: state.x + 8, z: state.z + 4, yaw: state.yaw },
  })
  const speederVis = createSpeederVisuals({
    root,
    heightFn: groundHeight,
    windAt: physics.field.at,
    loader: fixedLoader,
    fixedAssetBase,
    quality: view.quality,
    exposure: light.exposure,
  })
  if (/[?&]speeder=1\b/.test(location.hash)) speeder.mount(state)
  const path = /[?&]path\b/.test(location.hash) && PATH['../path/walk.js']
    ? (await PATH['../path/walk.js']()).createPath({ scene: root, camera, canvas, ground: port ?? ground, light, quality: view.quality, state })
    : null
  const keys = new Set()
  const at = [0, 0, 0, 0]
  const flatGround = (x, z, out = [0, 0, 0, 0]) => ((out[0] = 0), (out[1] = 0), (out[2] = 1), (out[3] = 0), out)
  const place = () => {
    if (state.onShot) {
      // the shot's own camera, exactly: its position, its up and its lens
      camera.position.fromArray(shot.position)
      camera.up.fromArray(shot.up)
      camera.lookAt(camera.position.x + shot.forward[0], camera.position.y + shot.forward[1], camera.position.z + shot.forward[2])
      if (camera.fov !== shot.vfovDeg) {
        camera.fov = shot.vfovDeg
        camera.updateProjectionMatrix()
      }
      return
    }
    camera.up.set(0, 1, 0)
    sampleAt(state.x, state.z, at)
    const eye = state.mode === 'walk' ? WALK.eye + state.bob + (state.lift ?? 0) : state.eye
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

  // F switches between walking on the ground and flying over it; B boards or
  // dismounts the hover-speeder without breaking walk or flight.
  const down = (e) => {
    keys.add(e.code)
    state.onShot = false
    rtPt.notifyInput()
    if (e.code === 'KeyB' && !e.repeat) {
      speeder.toggleMount(state)
      if (state.mode !== 'speeder') {
        camera.fov = 50
        camera.updateProjectionMatrix()
      }
      return
    }
    if (e.code === 'KeyF' && !e.repeat) {
      if (state.mode === 'speeder') {
        speeder.dismount(state, 'fly')
        camera.fov = 50
        camera.updateProjectionMatrix()
        document.exitPointerLock?.()
        return
      }
      state.mode = state.mode === 'walk' ? 'fly' : 'walk'
      if (state.mode === 'fly') document.exitPointerLock?.()
    }
  }
  const up = (e) => keys.delete(e.code)
  let drag = null
  const press = (e) => {
    state.onShot = false
    rtPt.notifyInput()
    if (state.mode === 'walk') canvas.requestPointerLock?.()
    else drag = [e.clientX, e.clientY]
  }
  const move = (e) => {
    if (document.pointerLockElement === canvas) {
      rtPt.notifyInput()
      state.yaw += e.movementX * 0.12
      state.pitch = Math.min(89.9, Math.max(-89.9, state.pitch - e.movementY * 0.12))
      return
    }
    if (!drag) return
    rtPt.notifyInput()
    if (state.mode === 'speeder') {
      speeder.addOrbit((e.clientX - drag[0]) * 0.18, -(e.clientY - drag[1]) * 0.14)
      drag = [e.clientX, e.clientY]
      return
    }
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

  const draw = () => {
    floatingOrigin.update(camera.position)
    floatingOrigin.withRebasedFrame(root, camera, () => {
      rtPt.renderFrame({
        width: canvas.width || window.innerWidth,
        height: canvas.height || window.innerHeight,
        nowMs: performance.now(),
        rasterFallback: post.render,
      })
    })
  }

  const hook = {
    ready: false,
    frames: 0,
    patches: 0,
    view: state,
    webgpu,
    shot: shot ? view.shot : null,
    shotsFrom: shots?.from ?? null,
    temporal: post.temporal,
    ao: post.ao,
    get surfaces() {
      return surfaces
    },
    get dome() {
      return light.dome
    },
    get air() {
      return light.air
    },
    get daylight() {
      return light.daylight
    },
    get fps() {
      return meter.fps
    },
    get frameMs() {
      return meter.frameMs
    },
    get gpuMs() {
      return meter.gpuMs
    },
    get ground() {
      return port ? { ...port.stats } : null
    },
    get tier() {
      return {
        quality: view.quality,
        patchCells: cells,
        maxAnisotropy,
        groundLayers: drawn.mesh.material.userData?.tatooine?.layerStats ?? null,
      }
    },
    ecology,
    ai,
    aiHud,
    physics: physics.hook,
    speeder: {
      state: speeder.state,
      config: speeder.config,
      mount: () => speeder.mount(state),
      dismount: (targetMode = 'walk') => {
        speeder.dismount(state, targetMode)
        camera.fov = 50
        camera.updateProjectionMatrix()
      },
      place: speeder.place,
      drive: speeder.setScriptedInput,
    },
    weather: {
      set: (next) => light.setWeatherOverride(next),
      clear: () => light.clearWeatherOverride(),
      state: () => light.state,
      daylight: () => light.daylight,
    },
    vorticles: light.vorticles,
    sampleWindAndVorticles: light.sampleWindAndVorticles,
    floatingOrigin: {
      getState: () => floatingOrigin.getState(),
      update: (pos) => floatingOrigin.update(pos),
      setOrigin: (pos) => floatingOrigin.setOrigin(pos),
      physicsOrigin: () => [...rapierRebase.physicsOrigin],
    },
    tileWorker: {
      get mode() { return tileWorker.mode },
      getStats: () => tileWorker.getStats(),
      decode: (buf, opts) => tileWorker.decode(buf, opts),
      fetchAndDecode: (u, opts) => tileWorker.fetchAndDecode(u, opts),
    },
    rtPt: {
      ready: rtPtReady,
      gal119Prepared,
      getState: () => rtPt.getState(),
      setMode: (m) => rtPt.setMode(m),
      setExposure: (ev) => rtPt.setExposure(ev),
      syncEmitters: (sky) => rtPt.syncEmitters(sky ?? light.state),
      prepareGal119: () => prepareGal119Assets(root, { webgpuParity: rtPtCore?.webgpuParity ?? null, maxAnisotropy }),
      auditGal119: () => auditGal119RtPtCoverage(root, { skyState: light.state }),
    },
    setView(next = {}) {
      if (Number.isFinite(next.x)) state.x = next.x
      if (Number.isFinite(next.z)) state.z = next.z
      if (Number.isFinite(next.eye)) state.eye = next.eye
      if (Number.isFinite(next.yaw)) state.yaw = next.yaw
      if (Number.isFinite(next.pitch)) state.pitch = next.pitch
      if (typeof next.mode === 'string') state.mode = next.mode
      state.onShot = false
      place()
      rtPt.notifyInput()
      post.resetHistory()
    },
  }
  // a proof's picture: a frame drawn and read back at once, before the buffer clears
  hook.snap = (type = 'image/png') => {
    if (state.mode === 'speeder') speeder.applyCamera(camera)
    else place()
    hook.patches = groundUpdate(camera)
    props?.update(camera)
    draw()
    return canvas.toDataURL(type)
  }
  if (import.meta.env?.DEV || /[?&]proof\b/.test(location.hash)) window.__tatooine__ = hook

  let last = performance.now()
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    if (path) path.update(dt)
    else if (state.mode === 'speeder' && !state.onShot) {
      speeder.update(dt, keys, state)
      speeder.applyCamera(camera)
    } else if (state.mode === 'walk' && !state.onShot) {
      // the legs' intent on flat ground (view.js), then the ground's own say (physics/: grip, sink, repose, a jump, rocks)
      const s = walk(state, keys, dt, flatGround)
      const p = physics.walk(state, s, keys, dt)
      state.x = p.x
      state.z = p.z
      state.lift = p.lift
      state.stride = s.stride
      state.bob = p.grounded ? s.bob : 0
      speeder.update(dt, null, null)
    } else {
      if (keys.size) [state.x, state.z, state.eye] = fly(state, keys, dt)
      speeder.update(dt, null, null)
    }
    if (!path && state.mode !== 'speeder') place()
    if (port) fitPlanetCamera(camera, state.onShot ? shot : null)
    const t = worldTime()
    if (speeder.state.speed > 4) {
      const sy = (speeder.state.yaw * Math.PI) / 180
      light.vorticles.push({
        kind: 'speeder',
        x: speeder.state.x - Math.sin(sy) * 2.2,
        y: speeder.state.y,
        z: speeder.state.z + Math.cos(sy) * 2.2,
        vx: -speeder.state.v[0] * 0.35,
        vy: 1.2 + speeder.state.boost * 1.4,
        vz: -speeder.state.v[1] * 0.35,
        radius: 4.5 + speeder.state.boost * 2.5,
        height: 5.5,
        spin: (speeder.state.steer || 0.3) * 4.5,
        strength: Math.min(1.5, speeder.state.wakeIntensity * 0.7),
        ttl: 1.2,
      })
    }
    light.update(t, dt, camera, physics.field)
    post.shimmer.value = combineShimmer(light.shimmer ?? 0, speeder.state.mounted ? speeder.state.heatShimmer : 0, light.state.weather?.storm ?? 0)
    speederVis.update(speeder.state, dt, t, camera, light.state)
    life?.update(t, dt, camera, light.state, light.heat)
    const dir = lookDirection(state.yaw, state.pitch)
    physics.update(t, dt, camera, state, keys, dir)
    const weather = { ...(light.state ?? {}), groundHeight, haboobIntensity: Math.max(physics.haboob, light.state.weather?.storm ?? 0) }
    ecology.update(t, dt, camera, weather)
    const sunDir = light.state?.suns?.[0]?.direction ?? null
    drawn.mesh.material.userData.tatooine?.tick(t, Math.max(6, physics.windSpeed), sunDir, camera.position)
    const told = ai.update(t, dt, aiHud.player([camera.position.x, camera.position.y, camera.position.z], dir), weather)
    const felt = aiHud.step(told, dt, camera.position)
    for (const o of felt.onsets) ecology.burst(o.at)
    hook.patches = groundUpdate(camera)
    props?.update(camera)
    camera.position.x += felt.shake[0]
    camera.position.y += felt.shake[1]
    camera.position.z += felt.shake[2]
    draw()
    aiHud.paint(camera)
    meter.frame(now)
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
      rtPt.dispose()
      tileWorker.dispose()
      floatingOrigin.dispose()
      path?.dispose()
      speederVis.dispose()
      aiHud.dispose()
      physics.dispose()
      ecology.dispose()
      life?.dispose()
      props?.dispose()
      light.dispose()
      port?.dispose()
      drawn.mesh.material.userData.tatooine?.dispose()
      drawn.dispose()
      post.dispose()
      renderer.dispose()
      if (window.__tatooine__ === hook) delete window.__tatooine__
    },
  }
}
