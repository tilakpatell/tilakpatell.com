/* global window */
// A ship coming down onto the ground, before and after the engines' wash
// (universe/landings/engineWash.js: the flame's light on the ground, the
// dust, the scorch), at two quality levels, on one sheet: drawn by
// scripts/preview/landing.html in software GL (its timings are no real
// chip's). The same frame both times, the wash hidden for the before.
// With the dev server up (npx vite --port 5173):
//   node scripts/landing-shots.mjs [kind] [out.png]
//   LEVELS=low,ultra  HEIGHT=4 (metres up)  W, H, PORT, WAIT
import { chromium } from 'playwright-core';

const kind = process.argv[2] ?? 'rv';
const out = process.argv[3] ?? `landing-${kind}.png`;
const PORT = process.env.PORT ?? '5173';
const W = Number(process.env.W ?? 640);
const H = Number(process.env.H ?? 400);
const levels = (process.env.LEVELS ?? 'low,ultra').split(',');
const height = Number(process.env.HEIGHT ?? 4);
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const tiles = [];
  const errors = [];
  for (const level of levels) {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`http://localhost:${PORT}/scripts/preview/landing.html?kind=${kind}&quality=${level}&w=${W}&h=${H}`);
    await page.waitForFunction(() => window.__landing?.ready, null, { timeout: Number(process.env.WAIT ?? 180000), polling: 250 }).catch(() => console.log(`no ${kind} model: its built stand-in`));
    const info = await page.evaluate((h) => window.__landing.shot(h, { wash: true }), height);
    for (const shown of [false, true]) {
      await page.evaluate((s) => window.__landing.redraw(s), shown);
      const png = await page.locator('canvas').screenshot();
      tiles.push({ label: `${level}, ${shown ? 'after' : 'before'}: ${height} m up${shown ? ` (dust ${info.dust}/${info.count}, scorch ${info.scorch.toFixed(2)})` : ''}`, src: `data:image/png;base64,${png.toString('base64')}` });
    }
    await page.close();
  }
  const sheet = await browser.newPage({ viewport: { width: W * 2, height: (H + 18) * levels.length }, deviceScaleFactor: 1 });
  await sheet.setContent(`<body style="margin:0;background:#000;color:#ccc;font:12px sans-serif;display:grid;grid-template-columns:repeat(2,${W}px)">${tiles.map((t) => `<div><div style="height:18px">${t.label}</div><img src="${t.src}" width=${W} height=${H}></div>`).join('')}</body>`);
  await sheet.screenshot({ path: out, fullPage: true });
  console.log(`${tiles.length} shots of the ${kind} landing: ${out}`);
  if (errors.length) {
    console.log('page errors:', errors.slice(0, 5));
    process.exitCode = 1;
  }
} finally {
  await browser.close();
}
