// A node-renderer harness for what stands on the land (src/tatooine/models/),
// until site-light's renderer switch lands on #/tatooine. Dev only: Vite
// serves it at /scripts/tatooine/port/harness/models.html; never built.
//
//   ?shot=<camera>     a Houdini shot camera (web/cameras), default mos_eisley_street
//   ?q=ultra|high|mid|low
//   ?w=1920&h=1080     the canvas size (a proof frame is drawn at this size)
//   ?land=0            leave the stand-in land out
//   ?port=<url>        the web folder (default VITE_TATOOINE_PORT or http://localhost:5178)
//   ?models=<url>      a models export other than the manifest's (a version being built)
//
// The land here is a stand-in for site-terrain's: the exported height tiles
// (web/land), plain sand colour, so contacts can be judged by eye.
// Hook: window.__models__ = { ready, stats(), snap(), pending() }.

import * as THREE from 'three/webgpu'
import { configure, json, url } from '../../../../src/tatooine/port/source.js'
import { createModels } from '../../../../src/tatooine/models/draw.js'

const q = new URLSearchParams(location.search)
if (q.has('port')) configure({ base: q.get('port') })
const W = Number(q.get('w') ?? innerWidth)
const H = Number(q.get('h') ?? innerHeight)
const quality = q.get('q') ?? 'ultra'
const R = 5232500

const renderer = new THREE.WebGPURenderer({ antialias: true })
renderer.setPixelRatio(1)
renderer.setSize(W, H)
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.9
renderer.shadowMap.enabled = true
document.body.appendChild(renderer.domElement)
await renderer.init()

const scene = new THREE.Scene()
scene.background = new THREE.Color(0.55, 0.68, 0.85)
const hemi = new THREE.HemisphereLight(0xbfd4ff, 0x8a6a48, 1.1)
scene.add(hemi)
const sun = new THREE.DirectionalLight(0xfff1dc, 3.2)
sun.castShadow = true
sun.shadow.mapSize.set(4096, 4096)
sun.shadow.camera.left = sun.shadow.camera.bottom = -120
sun.shadow.camera.right = sun.shadow.camera.top = 120
sun.shadow.camera.far = 1200
sun.shadow.bias = -0.0004
scene.add(sun, sun.target)

const cams = await json('cameras', 'cameras.json')
const shot = cams.cameras[q.get('shot') ?? 'mos_eisley_street'] ?? Object.values(cams.cameras)[0]
const camera = new THREE.PerspectiveCamera(shot.vfovDeg, W / H, 0.1, 200000)
// camera-relative: the scene is drawn about an origin near the camera
const origin = [Math.round(shot.position[0] / 1024) * 1024, 0, Math.round(shot.position[2] / 1024) * 1024]
camera.position.set(shot.position[0] - origin[0], shot.position[1] - origin[1], shot.position[2] - origin[2])
camera.up.set(...shot.up)
camera.lookAt(camera.position.x + shot.forward[0], camera.position.y + shot.forward[1], camera.position.z + shot.forward[2])
camera.updateMatrixWorld()
// the sun: morning, from the east-south-east
const sunDir = new THREE.Vector3(0.75, 0.45, 0.35).normalize()
sun.position.copy(camera.position).addScaledVector(sunDir, 600)
sun.target.position.copy(camera.position).addScaledVector(new THREE.Vector3(...shot.forward), 60)

// ---- stand-in land: the exported height tiles, level 5 (4 m) near and level 2 (32 m) out to the edge ----
async function land() {
  const m = await json('land', 'manifest.json')
  const base = await url('land', '')
  const half = m.root_m / 2
  const mat = new THREE.MeshStandardNodeMaterial({ color: new THREE.Color(0.5, 0.37, 0.24), roughness: 0.95 })
  const cam = shot.position
  const tiles = []
  for (const [k, [lo, hi]] of Object.entries(m.tiles)) {
    const [lv, xz] = k.split('/')
    const level = Number(lv)
    const [ix, iz] = xz.split('_').map(Number)
    const size = m.root_m / 2 ** level
    const x0 = -half + ix * size
    const n1 = half - iz * size // north edge
    const cx = x0 + size / 2, cz = -(n1 - size / 2)
    const d = Math.max(0, Math.hypot(cx - cam[0], cz - cam[2]) - size * 0.71)
    const want = d < 3000 ? 5 : 2
    if (level !== want) continue
    // a coarse tile where a level-5 one exists is skipped
    if (level === 2) {
      let covered = true
      const sub = 2 ** 3
      for (let a = 0; a < sub && covered; a++) for (let b = 0; b < sub && covered; b++) {
        const kk = `5/${ix * sub + a}_${iz * sub + b}`
        const s5 = m.root_m / 32
        const ccx = -half + (ix * sub + a + 0.5) * s5, ccz = -(half - (iz * sub + b + 0.5) * s5)
        if (!m.tiles[kk] || Math.max(0, Math.hypot(ccx - cam[0], ccz - cam[2]) - s5 * 0.71) >= 3000) covered = false
      }
      if (covered) continue
    }
    tiles.push({ k, level, x0, n1, size, lo, hi })
  }
  await Promise.all(tiles.map(async (t) => {
    const buf = await (await fetch(`${base}h/${t.k}.u16`)).arrayBuffer()
    const h = new Uint16Array(buf)
    const n = m.samples
    const step = t.size / (n - 1)
    const pos = new Float32Array(n * n * 3)
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const x = t.x0 + c * step
      const z = -(t.n1 - r * step)
      const y = t.lo + (h[r * n + c] / 65535) * (t.hi - t.lo) - (t.level === 2 ? 0.5 : 0)
      const dx = x - cam[0], dz = z - cam[2]
      const i = (r * n + c) * 3
      pos[i] = x - origin[0]
      pos[i + 1] = y - (dx * dx + dz * dz) / (2 * R) - origin[1]
      pos[i + 2] = z - origin[2]
    }
    const idx = new Uint32Array((n - 1) * (n - 1) * 6)
    let o = 0
    for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) {
      const a = r * n + c, b = a + 1, d = a + n, e = d + 1
      idx.set([a, d, b, b, d, e], o)
      o += 6
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setIndex(new THREE.BufferAttribute(idx, 1))
    g.computeVertexNormals()
    const mesh = new THREE.Mesh(g, mat)
    mesh.receiveShadow = true
    scene.add(mesh)
  }))
}

const modelsBase = q.get('models') ?? (await url('models', ''))
const models = createModels({ scene, renderer, base: modelsBase, quality, origin: () => origin, cameraRebased: true })
const hud = document.getElementById('hud')
const ready = Promise.all([q.get('land') === '0' ? null : land(), models.ready])

let frames = 0
const t0 = performance.now()
renderer.setAnimationLoop(() => {
  models.update(camera, H)
  renderer.render(scene, camera)
  frames++
  if (frames % 15 === 0) {
    const s = models.stats()
    hud.textContent = `${shot.doc ?? ''}\n${quality}  cells ${s.cells} (+${s.loadingCells})  instances ${s.instances}  draws ${s.draws}  tris ${(s.triangles / 1e6).toFixed(2)} M  pending ${models.pending()}  fps ${(frames / ((performance.now() - t0) / 1000)).toFixed(0)}`
  }
})

window.__models__ = {
  ready: ready.then(() => true),
  stats: () => models.stats(),
  pending: () => models.pending(),
  hud: (on) => { hud.style.display = on ? '' : 'none' },
  async snap() {
    await renderer.render(scene, camera)
    return renderer.domElement.toDataURL('image/png')
  },
}
