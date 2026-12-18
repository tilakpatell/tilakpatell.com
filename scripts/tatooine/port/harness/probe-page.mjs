/* global window, requestAnimationFrame */
// The page's models at a shot, measured: #/tatooine?shot=<shot>&proof in headless Chromium (WebGPU), its
// window.__tatooine__.models stats and frame times printed, a picture written. Dev only.
//
//   CHROME=<chrome.exe> node scripts/tatooine/port/harness/probe-page.mjs --shot mos_eisley_street [--size 2560x1440]
//        [--site http://127.0.0.1:5191] [--out probe.jpg] [--hash '&people=0']
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const args = Object.fromEntries(process.argv.slice(2).map((a, i, all) => (a.startsWith('--') ? [a.slice(2), all[i + 1]] : null)).filter(Boolean))
const [w, h] = (args.size ?? '2560x1440').split('x').map(Number)
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  const p = await b.newPage({ viewport: { width: w, height: h } })
  await p.goto(`${args.site ?? 'http://127.0.0.1:5191'}/#/tatooine?shot=${args.shot ?? 'mos_eisley_street'}&q=ultra&pin=low&proof${args.hash ?? ''}`)
  await p.waitForFunction(() => window.__tatooine__?.ready, null, { timeout: 600000, polling: 1000 })
  const times = await p.evaluate(() => new Promise((res) => {
    const t = []
    let last = performance.now()
    const tick = (now) => {
      t.push(now - last)
      last = now
      if (t.length < 90) requestAnimationFrame(tick)
      else res(t.slice(10).sort((a, b) => a - b))
    }
    requestAnimationFrame(tick)
  }))
  const s = await p.evaluate(() => window.__tatooine__.models)
  console.log(JSON.stringify({ ms: times[Math.floor(times.length / 2)].toFixed(1), ...s }))
  if (args.out) {
    const d = await p.evaluate(() => window.__tatooine__.snap('image/jpeg'))
    writeFileSync(args.out, Buffer.from(d.split(',')[1], 'base64'))
  }
} finally {
  await b.close()
}
