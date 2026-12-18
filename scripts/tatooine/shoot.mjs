// Shoots #/tatooine on the node renderer in a headless Chrome on this PC's GPU
// (WebGPU, D3D12), one shot camera per picture, and prints what the page
// measured (backend, TRAA, the dome, gpuMs, fps).
//
//   node scripts/tatooine/shoot.mjs --url http://localhost:5173 --out <dir> [--shots aerial,canyon,street,orbit]
//     [--q ultra] [--size 1920x1080] [--gl webgl] [--settle 4000]
//
// The card is shared with Karma renders: one browser at a time, at 1920 x 1080 or less, closed after.

import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { angleFor, findChromium, launchArgs } from '../lib/chromium.mjs'

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? process.argv[i + 1] : fallback
}
const url = arg('url', 'http://localhost:5173')
const out = arg('out', 'tatooine-shots')
const shots = arg('shots', 'aerial,canyon,street,orbit').split(',')
const q = arg('q', 'ultra')
const [w, h] = arg('size', '1920x1080').split('x').map(Number)
const settle = Number(arg('settle', '4000'))
const gl = arg('gl', '')
const extra = arg('extra', '')

await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: findChromium(), args: [...launchArgs({ angle: angleFor(), webgpu: true, adapter: 'system', uncapped: true }), '--enable-gpu', '--ignore-gpu-blocklist'] })
const report = []
try {
  for (const spec of shots) {
    // a shot may carry its own address after a tilde: dawn~t=1800063720&yaw=95
    const [shot, own = ''] = spec.split('~')
    const page = await browser.newPage({ viewport: { width: w, height: h } })
    const logs = []
    page.on('console', (m) => (m.type() === 'warning' || m.type() === 'error') && logs.push(`${m.type()}: ${m.text()}`.slice(0, 300)))
    page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`.slice(0, 300)))
    await page.goto(`${url}/#/tatooine?shot=${shot}&q=${q}&proof${gl ? `&gl=${gl}` : ''}${extra}${own ? `&${own}` : ''}`, { waitUntil: 'domcontentloaded', timeout: 180000 })
    await page.waitForFunction(() => globalThis.__tatooine__?.ready, null, { timeout: 120000 })
    await page.waitForTimeout(settle)
    const shotData = await page.evaluate(() => {
      const t = globalThis.__tatooine__
      return { png: t.snap('image/png'), webgpu: t.webgpu, temporal: t.temporal, dome: t.dome, air: t.air, daylight: t.daylight, gpuMs: t.gpuMs, frameMs: t.frameMs, passes: t.passes, fps: t.fps, frames: t.frames, shotsFrom: t.shotsFrom, surfaces: t.surfaces }
    })
    await writeFile(join(out, `${shot}.png`), Buffer.from(shotData.png.split(',')[1], 'base64'))
    delete shotData.png
    report.push({ shot, ...shotData, logs: logs.slice(0, 12) })
    console.log(JSON.stringify(report[report.length - 1]))
    await page.close()
  }
} finally {
  await browser.close()
}
await writeFile(join(out, 'report.json'), JSON.stringify(report, null, 1))
