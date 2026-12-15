/* global window */
// A hero ship's exhaust from several views and throttles on one sheet, drawn
// by scripts/preview/exhaust.html (the ship's own model, the map's engines,
// wake and bloom) in software GL: for looking at a flame before and after a
// change to universe/engines.js or shipExhaust.js.
// With the dev server up (npx vite --port 5173):
//   node scripts/exhaust-shots.mjs [kind] [out.png]
//     kind: falcon (the default), rv, cruiser or xwing (whose model is not in
//       the repository: its built stand-in after WAIT ms)
//   VIEWS=chase,near,side,quarter   which views (exhaust.html lists them)
//   LOOKS=0.15:0,1:0,1:1            throttle:boost[:seconds], one a column; a
//                                   look's seconds run on from the last, so
//                                   1:1:0.1,1:1:0.2 is a boost lighting
//   STEPS=18 (8 is a small device's), AIR=0 (1: at sea level), COLS, W, H, PORT, WAIT
import { chromium } from 'playwright-core';

const kind = process.argv[2] ?? 'falcon';
const out = process.argv[3] ?? `exhaust-${kind}.png`;
const PORT = process.env.PORT ?? '5173';
const W = Number(process.env.W ?? 480);
const H = Number(process.env.H ?? 300);
const views = (process.env.VIEWS ?? 'chase,near,side,quarter').split(',');
const looks = (process.env.LOOKS ?? '0.15:0,1:0,1:1').split(',').map((s) => s.split(':').map(Number));
const cols = Number(process.env.COLS ?? looks.length);
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://localhost:${PORT}/scripts/preview/exhaust.html?kind=${kind}&w=${W}&h=${H}&steps=${process.env.STEPS ?? 18}&air=${process.env.AIR ?? 0}`);
  const real = await page.waitForFunction(() => window.__exhaust?.ready, null, { timeout: Number(process.env.WAIT ?? 180000), polling: 250 }).then(
    () => true,
    () => false,
  );
  if (!real) console.log(`no ${kind} model: its built stand-in`);
  const tiles = [];
  for (const view of views)
    for (const [throttle, boost, seconds = 1.5] of looks) {
      await page.evaluate((a) => window.__exhaust.shot(...a), [view, throttle, boost, seconds]);
      const png = await page.locator('canvas').screenshot();
      tiles.push({ label: `${view}, throttle ${throttle}, boost ${boost}${seconds === 1.5 ? '' : `, ${seconds} s on`}`, src: `data:image/png;base64,${png.toString('base64')}` });
    }
  const sheet = await browser.newPage({ viewport: { width: W * cols, height: (H + 18) * Math.ceil(tiles.length / cols) }, deviceScaleFactor: 1 });
  await sheet.setContent(`<body style="margin:0;background:#000;color:#ccc;font:12px sans-serif;display:grid;grid-template-columns:repeat(${cols},${W}px)">${tiles.map((t) => `<div><div style="height:18px">${t.label}</div><img src="${t.src}" width=${W} height=${H}></div>`).join('')}</body>`);
  await sheet.screenshot({ path: out, fullPage: true });
  console.log(`${tiles.length} shots of the ${kind}'s exhaust: ${out}`);
  if (errors.length) {
    console.log('page errors:', errors.slice(0, 5));
    process.exitCode = 1;
  }
} finally {
  await browser.close();
}
