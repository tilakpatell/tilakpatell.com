/* global window */
// The materials harness's proof frames: each shot through headless Chromium
// with WebGPU (one browser at a time: the card is shared with Karma), beside
// Houdini's newest frame of the same camera.
//
//   node scripts/tatooine/port/harness/shots.mjs [--shot ground,walk] [--q ultra] [--view lit] [--out <dir>]
//        [--site http://127.0.0.1:5199] [--w 1920 --h 1080] [--ev 1.1e-4]
//
// Needs the dev server (vite) on --site and the web folder's server on :5178.
// Writes <out>/<shot>-<q>-<view>.png and, for lit frames, <shot>-side.jpg
// (Houdini left, the site right, each scaled to the same height).

import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { chromium } from 'playwright-core'

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`)
  return i < 0 ? d : process.argv[i + 1]
}
const SHARED = process.env.TAT_SHARED ?? join(homedir(), 'tatooine-master')
const site = arg('site', 'http://127.0.0.1:5199')
const quality = arg('q', 'ultra')
const view = arg('view', 'lit')
const W = Number(arg('w', 1920))
const H = Number(arg('h', 1080))
const out = arg('out', join(SHARED, 'renders', '2026-12-17-site-materials-harness'))
const shots = String(arg('shot', 'ground,walk')).split(',')
const topMode = arg('top', null) != null
const patch = arg('patch', null)

const chrome = () => {
  const root = join(process.env.LOCALAPPDATA ?? '', 'ms-playwright')
  const dir = readdirSync(root).filter((d) => /^chromium-\d+$/.test(d)).sort().pop()
  return join(root, dir, 'chrome-win64', 'chrome.exe')
}

function houdiniFrame(key) {
  const dir = join(SHARED, 'renders')
  return (
    readdirSync(dir)
      .filter((d) => d.includes(`-${key}-morning-`) && !/noplaster|nowalls|before|site-/.test(d))
      .flatMap((d) => ['frame.png', 'frame.jpg'].map((f) => join(dir, d, f)))
      .filter((f) => existsSync(f) && statSync(f).size > 30000)
      .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0] ?? null
  )
}

mkdirSync(out, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.TAT_CHROME ?? chrome(),
  headless: false,
  args: ['--headless=new', '--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=d3d11', '--ignore-gpu-blocklist', `--window-size=${W},${H}`],
})
try {
  for (const shot of shots) {
    const page = await browser.newPage({ viewport: { width: W, height: H } })
    const logs = []
    page.on('console', (m) => logs.push(`${m.type()}: ${m.text()}`))
    page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`))
    const ev = arg('ev', null)
    const url = `${site}/scripts/tatooine/port/harness/materials.html?shot=${shot}&q=${quality}&view=${view}&w=${W}&h=${H}${ev ? `&ev=${ev}` : ''}${topMode ? `&top=${shot}` : ''}${patch ? `&patch=${patch}` : ''}`
    await page.goto(url)
    const t0 = Date.now()
    let state = null
    while (Date.now() - t0 < 240000) {
      state = await page.evaluate(() => window.__harness__)
      if (state?.ready || state?.error) break
      await page.waitForTimeout(500)
    }
    if (!state?.ready) {
      console.log(`${shot}: not ready`, JSON.stringify(state), '\n', logs.slice(-15).join('\n'))
      await page.close()
      continue
    }
    const file = join(out, `${topMode ? 'top-' : ''}${shot}-${quality}-${view.replace(/\W+/g, '_')}.png`)
    if (arg('probe', null)) console.log('probe', JSON.stringify(await page.evaluate(() => window.__harness__.probe())))
    const png = await page.evaluate(() => window.__harness__.snap())
    await sharp(Buffer.from(png.split(',')[1], 'base64')).toFile(file)
    console.log(`${shot}: ${file} ${JSON.stringify(state.info)}`)
    const warn = arg('debug', null) ? logs : logs.filter((l) => /error|warn/i.test(l))
    if (warn.length) console.log(warn.slice(0, 40).join('\n'))
    await page.close()
    const hf = view === 'lit' && !topMode ? houdiniFrame(shot) : null
    if (hf) {
      const h = 540
      const a = await sharp(hf).resize({ height: h }).toBuffer({ resolveWithObject: true })
      const b = await sharp(file).resize({ height: h }).toBuffer({ resolveWithObject: true })
      await sharp({ create: { width: a.info.width + b.info.width, height: h, channels: 3, background: '#000' } })
        .composite([{ input: a.data, left: 0, top: 0 }, { input: b.data, left: a.info.width, top: 0 }])
        .jpeg({ quality: 90 })
        .toFile(join(out, `${shot}-side.jpg`))
      console.log(`${shot}: beside ${hf}`)
    }
  }
} finally {
  await browser.close()
}
