#!/usr/bin/env node
// Draw a baked world's refined regions (scripts/bake-region.mjs) in 3D:
// three.js in headless Chromium (software GL is fine), with a physical sky,
// a low sun casting shadows, sky light, haze with distance and the film
// curve. Two shots:
//   range:  the wide region's highest range from about 30 km;
//   valley: the near region's valley from about 2 km up.
// Past the wide region (160 km) the haze closes the view.
//
// The ground's colours are a stand-in chosen from the bake's own fields
// (height, slope, drained area: rivers, forest low, meadow, scree and rock
// on the steep, snow high), not the site's materials: these pictures show
// the shape the bake and its regions make.
//
//   node scripts/bake-shot.mjs --region <dir> --out <dir>
import { readFileSync, writeFileSync, mkdirSync, existsSync, symlinkSync } from 'node:fs'
import { createServer } from 'node:http'
import { join, extname } from 'node:path'
import { chromium } from 'playwright-core'
import { angleFor, findChromium, launchArgs } from './lib/chromium.mjs'

const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback }
const dir = arg('region'), out = arg('out', dir)
const meta = JSON.parse(readFileSync(join(dir, 'regions.json'), 'utf8'))
const f32 = f => new Float32Array(readFileSync(join(dir, f)).buffer.slice(0))
const R = meta.wide.radiusM
const { c, e1, e2 } = meta.wide.frame
const toLocal = (p, h) => {
  const r = R + h, P = [p[0] * r, p[1] * r, p[2] * r]
  return [P[0] * e1[0] + P[1] * e1[1] + P[2] * e1[2], P[0] * c[0] + P[1] * c[1] + P[2] * c[2] - R, P[0] * e2[0] + P[1] * e2[1] + P[2] * e2[2]]
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
function hash(i, j) { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }

// A tile's vertices, colours and indices.
function tile(m, h, A, river, drop = 0, hole = null) {
  const { M, sizeM, frame } = m
  const pos = new Float32Array(M * M * 3), col = new Float32Array(M * M * 3)
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const k = j * M + i
    const a = ((i + 0.5) / M - 0.5) * sizeM / R, b = ((j + 0.5) / M - 0.5) * sizeM / R
    const x = frame.c[0] + a * frame.e1[0] + b * frame.e2[0], y = frame.c[1] + a * frame.e1[1] + b * frame.e2[1], z = frame.c[2] + a * frame.e1[2] + b * frame.e2[2]
    const l = Math.hypot(x, y, z), p = [x / l, y / l, z / l]
    const hh = h[k]
    const L = toLocal(p, hh)
    if (hole && hole(L)) L[1] -= drop
    pos.set(L, k * 3)
    const hx = h[j * M + Math.min(M - 1, i + 1)] - h[j * M + Math.max(0, i - 1)], hz = h[Math.min(M - 1, j + 1) * M + i] - h[Math.max(0, j - 1) * M + i]
    const slope = Math.hypot(hx, hz) / (2 * m.cell)
    const v = 0.88 + 0.24 * hash(i * 7 + (m.cell | 0), j * 13)
    let colr
    if (meta.dry) {
      // Tatooine's ground by its shape (a stand-in for the ground lanes'
      // classes): sand on the low flats, caprock on the high flats, banded
      // sandstone on the cliffs, pale gravel in the washes.
      const band = 0.5 + 0.5 * Math.sin(hh / 38 + 0.6 * Math.sin(hh / 170))
      colr = hh < 150 ? [0.80, 0.64, 0.43] : [0.66, 0.52, 0.37]
      colr = mix(colr, mix([0.60, 0.38, 0.23], [0.74, 0.55, 0.37], band), smooth(0.35, 0.7, slope))
      if (A && A[k] > river) colr = mix(colr, [0.78, 0.71, 0.60], smooth(river, river * 3, A[k]) * (1 - smooth(0.15, 0.35, slope)))
    } else if (hh <= 0) colr = [0.03, 0.08, 0.11]
    else {
      const snowLine = 4300
      colr = hh < 1600 ? [0.07, 0.12, 0.05] : [0.24, 0.26, 0.14]
      colr = mix(colr, [0.24, 0.26, 0.14], smooth(1400, 1900, hh))
      colr = mix(colr, [0.36, 0.34, 0.31], smooth(2300, 2900, hh))
      colr = mix(colr, [0.30, 0.29, 0.27], smooth(0.45, 0.8, slope))
      colr = mix(colr, [0.78, 0.80, 0.84], smooth(snowLine, snowLine + 500, hh) * (1 - smooth(0.45, 0.65, slope)))
      if (A && A[k] > river) colr = mix(colr, [0.06, 0.10, 0.11], smooth(river, river * 3, A[k]) * (1 - smooth(0.15, 0.35, slope)))
    }
    col.set(colr.map(q => q * v), k * 3)
  }
  const idx = new Uint32Array((M - 1) * (M - 1) * 6)
  let t = 0
  for (let j = 0; j < M - 1; j++) for (let i = 0; i < M - 1; i++) {
    const a = j * M + i, b = a + 1, d = a + M, e = d + 1
    idx.set([a, d, b, b, d, e], t); t += 6
  }
  return { pos, col, idx }
}
const wide = tile(meta.wide, f32('wide.f32'), f32('wide-area.f32'), 3e8)
const near = tile(meta.near, f32('near.f32'), f32('near-area.f32'), 6e6)
// The wide tile sinks a little under the near one where they overlap.
const nh = meta.near.sizeM / 2 - 2 * meta.near.cell
const nc = toLocal(meta.near.frame.c, 0)
const wideUnderNear = tile(meta.wide, f32('wide.f32'), f32('wide-area.f32'), 3e8, 40, L => Math.abs(L[0] - nc[0]) < nh && Math.abs(L[2] - nc[2]) < nh)

// The wide tile's centre (the most relief round it) and the near tile's
// centre (its valley), as targets.
const wideMid = (meta.wide.M * (meta.wide.M >> 1) + (meta.wide.M >> 1)) * 3
const peakAt = Array.from(wide.pos.slice(wideMid, wideMid + 3))
const nearMid = (meta.near.M * (meta.near.M >> 1) + (meta.near.M >> 1)) * 3
const valleyAt = Array.from(near.pos.slice(nearMid, nearMid + 3))

const serve = join(out, 'www')
mkdirSync(serve, { recursive: true })
const three = join(serve, 'three')
if (!existsSync(three)) symlinkSync(new URL('../node_modules/three', import.meta.url).pathname, three)
const put = (name, m) => { for (const k of ['pos', 'col', 'idx']) writeFileSync(join(serve, `${name}-${k}.bin`), Buffer.from(m[k].buffer)) }
put('wide', wide); put('wideB', wideUnderNear); put('near', near)
writeFileSync(join(serve, 'index.html'), `<!doctype html><html><body style="margin:0;background:#000">
<script type="importmap">{"imports":{"three":"./three/build/three.module.js","three/addons/":"./three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three'
import { Sky } from 'three/addons/objects/Sky.js'
const W = 1920, H = 1080
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, logarithmicDepthBuffer: true })
renderer.setSize(W, H); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.42
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap
document.body.appendChild(renderer.domElement)
const load = async n => new (n.endsWith('idx') ? Uint32Array : Float32Array)(await (await fetch(n + '.bin')).arrayBuffer())
async function mesh(name) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(await load(name + '-pos'), 3))
  g.setAttribute('color', new THREE.BufferAttribute(await load(name + '-col'), 3))
  g.setIndex(new THREE.BufferAttribute(await load(name + '-idx'), 1))
  g.computeVertexNormals()
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0 }))
  m.castShadow = m.receiveShadow = true
  return m
}
window.shoot = async ({ eye, at, sunEl, sunAz, fogKm, shadowKm, useNear, dusty }) => {
  const scene = new THREE.Scene()
  const sky = new Sky(); sky.scale.setScalar(4e6); scene.add(sky)
  const u = sky.material.uniforms
  u.turbidity.value = dusty ? 7 : 3; u.rayleigh.value = dusty ? 0.9 : 1.4; u.mieCoefficient.value = dusty ? 0.008 : 0.004; u.mieDirectionalG.value = 0.8
  const sun = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - sunEl), THREE.MathUtils.degToRad(sunAz))
  u.sunPosition.value.copy(sun)
  scene.fog = new THREE.FogExp2(dusty ? 0xd9c4a3 : 0xa9bfd6, 1 / (fogKm * 1000))
  scene.add(await mesh(useNear ? 'wideB' : 'wide'))
  if (useNear) scene.add(await mesh('near'))
  scene.add(new THREE.HemisphereLight(0xbcd3ef, 0x4a4434, 0.9))
  const light = new THREE.DirectionalLight(0xfff1dc, 3.0)
  const target = new THREE.Vector3(...at)
  light.position.copy(target).addScaledVector(sun, 60000); light.target.position.copy(target)
  light.castShadow = true; light.shadow.mapSize.set(4096, 4096)
  const sc = light.shadow.camera, s = shadowKm * 1000
  sc.left = -s; sc.right = s; sc.top = s; sc.bottom = -s; sc.near = 1000; sc.far = 140000
  light.shadow.bias = -0.0004; light.shadow.normalBias = 2
  scene.add(light, light.target)
  const cam = new THREE.PerspectiveCamera(48, W / H, 5, 3e6)
  cam.position.set(...eye); cam.lookAt(target)
  renderer.render(scene, cam)
  return true
}
window.ready = true
</script></body></html>`)

const types = { '.html': 'text/html', '.js': 'text/javascript', '.bin': 'application/octet-stream' }
const server = createServer((req, res) => {
  let body = null
  const f = join(serve, decodeURIComponent(req.url.split('?')[0]))
  try { body = readFileSync(f) } catch { body = null }
  if (!body) { res.writeHead(404); res.end(); return }
  res.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream' })
  res.end(body)
}).listen(0)
const port = server.address().port
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false }) })
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
page.on('console', m => m.type() === 'error' && console.log('page:', m.text()))
await page.goto(`http://127.0.0.1:${port}/index.html`)
await page.waitForFunction(() => globalThis.ready, null, { timeout: 120000 })
const away = (p, dx, dz, up) => [p[0] + dx, up, p[2] + dz]
const shots = {
  // The range: 30 km off its highest peak, the eye a little over half its height, the sun low across.
  range: { eye: away(peakAt, -21000, -21000, peakAt[1] + 2500), at: [peakAt[0], peakAt[1], peakAt[2]], sunEl: 16, sunAz: 120, fogKm: 140, shadowKm: 45, useNear: false },
  // The valley: 2 km over its floor, 5 km back, looking down it.
  valley: { eye: away(valleyAt, -4200, -3000, valleyAt[1] + 2000), at: [valleyAt[0] + 2500, valleyAt[1], valleyAt[2] + 1800], sunEl: 22, sunAz: 140, fogKm: 60, shadowKm: 9, useNear: true },
}
for (const [name, s] of Object.entries(shots)) {
  const t0 = performance.now()
  await page.evaluate(s => globalThis.shoot(s), { ...s, dusty: !!meta.dry })
  await page.locator('canvas').screenshot({ path: join(out, `${name}.png`) })
  console.log(name, 'drawn in', ((performance.now() - t0) / 1000).toFixed(0), 's')
}
await browser.close(); server.close()
