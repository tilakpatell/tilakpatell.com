/* global window */
// An engine through a flight, as a strip of frames: at rest, the throttle opened, held at cruise, the boost lit and
// held, the boost let go, the throttle cut, and the bell cooling. For looking at how an engine comes up and dies
// away (the drive's spool, lib/flight/exhaustSpec.js; the glow's cooling, lib/three/engineBank.js), on
// scripts/preview/engines.html. With the dev server up (npx vite --port 5173):
//   node scripts/engine-clip.mjs <out.jpg> [mode:kind …]     (hero:destroyer hero:xwing hero:falcon by default)
//   VIEW=quarter  QUALITY=ultra  W=640 H=360  PORT
// A sheet a ship (<out>-<kind>.jpg with more than one), five moments a row; under each frame its moment and the
// glow's share of its full radiance.
import { chromium } from 'playwright-core';

const plain = process.argv.slice(2).filter((a) => !/^[a-z]+=/.test(a) || a.includes(':'));
const out = process.env.OUT ? `${process.env.OUT}/engine-clip.jpg` : (plain.find((a) => /\.(jpe?g|png)$/.test(a)) ?? 'engine-clip.jpg');
const ships = plain.filter((a) => /^(hero|fleet):/.test(a));
const list = (ships.length ? ships : ['hero:destroyer', 'hero:xwing', 'hero:falcon']).map((s) => s.split(':'));
const PORT = process.env.PORT ?? '5173';
const W = Number(process.env.W ?? 640);
const H = Number(process.env.H ?? 360);
const view = process.env.VIEW ?? 'quarter';
const level = process.env.QUALITY ?? 'ultra';
// [label, throttle, boost, power, seconds on from the last]
const MOMENTS = [
  ['at rest', 0, 0, 1, 3],
  ['throttle opened, 0.3 s', 1, 0, 1, 0.3],
  ['1 s', 1, 0, 1, 0.7],
  ['cruise, held', 1, 0, 1, 6],
  ['boost lit, 0.3 s', 1, 1, 1, 0.3],
  ['boost, held', 1, 1, 1, 6],
  ['boost let go, 1 s', 1, 0, 1, 1],
  ['throttle cut, 0.5 s', 0, 0, 1, 0.5],
  ['engines out, 1 s', 0, 0, 0, 1],
  ['out, 4 s', 0, 0, 0, 3],
];

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const rows = [];
  for (const [mode, kind] of list) {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    await page.goto(`http://localhost:${PORT}/scripts/preview/engines.html?mode=${mode}&kind=${kind}&quality=${level}&w=${W}&h=${H}`, { waitUntil: 'commit', timeout: 120000 });
    await page.waitForFunction(() => window.__engines?.state.ready, null, { timeout: 300000, polling: 500 });
    const tiles = [];
    for (const [label, throttle, boost, power, seconds] of MOMENTS) {
      const at = await page.evaluate((a) => window.__engines.moment(...a), [view, throttle, boost, power, seconds]);
      const jpg = await page.locator('canvas').screenshot({ type: 'jpeg', quality: 86 });
      tiles.push({ label: `${label} · glow ${Math.round(100 * (at.glow[0] ?? 0))}%`, src: `data:image/jpeg;base64,${jpg.toString('base64')}` });
      console.log(kind, label, JSON.stringify(at));
    }
    rows.push({ kind, tiles });
    await page.close();
  }
  // a sheet a ship, five moments a row, so each frame is big enough to judge
  const cols = 5;
  for (const r of rows) {
    const file = rows.length > 1 ? out.replace(/(\.\w+)$/, `-${r.kind}$1`) : out;
    const sheet = await browser.newPage({ viewport: { width: W * cols, height: 34 + Math.ceil(r.tiles.length / cols) * (H + 22) }, deviceScaleFactor: 1 });
    await sheet.setContent(
      `<body style="margin:0;background:#000;color:#ccc;font:13px sans-serif"><div style="font:600 15px sans-serif;height:34px;line-height:34px;padding-left:8px;color:#fff">${r.kind} · an engine through a flight · ${view} · ${level}</div><div style="display:grid;grid-template-columns:repeat(${cols},${W}px)">${r.tiles.map((t) => `<div><img src="${t.src}" width=${W} height=${H}><div style="height:22px;padding-left:6px">${t.label}</div></div>`).join('')}</div></body>`,
    );
    await sheet.screenshot({ path: file, type: 'jpeg', quality: 86, fullPage: true });
    await sheet.close();
    console.log(`${r.kind}: ${file}`);
  }
} finally {
  await browser.close();
}
