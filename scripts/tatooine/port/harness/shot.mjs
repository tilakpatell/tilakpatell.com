/* global window, document */
// Dev only: one frame of the terrain harness from a headless Chromium with WebGPU, and its numbers.
//   node scripts/tatooine/port/harness/shot.mjs <out.png> "<query>" [base=http://localhost:5391] [timeout s=90]
// Writes <out.png> and <out>.json (stats, gpuMs, console errors). One browser at a time (the card is shared).
import { writeFileSync } from 'node:fs'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

// the newest full Chromium playwright has fetched (headless shells have no WebGPU adapter on every card)
function chrome() {
  if (process.env.CHROME) return process.env.CHROME
  const dir = join(process.env.LOCALAPPDATA ?? '', 'ms-playwright')
  const found = existsSync(dir) ? readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse() : []
  for (const d of found) for (const sub of ['chrome-win64', 'chrome-win']) if (existsSync(join(dir, d, sub, 'chrome.exe'))) return join(dir, d, sub, 'chrome.exe')
  return undefined
}

const [out, query = '', base = 'http://localhost:5391', timeout = '90'] = process.argv.slice(2)
const url = `${base}/scripts/tatooine/port/harness/terrain.html?${query}`
const browser = await chromium.launch({
  executablePath: chrome(),
  headless: true,
  args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan,WebGPU', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'],
})
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
const errors = []
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && errors.push(m.text().slice(0, 400)))
page.on('pageerror', (e) => errors.push(String(e).slice(0, 400)))
await page.goto(url)
const t0 = Date.now()
let info = null
while (Date.now() - t0 < Number(timeout) * 1000) {
  info = await page.evaluate(() => {
    const t = window.__terrain__
    return t ? { ready: t.ready, stats: { ...t.stats }, gpuMs: t.gpuMs, fps: t.fps, frames: t.frames, hud: document.getElementById('hud').textContent } : { hud: document.getElementById('hud')?.textContent }
  })
  if (info.ready) break
  await page.waitForTimeout(500)
}
await page.waitForTimeout(1500)
info = await page.evaluate(() => ({ ...window.__terrain__?.stats, gpuMs: window.__terrain__?.gpuMs, fps: window.__terrain__?.fps, ready: window.__terrain__?.ready, hud: document.getElementById('hud').textContent }))
const png = await page.evaluate(() => window.__terrain__?.snap?.())
if (png) writeFileSync(out, Buffer.from(png.split(',')[1], 'base64'))
else await page.screenshot({ path: out })
writeFileSync(out.replace(/\.png$/, '.json'), JSON.stringify({ url, seconds: (Date.now() - t0) / 1000, info, errors: errors.slice(0, 30) }, null, 1))
console.log(JSON.stringify({ info, errors: errors.slice(0, 8) }, null, 1))
await browser.close()
