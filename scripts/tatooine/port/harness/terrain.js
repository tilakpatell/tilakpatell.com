// Dev only: the ground on three's node renderer, before site-light's renderer lands (the contract).
// Vite serves it at /scripts/tatooine/port/harness/terrain.html; nothing here is built.
//
//   ?port=<base of web/>           default VITE_TATOOINE_PORT or http://localhost:5178
//   ?land=<url of a land export>   default the manifest's land part
//   ?light=<url of its light>      default the manifest's land-light part
//   ?planet=<url of planet/map/vNNN>
//   ?shot=<camera name>|orbit      a camera of the cameras part (web/cameras), or x,y,z,yaw,pitch
//   ?q=ultra|high|mid|low  ?sun=az,el (degrees)  ?w=&h= (the canvas, for shots)  ?webgl (force WebGL 2)
//
// window.__terrain__: { ready, stats, gpuMs, fps, snap() → PNG data URL, heightAt(x, z), camera }

import { DirectionalLight, HemisphereLight, ImageBitmapLoader, PerspectiveCamera, Scene, Texture, Color, ACESFilmicToneMapping, Vector3 } from 'three'
import { WebGPURenderer } from 'three/webgpu'
import { createTileStore } from '../../../../src/tatooine/land/tileStore.js'
import { landIndex } from '../../../../src/tatooine/land/tiles.js'
import { planetSource } from '../../../../src/tatooine/land/planetTiles.js'
import { createTerrain } from '../../../../src/tatooine/land/terrain.js'
import { landMasks } from '../../../../src/tatooine/land/masks.js'

const q = new URLSearchParams(location.search)
const base = (q.get('port') ?? import.meta.env?.VITE_TATOOINE_PORT ?? 'http://localhost:5178').replace(/\/+$/, '')
const hud = document.getElementById('hud')

async function get(url, kind = 'json') {
  const r = await fetch(url)
  if (!r.ok) {
    if (r.status === 404) return null
    throw new Error(`${url}: ${r.status}`)
  }
  return kind === 'json' ? r.json() : kind === 'blob' ? r.blob() : r.arrayBuffer()
}

async function main() {
  const man = (await get(`${base}/manifest.json`).catch(() => null)) ?? { parts: {} }
  const partUrl = (name) => (man.parts[name] ? `${base}/${man.parts[name].path}` : null)
  const landUrl = q.get('land') ?? partUrl('land')
  const lightUrl = q.get('light') ?? partUrl('land-light')
  const planetUrl = q.get('planet') ?? partUrl('planet')
  const landMan = landUrl ? await get(`${landUrl}/manifest.json`) : null
  const index = landMan ? landIndex(landMan) : null
  const planetMeta = planetUrl ? await get(`${planetUrl}/meta.json`) : null
  const planet = planetMeta ? planetSource({ meta: planetMeta, fetchBytes: (p) => get(`${planetUrl}/${p}`, 'bytes') }) : null

  const lightBytes = async (file) => {
    if (!lightUrl) return null
    const blob = await get(`${lightUrl}/${file}`, 'blob')
    return blob ? createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) : null
  }
  const store = createTileStore({ index, landBytes: (f) => get(`${landUrl}/${f}`, 'bytes'), lightBytes, planet })

  // the masks' mosaics
  let masks = null
  if (landMan?.mask_mosaics) {
    const loader = new ImageBitmapLoader().setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'none' })
    const textures = {}
    await Promise.all(
      Object.keys(landMan.mask_mosaics).flatMap((place) =>
        Object.keys(landMan.masks).map(
          (set) =>
            new Promise((res) =>
              loader.load(`${landUrl}/m/${place}_${set}.png`, (bmp) => {
                textures[`${place}_${set}`] = new Texture(bmp)
                res()
              }, undefined, () => res()),
            ),
        ),
      ),
    )
    masks = landMasks({ manifest: landMan, textures })
  }

  const canvas = document.getElementById('c')
  const W = Number(q.get('w') ?? innerWidth), H = Number(q.get('h') ?? innerHeight)
  const renderer = new WebGPURenderer({ canvas, antialias: true, forceWebGL: q.has('webgl'), reversedDepthBuffer: true, trackTimestamp: true })
  renderer.setPixelRatio(q.has('w') ? 1 : devicePixelRatio)
  renderer.setSize(W, H, !q.has('w'))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = Number(q.get('ev') ?? 1)
  await renderer.init()

  const scene = new Scene()
  scene.background = new Color(0.55, 0.66, 0.8)
  const camera = new PerspectiveCamera(50, W / H, 0.05, 4e7)
  const [az, el] = (q.get('sun') ?? '120,35').split(',').map((v) => (Number(v) * Math.PI) / 180)
  const sun = new DirectionalLight(0xfff3e0, 3.2)
  sun.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el))
  scene.add(sun, new HemisphereLight(0xa8c4e8, 0x8a6a4a, 0.9))

  const terrain = createTerrain({ renderer, store, quality: q.get('q') ?? 'ultra', masks })
  scene.add(terrain.mesh)

  // the camera: a shot of the cameras part, x,y,z,yaw,pitch, or orbit
  const shot = q.get('shot') ?? 'canyon_walk'
  let cams = null
  if (man.parts.cameras) cams = await get(`${base}/${man.parts.cameras.path}/cameras.json`)
  const c = cams?.cameras?.[shot]
  if (c) {
    camera.position.fromArray(c.position)
    camera.up.fromArray(c.up)
    camera.lookAt(new Vector3().fromArray(c.position).add(new Vector3().fromArray(c.forward)))
    camera.fov = c.vfovDeg
  } else if (shot === 'orbit') {
    camera.position.set(0, 2.5e6, 2.5e6)
    camera.lookAt(0, 0, 0)
    camera.fov = 40
  } else {
    const [x, y, z, yaw = 0, pitch = 0] = shot.split(',').map(Number)
    camera.position.set(x, y, z)
    camera.rotation.set((pitch * Math.PI) / 180, (yaw * Math.PI) / 180, 0, 'YXZ')
  }
  camera.updateProjectionMatrix()

  // flight: drag to look, WASD, R/F up and down, shift ×10
  const keys = new Set()
  addEventListener('keydown', (e) => keys.add(e.key.toLowerCase()))
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()))
  let drag = null
  canvas.addEventListener('pointerdown', (e) => (drag = [e.clientX, e.clientY]))
  addEventListener('pointerup', () => (drag = null))
  addEventListener('pointermove', (e) => {
    if (!drag) return
    camera.rotation.order = 'YXZ'
    camera.rotation.y -= (e.clientX - drag[0]) * 0.003
    camera.rotation.x -= (e.clientY - drag[1]) * 0.003
    drag = [e.clientX, e.clientY]
  })

  const api = { ready: false, stats: terrain.stats, gpuMs: 0, fps: 0, camera, heightAt: terrain.heightAt, frames: 0 }
  window.__terrain__ = api
  let last = performance.now(), calm = 0
  api.snap = async () => {
    terrain.update(camera)
    await renderer.renderAsync(scene, camera)
    return canvas.toDataURL('image/png')
  }
  renderer.setAnimationLoop(async () => {
    const now = performance.now()
    const dt = Math.min(0.1, (now - last) / 1000)
    api.fps = api.fps * 0.9 + (1 / Math.max(dt, 1e-3)) * 0.1
    last = now
    const speed = (keys.has('shift') ? 10 : 1) * Math.max(5, Math.abs(camera.position.y - (terrain.heightAt(camera.position.x, camera.position.z) || 0)))
    const f = new Vector3(), r = new Vector3()
    camera.getWorldDirection(f)
    r.crossVectors(f, camera.up).normalize()
    if (keys.has('w')) camera.position.addScaledVector(f, speed * dt)
    if (keys.has('s')) camera.position.addScaledVector(f, -speed * dt)
    if (keys.has('d')) camera.position.addScaledVector(r, speed * dt)
    if (keys.has('a')) camera.position.addScaledVector(r, -speed * dt)
    if (keys.has('r')) camera.position.y += speed * dt
    if (keys.has('f')) camera.position.y -= speed * dt
    terrain.update(camera)
    renderer.render(scene, camera)
    api.frames++
    if (renderer.backend.trackTimestamp && api.frames % 10 === 0) {
      renderer.resolveTimestampsAsync().then(() => (api.gpuMs = renderer.info.render.timestamp ?? api.gpuMs))
    }
    const s = terrain.stats
    calm = s.waiting === 0 && s.loading === 0 && s.uploads === 0 ? calm + 1 : 0
    api.ready = calm > 5
    hud.textContent = `${renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2'}  ${api.fps.toFixed(0)} fps  gpu ${Number(api.gpuMs).toFixed(2)} ms
nodes ${s.nodes}  tris ${(s.triangles / 1e6).toFixed(2)} M  tiles ${s.tiles}  layers ${s.layers}  waiting ${s.waiting}  loading ${s.loading}
eye ${camera.position.toArray().map((v) => v.toFixed(1)).join(', ')}  ground ${terrain.heightAt(camera.position.x, camera.position.z)?.toFixed?.(2)}`
  })
}

main().catch((e) => {
  hud.textContent = String(e?.stack ?? e)
  console.error(e)
})
