// The materials harness (dev only): the site's ground material on a patch of
// Houdini's land, through a Houdini shot camera, under the morning's two suns,
// on three's node renderer, until site-terrain's tiles and site-light's
// renderer land. Open in the dev server:
//
//   /scripts/tatooine/port/harness/materials.html?shot=ground&q=ultra[&view=albedo|rock][&w=1920&h=1080][&ev=1.1e-4]
//      [&base=http://localhost:5178/surfaces/v001]
//
// window.__harness__ = { ready, frames, error, info } for the shot script.

import * as THREE from 'three'
import { MeshBasicNodeMaterial, WebGPURenderer } from 'three/webgpu'
import { cross, dFdx, dFdy, dot, float, normalWorld, normalize, positionWorld, select, vec4 } from 'three/tsl'
import { groundMaterial } from '../../../../src/tatooine/materials/ground.js'
import { loadGroundAssets, loadWearGrids } from '../../../../src/tatooine/materials/groundAssets.js'
import { gridMasks, loadMaskTexture } from '../../../../src/tatooine/materials/masks.js'

const q = new URLSearchParams(location.search)
const base = (q.get('base') ?? 'http://localhost:5178/surfaces/v001').replace(/\/+$/, '')
const shot = q.get('shot') ?? 'ground'
const quality = q.get('q') ?? 'ultra'
const view = q.get('view') ?? 'lit'
const W = Number(q.get('w') ?? innerWidth)
const H = Number(q.get('h') ?? innerHeight)
const top = q.get('top')
// ?patch=street: Mos Eisley's street (street_patch.py) in place of the canyon mouth's land
const hdir = q.get('patch') === 'street' ? 'harness-street' : 'harness'
const hook = (window.__harness__ = { ready: false, frames: 0, error: null, info: {} })
const info = document.getElementById('info')
const say = (s) => (info.textContent = s)

async function main() {
  const renderer = new WebGPURenderer({ antialias: true })
  renderer.setPixelRatio(1)
  renderer.setSize(W, H)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = Number(q.get('ev') ?? 1.1e-4)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  document.body.appendChild(renderer.domElement)
  await renderer.init()
  hook.info.backend = renderer.backend.isWebGPUBackend ? 'webgpu' : 'webgl2'

  say('loading the patch')
  const patch = await (await fetch(`${base}/${hdir}/patch.json`)).json()
  const heights = new Float32Array(await (await fetch(`${base}/${hdir}/height.bin`)).arrayBuffer())
  const f = patch.frame
  const n = f.texels

  say('loading the surfaces')
  const t0 = performance.now()
  const assets = await loadGroundAssets({ renderer, base, quality })
  hook.info.loadMs = Math.round(performance.now() - t0)
  const landTex = {}
  for (const key of Object.keys(patch.channels)) landTex[key] = await loadMaskTexture(`${base}/${hdir}/${key}.png`)
  const wearGrids = await loadWearGrids(base, { near: assets.wearGrids.near ?? assets.wearGrids.mouth })

  // the patch as one mesh in the stage frame, normals from the heights
  const stride = Number(q.get('stride') ?? (top ? 1 : quality === 'low' ? 4 : quality === 'mid' ? 2 : 1))
  const m = Math.floor((n - 1) / stride) + 1
  const pos = new Float32Array(m * m * 3)
  const nor = new Float32Array(m * m * 3)
  const hAt = (i, j) => heights[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))]
  for (let jj = 0; jj < m; jj++) {
    for (let ii = 0; ii < m; ii++) {
      const i = ii * stride, j = jj * stride, k = (jj * m + ii) * 3
      pos[k] = f.x0 + i * f.step
      pos[k + 1] = hAt(i, j)
      pos[k + 2] = -(f.north1 - j * f.step)
      // x east, z = -north = row direction south
      const dx = (hAt(i + 1, j) - hAt(i - 1, j)) / (2 * f.step)
      const dz = (hAt(i, j + 1) - hAt(i, j - 1)) / (2 * f.step)
      const l = Math.hypot(dx, 1, dz)
      nor[k] = -dx / l
      nor[k + 1] = 1 / l
      nor[k + 2] = -dz / l
    }
  }
  const idx = new Uint32Array((m - 1) * (m - 1) * 6)
  let p = 0
  for (let j = 0; j < m - 1; j++) {
    for (let i = 0; i < m - 1; i++) {
      const a = j * m + i, b = a + 1, c = a + m, d = c + 1
      idx.set([a, c, b, b, c, d], p)
      p += 6
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  geo.setIndex(new THREE.BufferAttribute(idx, 1))
  geo.computeBoundingSphere()

  const land = gridMasks({ textures: landTex, channels: patch.channels, frame: f }, positionWorld.x, positionWorld.z)
  const wear = gridMasks(wearGrids.near, positionWorld.x, positionWorld.z)
  const masks = { ...land.masks, ...wear.masks }
  // the triangle's own normal, turned to the side the vertex normal faces
  const fn0 = normalize(cross(dFdx(positionWorld), dFdy(positionWorld)))
  const faceNormal = select(dot(fn0, normalWorld).lessThan(0), fn0.negate(), fn0)
  // straight down from far off, the material is told the ground is 5 m away: the look a walker sees
  const ground = groundMaterial({ positionWorld, normalWorld, faceNormal, masks, distance: top ? float(5) : undefined })
  let material = ground
  if (view === 'albedo') {
    material = new MeshBasicNodeMaterial()
    material.colorNode = vec4(ground.userData.albedoNode, 1)
  } else if (view === 'flat') {
    material = new MeshBasicNodeMaterial()
    material.colorNode = vec4(normalWorld.mul(0.5).add(0.5), 1)
  } else if (view.startsWith('mask:')) {
    const [a, b, c] = view.slice(5).split(',').map((k) => masks[k] ?? vec4(0).x)
    material = new MeshBasicNodeMaterial()
    material.colorNode = vec4(a, b ?? a, c ?? a, 1)
  } else if (view === 'rock') {
    material = new MeshBasicNodeMaterial()
    material.colorNode = vec4(ground.userData.rockNode, ground.userData.rockNode, ground.userData.rockNode, 1)
  }
  const mesh = new THREE.Mesh(geo, material)
  mesh.receiveShadow = mesh.castShadow = true
  const scene = new THREE.Scene()
  scene.add(mesh)

  // the shot camera
  const cam = patch.cameras[shot]
  const camera = new THREE.PerspectiveCamera((2 * Math.atan(cam.verticalAperture / 2 / cam.focalLength) * 180) / Math.PI, W / H, 0.05, 20000)
  camera.matrixAutoUpdate = false
  camera.matrix.fromArray(cam.matrix)
  camera.matrix.decompose(camera.position, camera.quaternion, camera.scale)
  camera.matrixWorld.copy(camera.matrix)
  camera.matrixWorldInverse.copy(camera.matrix).invert()
  // ?top=<shot>: the camera straight down over that shot's close patch (binding.json's patches), north up, for albedo parity
  let view3 = camera
  if (top) {
    const binding = await (await fetch(`${base}/binding/binding.json`)).json()
    const p = binding.patches.find((x) => x.shot === top)
    if (!p) throw new Error(`no close patch ${top}`)
    const s = p.sizeM
    const ortho = new THREE.OrthographicCamera(-s / 2, s / 2, s / 2, -s / 2, 1, 5000)
    const cx = p.eastM + s / 2
    const cz = -(p.northM + s / 2)
    ortho.position.set(cx, 2000, cz)
    ortho.up.set(0, 0, -1)
    ortho.lookAt(cx, 0, cz)
    ortho.updateMatrixWorld(true)
    view3 = ortho
    hook.info.top = p
  }
  // a stand-in sky behind the land
  const sky = patch.skyOnLevelRgbLux
  scene.background = new THREE.Color(sky[0], sky[1], sky[2]).multiplyScalar(1 / Math.PI)

  // the two suns and the sky (site-light's in the end; here a directional each and a hemisphere)
  const target = new THREE.Vector3(camera.position.x, camera.position.y - 2, camera.position.z).add(new THREE.Vector3(0, 0, -40).applyQuaternion(camera.quaternion))
  for (const [k, sun] of patch.suns.entries()) {
    const [r, g, b] = sun.rgbLux
    const L = new THREE.DirectionalLight(new THREE.Color(r, g, b).multiplyScalar(1 / Math.max(r, g, b)), Math.max(r, g, b))
    L.position.copy(target).add(new THREE.Vector3(...sun.direction).multiplyScalar(400))
    L.target.position.copy(target)
    if (k === 0) {
      L.castShadow = true
      L.shadow.mapSize.set(4096, 4096)
      const s = 90
      Object.assign(L.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 1200 })
      L.shadow.bias = -0.0002
      L.shadow.normalBias = 0.02
    }
    scene.add(L, L.target)
  }
  const hemi = new THREE.HemisphereLight(new THREE.Color(sky[0], sky[1], sky[2]).multiplyScalar(1 / Math.max(...sky)), new THREE.Color(0.5, 0.37, 0.24), Math.max(...sky))
  scene.add(hemi)

  say(`${shot} ${quality} ${view} ${hook.info.backend} loading ${hook.info.loadMs} ms`)
  const frame = async () => {
    renderer.render(scene, view3)
    hook.frames++
    if (hook.frames === 3) hook.ready = true
    if (hook.frames < 600) requestAnimationFrame(frame)
  }
  // a frame read back in the task that drew it (a WebGPU canvas is cleared once presented)
  // (headless Chromium hands back a black canvas: the frame is drawn into a
  // half-float target and tone-mapped here, three's ACES and sRGB, for lit views)
  hook.snap = async () => {
    const rt = new THREE.RenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 })
    renderer.setRenderTarget(rt)
    renderer.render(scene, view3)
    const px = await renderer.readRenderTargetPixelsAsync(rt, 0, 0, W, H)
    renderer.setRenderTarget(null)
    rt.dispose()
    const lit = view === 'lit'
    const e = renderer.toneMappingExposure / 0.6
    const fit = (v) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081)
    const enc = (c) => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055))
    const img = new ImageData(W, H)
    for (let k = 0; k < W * H; k++) {
      let r = THREE.DataUtils.fromHalfFloat(px[k * 4])
      let g = THREE.DataUtils.fromHalfFloat(px[k * 4 + 1])
      let b = THREE.DataUtils.fromHalfFloat(px[k * 4 + 2])
      if (lit) {
        ;[r, g, b] = [r * e, g * e, b * e]
        const ir = fit(0.59719 * r + 0.35458 * g + 0.04823 * b)
        const ig = fit(0.076 * r + 0.90834 * g + 0.01566 * b)
        const ib = fit(0.0284 * r + 0.13383 * g + 0.83777 * b)
        r = 1.60475 * ir - 0.53108 * ig - 0.07367 * ib
        g = -0.10208 * ir + 1.10813 * ig - 0.00605 * ib
        b = -0.00327 * ir - 0.07276 * ig + 1.07602 * ib
      }
      img.data[k * 4] = enc(Math.min(1, Math.max(0, r)))
      img.data[k * 4 + 1] = enc(Math.min(1, Math.max(0, g)))
      img.data[k * 4 + 2] = enc(Math.min(1, Math.max(0, b)))
      img.data[k * 4 + 3] = 255
    }
    const c = new OffscreenCanvas(W, H)
    c.getContext('2d').putImageData(img, 0, 0)
    const blob = await c.convertToBlob({ type: 'image/png' })
    return new Promise((resolve) => {
      const r = new FileReader()
      r.onload = () => resolve(r.result)
      r.readAsDataURL(blob)
    })
  }
  hook.probe = async () => {
    const rt = new THREE.RenderTarget(64, 36, { type: THREE.HalfFloatType })
    renderer.setRenderTarget(rt)
    renderer.render(scene, view3)
    const px = await renderer.readRenderTargetPixelsAsync(rt, 0, 0, 64, 36)
    renderer.setRenderTarget(null)
    const v = Array.from(px, (x) => THREE.DataUtils.fromHalfFloat(x))
    return { centre: v.slice((18 * 64 + 32) * 4, (18 * 64 + 32) * 4 + 4), top: v.slice((2 * 64 + 32) * 4, (2 * 64 + 32) * 4 + 4), canvas: [renderer.domElement.width, renderer.domElement.height, getComputedStyle(renderer.domElement).display] }
  }
  await renderer.compileAsync(scene, view3)
  requestAnimationFrame(frame)
}

main().catch((e) => {
  hook.error = String(e?.stack ?? e)
  say(hook.error)
  console.error(e)
})
