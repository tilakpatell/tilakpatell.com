/* global window */
// Dev only: frames of the real page (#/tatooine) at Houdini shot cameras, from a headless Chromium with WebGPU.
//   node scripts/tatooine/port/harness/page.mjs <out dir> <shot,shot,...> [site=http://127.0.0.1:5197] [extra query, e.g. q=ultra&pin=morning]
// Writes <out dir>/<shot>.png and <out dir>/report.json (the page's window.__tatooine__ numbers and console errors).
// The site must already run (vite); one browser at a time, at 1920 x 1080 (the card is shared with Karma).
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

function chrome() {
  if (process.env.CHROME) return process.env.CHROME
  const dir = join(process.env.LOCALAPPDATA ?? '', 'ms-playwright')
  const found = existsSync(dir) ? readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse() : []
  for (const d of found) for (const sub of ['chrome-win64', 'chrome-win']) if (existsSync(join(dir, d, sub, 'chrome.exe'))) return join(dir, d, sub, 'chrome.exe')
  return undefined
}

const [out, shots = 'canyon_walk', site = 'http://127.0.0.1:5197', extra = 'q=ultra'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({
  executablePath: chrome(),
  headless: false,
  args: ['--headless=new', '--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--window-size=1920,1080'],
})
const report = []
try {
  for (const shot of shots.split(',')) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
    const errors = []
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)))
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)))
    await page.goto(`${site}/#/tatooine?shot=${shot}&${extra}&proof`)
    const ready = await page.waitForFunction(() => window.__tatooine__?.ready === true, null, { timeout: 240000 }).then(() => true, () => false)
    // let the tiles stream in and the temporal passes settle
    await page.waitForTimeout(8000)
    const hook = await page.evaluate(() => {
      const t = window.__tatooine__
      if (!t) return null
      const o = {}
      for (const [k, v] of Object.entries(t)) if (typeof v !== 'function' && (typeof v !== 'object' || v === null || Object.keys(v).length < 40)) o[k] = v
      return o
    }).catch((e) => ({ error: String(e) }))
    await page.screenshot({ path: join(out, `${shot}.png`) })
    report.push({ shot, ready, hook, errors: errors.slice(0, 12) })
    await page.close()
  }
} finally {
  await browser.close()
}
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 1))
console.log(JSON.stringify(report.map((r) => ({ shot: r.shot, ready: r.ready, errors: r.errors.length }))))
