/* global window, document */
// The owner's report of 2026-12-15 (near the home planet the Universe drew for half a second, then the Classic
// header, the side panel and the 2D planet map came up over a frozen frame): a browser check of the approach
// to Earth (`travel`, layout.js's EARTH) that prints, as JSON, what the page did. With the dev server up
// (npx vite --port 5173), or BASE at a built site:
//   node scripts/earth-loss-check.mjs [--level ultra|high|mid|low] [--ship destroyer] [--radii 6,2.5,1.4] [--lose 0|1|2] [--out DIR]
// It opens the Universe with the ship chosen, puts it at each distance from Earth in Earth's radii
// (__universeDebug.diveAt, then moved out along the same line), waits, and records at each: the runtime's
// status as the page shows it (the flat-map fallback, `.universe-flat`, and whether the flight is quiet),
// whether a canvas is still on the page under the fallback, the renderer's memory and program counts, every
// console error, every frame that failed (`[universe] frame failed`), and the canvas's context-lost and
// context-restored events. `--lose N` then loses the context N times on purpose (WEBGL_lose_context) and
// records the same after each: the runtime's recovery, and the fallback with no frozen frame under it.
// GPU=1 draws on the machine's graphics chip (the owner's desktop); without it, in software GL. CHROME names
// the browser. Screenshots go to OUT when it is given. Exit 1 when the fallback showed with a canvas still under it,
// or (without --lose) when the fallback showed at all.
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1] : dflt;
};
const level = flag('--level', 'low');
const ship = flag('--ship', 'destroyer');
const radii = flag('--radii', '6,2.5,1.4').split(',').map(Number);
const lose = Number(flag('--lose', '0'));
const out = flag('--out', process.env.OUT ?? null);
const base = process.env.BASE ?? 'http://localhost:5173';
const wait = Number(process.env.WAIT ?? 15000);
const R = 85.68; // (universes.js's travel size: its imports want the bundler, so it isn't read here)

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? undefined, args: process.env.GPU ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 800) } });
await ctx.addInitScript((s) => {
  window.localStorage.setItem('tp-intro', '1');
  window.localStorage.setItem('tp-start', '"universe"');
  window.localStorage.setItem('tp-universe-ship', JSON.stringify(s));
  window.__lossLog = [];
  // (every canvas's loss and return, whichever made it)
  for (const kind of ['webglcontextlost', 'webglcontextrestored']) document.addEventListener(kind, () => window.__lossLog.push({ kind, t: Math.round(window.performance.now()) }), true);
}, ship);
const page = await ctx.newPage();
const errors = [];
const failedFrames = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 400)));
page.on('console', (m) => {
  if (m.type() !== 'error') return;
  const text = m.text();
  if (/frame failed/.test(text)) failedFrames.push(text.slice(0, 400));
  else errors.push(text.slice(0, 400));
});

const read = (at) =>
  page.evaluate((at) => {
    const d = window.__universeDebug;
    let memory = null;
    try {
      const info = d?.renderer?.info;
      memory = info ? { textures: info.memory?.textures, geometries: info.memory?.geometries, programs: info.programs?.length ?? null } : null;
    } catch {
      memory = null;
    }
    const pg = document.querySelector('.universe-page');
    return {
      at,
      flat: Boolean(document.querySelector('.universe-flat')),
      quiet: pg?.hasAttribute('data-quiet') ?? null,
      canvas: Boolean(document.querySelector('.world-host canvas')),
      lost: (() => {
        try {
          return d?.renderer?.getContext().isContextLost() ?? null;
        } catch {
          return null;
        }
      })(),
      memory,
      events: window.__lossLog.splice(0),
    };
  }, at);

const rows = [];
const shot = async (name) => out && page.screenshot({ path: `${out}/earth-loss-${level}-${name}.png`, timeout: 300000 });
await page.goto(`${base}/?quality=${level}#/universe`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship, null, { timeout: 600000, polling: 500 });
await page.waitForTimeout(3000);
await page.keyboard.press('w');
rows.push(await read('start'));
for (const k of radii) {
  await page
    .evaluate(
      ({ k, R }) => {
        const d = window.__universeDebug;
        d.diveAt('travel', 0);
        const sh = d.state.ship;
        const at = d.home.at('travel');
        const [dx, dy, dz] = [sh.x - at[0], sh.y - at[1], sh.z - at[2]];
        const L = Math.hypot(dx, dy, dz) || 1;
        d.state.ship = { ...sh, x: at[0] + (dx / L) * R * k, y: at[1] + (dy / L) * R * k, z: at[2] + (dz / L) * R * k, speed: 0 };
      },
      { k, R },
    )
    .catch((e) => errors.push(`place: ${String(e).slice(0, 200)}`));
  await page.waitForTimeout(wait);
  rows.push(await read(`${k} radii`));
  await shot(`r${k}`);
}
for (let n = 1; n <= lose; n++) {
  await page.evaluate(() => window.__universeDebug?.renderer?.getContext().getExtension('WEBGL_lose_context')?.loseContext()).catch(() => null);
  await page.waitForTimeout(wait);
  rows.push(await read(`lost ${n}`));
  await shot(`lost${n}`);
}
await browser.close();

const frozen = rows.some((r) => r.flat && r.canvas);
const fell = rows.some((r) => r.flat);
console.log(JSON.stringify({ level, ship, rows, failedFrames, errors: errors.slice(0, 40), frozen, fell }, null, 1));
process.exit(frozen || (!lose && fell) ? 1 : 0);
