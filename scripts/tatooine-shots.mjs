/* global window, document */
// Tatooine's proof frames: the world itself, its own light, at the land's
// proof views (src/tatooine/world/view.js), read back from the canvas once the
// scanned surfaces have come. Made for the desktop's GPU (the owner's rule,
// #3001 7785849611: a PICTURE is a frame from the game on the RTX 5090 at
// 3840 × 2160 Ultra), and runs anywhere a browser does.
//
//   node scripts/desktop/proof.mjs script --ref <branch> --script tatooine-shots \
//     --args "VIEWS=km,near,crest PINS=low,sunset" --evidence tatooine --pr
//   BASE=http://127.0.0.1:5173 OUT=pics node scripts/tatooine-shots.mjs      (here, on software GL)
//
// Its environment (NAME=value): VIEWS (view.js's VIEWS, or x:z:eye:yaw:pitch, or name@x:z:eye:yaw:pitch),
// PINS (the light lane's proof pins), Q (ultra|high|mid|low), T (the instant,
// seconds since the epoch, so every run shoots the same day), SIZE (WxH),
// SETTLE (seconds drawn after the surfaces come). The desktop gives it BASE,
// OUT and CHROME. Run it from the repository's root.

import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const env = process.env
const list = (s, d) => String(s ?? d).split(',').map((x) => x.trim()).filter(Boolean)
const VIEWS = list(env.VIEWS, 'km,near,crest')
const PINS = list(env.PINS, 'low')
const Q = env.Q ?? 'ultra'
const T = Number(env.T ?? 1800000000)
const [W, H] = String(env.SIZE ?? '3840x2160').split('x').map(Number)
const SETTLE = Number(env.SETTLE ?? 10)
const BASE = (env.BASE ?? 'http://127.0.0.1:5173').replace(/\/$/, '')
const OUT = env.OUT ?? 'tatooine-shots'
mkdirSync(OUT, { recursive: true })

// The scanned surfaces and the models are the assets lane's (claude/tatooine-assets, #3221): until
// they are on this branch, take them from that branch into the working tree only (nothing is committed),
// as the light's proof does (tatooine-sky-shots.mjs).
const BORROWED = ['public/textures/tatooine', 'public/models/tatooine']
if (!existsSync('public/textures/tatooine/index.json')) {
  execFileSync('git', ['fetch', 'origin', 'claude/tatooine-assets'], { stdio: 'inherit' })
  execFileSync('git', ['restore', '--source', 'FETCH_HEAD', '--worktree', '--', ...BORROWED], { stdio: 'inherit' })
}

// a named view, or x:z:eye:yaw:pitch, either as name@x:z:eye:yaw:pitch to name its picture
const where = (v) => {
  const n = v.split('@').pop().split(':')
  return n.length === 5 ? `x=${n[0]}&z=${n[1]}&eye=${n[2]}&yaw=${n[3]}&pitch=${n[4]}` : `view=${v}`
}
const label = (v) => (v.includes('@') ? v.split('@')[0] : v).replace(/[^a-z0-9-]/gi, '_')

const req = createRequire(import.meta.url)
const { chromium } = (() => {
  try {
    return req('playwright')
  } catch {
    return req('playwright-core')
  }
})()
// the desktop's browser is on the chip already; elsewhere, software GL
const args = env.CHROME ? ['--ignore-gpu-blocklist', '--enable-gpu'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
const browser = await chromium.launch({ ...(env.CHROME ? { executablePath: env.CHROME } : {}), args })
const rows = []
let failed = 0
try {
  for (const pin of PINS) {
    for (const v of VIEWS) {
      const name = `tatooine-${label(v)}-${pin}-${Q}`
      const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })
      await ctx.addInitScript(() => window.localStorage.setItem('tp-intro', '1'))
      const page = await ctx.newPage()
      const errors = []
      page.on('pageerror', (e) => errors.push(String(e.message ?? e).slice(0, 300)))
      const t0 = Date.now()
      const row = { name, view: v, pin, quality: Q, t: T }
      try {
        await page.goto(`${BASE}/#/tatooine?${where(v)}&pin=${pin}&t=${T}&q=${Q}&proof=1`, { timeout: 240000 })
        // drawn, and wearing its scanned surfaces (or told they are missing)
        await page.waitForFunction(() => window.__tatooine__?.ready && window.__tatooine__.surfaces, null, { timeout: 600000, polling: 1000 })
        await page.waitForTimeout(SETTLE * 1000)
        row.surfaces = await page.evaluate(() => window.__tatooine__.surfaces === true)
        const url = await page.evaluate(() => window.__tatooine__.snap('image/png'))
        writeFileSync(join(OUT, `${name}.png`), Buffer.from(url.split(',')[1], 'base64'))
        Object.assign(row, {
          seconds: +((Date.now() - t0) / 1000).toFixed(1),
          frames: await page.evaluate(() => window.__tatooine__.frames),
          renderer: await page.evaluate(() => {
            const gl = document.querySelector('canvas')?.getContext('webgl2')
            const ext = gl?.getExtension('WEBGL_debug_renderer_info')
            return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null
          }),
        })
      } catch (e) {
        row.error = String(e.message ?? e).slice(0, 300)
        failed++
      }
      if (errors.length) row.errors = errors.slice(0, 5)
      rows.push(row)
      console.log(`${name}: ${row.error ?? `${row.seconds} s, ${row.frames} frames, ${row.renderer}${row.surfaces ? '' : ', THE SCANNED SURFACES DID NOT LOAD'}`}`)
      await ctx.close()
    }
  }
} finally {
  await browser.close()
  writeFileSync(join(OUT, 'tatooine-shots.json'), JSON.stringify({ size: [W, H], quality: Q, t: T, rows }, null, 1) + '\n')
}
process.exit(failed ? 1 : 0)
