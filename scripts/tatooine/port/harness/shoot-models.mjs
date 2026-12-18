// Proof frames of the models harness (models.html) from Houdini shot cameras,
// on this PC's GPU (WebGPU through headless Chromium; one browser at a time,
// the card is shared with Karma). Dev only.
//
//   BASE=http://127.0.0.1:5191 node scripts/tatooine/port/harness/shoot-models.mjs \
//        --shots mos_eisley_street,canyon_walk,aerial_heartland --q ultra --size 1920x1080 --out <dir>
//
// Writes <out>/<shot>.png and <out>/<shot>.json (the draw's stats, the adapter, frame times).

/* global window, requestAnimationFrame */
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const req = createRequire(import.meta.url)
const { chromium } = (() => {
  try {
    return req('playwright')
  } catch {
    return req('playwright-core')
  }
})()
const args = Object.fromEntries(process.argv.slice(2).map((a, i, all) => (a.startsWith('--') ? [a.slice(2), all[i + 1]] : null)).filter(Boolean))
const BASE = process.env.BASE ?? 'http://127.0.0.1:5191'
const shots = (args.shots ?? 'mos_eisley_street').split(',')
const [w, h] = (args.size ?? '1920x1080').split('x').map(Number)
const out = args.out ?? '.'
const quality = args.q ?? 'ultra'
mkdirSync(out, { recursive: true })

const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
  args: ['--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-features=WebGPU'],
})
try {
  for (const shot of shots) {
    const page = await browser.newPage({ viewport: { width: w, height: h } })
    const logs = []
    page.on('console', (m) => logs.push(`${m.type()}: ${m.text()}`))
    page.on('pageerror', (e) => logs.push(`error: ${e.message}`))
    await page.goto(`${BASE}/scripts/tatooine/port/harness/models.html?shot=${shot}&q=${quality}&w=${w}&h=${h}${args.models ? `&models=${encodeURIComponent(args.models)}` : ''}`)
    await page.waitForFunction(() => window.__models__, null, { timeout: 120000 })
    await page.evaluate(() => window.__models__.ready)
    // settle: nothing loading for a while
    let quiet = 0
    for (let i = 0; i < 600 && quiet < 6; i++) {
      await page.waitForTimeout(500)
      const p = await page.evaluate(() => window.__models__.pending())
      quiet = p === 0 ? quiet + 1 : 0
    }
    await page.evaluate(() => window.__models__.hud(false))
    await page.waitForTimeout(800)
    // frame times over 120 frames
    const timing = await page.evaluate(() => new Promise((res) => {
      const t = []
      let last = performance.now()
      const tick = () => {
        const now = performance.now()
        t.push(now - last)
        last = now
        if (t.length < 120) requestAnimationFrame(tick)
        else res(t.slice(10).sort((a, b) => a - b))
      }
      requestAnimationFrame(tick)
    }))
    const stats = await page.evaluate(() => window.__models__.stats())
    const adapter = await page.evaluate(async () => {
      const a = await navigator.gpu?.requestAdapter()
      return a ? (a.info ? { vendor: a.info.vendor, architecture: a.info.architecture, description: a.info.description } : 'adapter') : 'no webgpu'
    })
    await page.screenshot({ path: join(out, `${shot}.png`) })
    const median = timing[Math.floor(timing.length / 2)]
    writeFileSync(join(out, `${shot}.json`), JSON.stringify({ shot, quality, size: [w, h], stats, adapter, frameMs: { median, p95: timing[Math.floor(timing.length * 0.95)] }, logs: logs.slice(-40) }, null, 1))
    console.log(`${shot}: ${JSON.stringify(stats)} frame ${median.toFixed(1)} ms; ${JSON.stringify(adapter)}`)
    await page.close()
  }
} finally {
  await browser.close()
}
