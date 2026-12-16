/* global window */
// What a visitor sees of the main belt's rocks as they load: when each hero rock file (heroRocks.js) is asked for and
// arrives, when the belt's rocks first wear them (the stand-in shapes until then), and, put by Ceres, how long until
// the rocks are on the screen and how long that first frame takes. On a line held to --mbps (20 by default), at each
// quality level.
//
//   node scripts/belt-load-probe.mjs [--url http://127.0.0.1:5199] [--quality low,ultra] [--mbps 20]
//
// Needs a dev server (npx vite --port 5199). Headless Chromium draws in software: frame times compare only with
// each other; the network's times are the line's.
import { readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const base = arg('url', 'http://127.0.0.1:5199');
const mbps = Number(arg('mbps', '20'));
const exe = (await readdir('/opt/pw-browsers').catch(() => [])).filter((n) => /^chromium-\d+$/.test(n)).flatMap((n) => [`/opt/pw-browsers/${n}/chrome-linux/chrome`, `/opt/pw-browsers/${n}/chrome-linux64/chrome`]).find(existsSync);

for (const q of arg('quality', 'low,ultra').split(',')) {
  const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=4096'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript((qq) => {
    localStorage.setItem('tp-intro', '1');
    localStorage.setItem('tp-start', '"universe"');
    localStorage.setItem('tp-quality', qq);
    localStorage.setItem('tp-universe-ship', '"falcon"');
    window.__beltLog = [];
    const tick = () => {
      const f = window.__universeDebug?.rockFields?.find((x) => x.id === 'main-belt');
      if (f) {
        let worn = 0;
        f.field.group.traverse((o) => {
          if (o.isMesh && o.material?.normalMap) worn = Math.max(worn, o.geometry.index ? o.geometry.index.count / 3 : 0);
        });
        const last = window.__beltLog.at(-1);
        if (!last || last.worn !== worn) window.__beltLog.push({ at: Date.now(), worn });
      }
      setTimeout(tick, 50);
    };
    tick();
  }, q);
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: (mbps * 1e6) / 8, uploadThroughput: (10 * 1e6) / 8 });
  const files = new Map();
  page.on('request', (r) => r.url().includes('/models/universe/rocks/') && files.set(r.url().split('/').pop(), { asked: Date.now() }));
  page.on('requestfinished', async (r) => {
    const f = files.get(r.url().split('/').pop());
    if (!f) return;
    f.came = Date.now();
    f.bytes = (await r.sizes().catch(() => null))?.responseBodySize ?? null;
  });
  const t0 = Date.now();
  await page.goto(`${base}/?quality=${q}#/universe`, { waitUntil: 'domcontentloaded', timeout: 300000 });
  await page.waitForFunction(() => window.__universeDebug?.state?.model, null, { timeout: 600000, polling: 500 });
  const ready = Date.now() - t0;
  await page.waitForFunction(() => window.__beltLog.some((e) => e.worn > 0), null, { timeout: 600000, polling: 500 }).catch(() => {});
  await page.waitForTimeout(3000);
  const level = await page.evaluate(() => window.__universe?.()?.level ?? null).catch(() => null);
  const log = (await page.evaluate(() => window.__beltLog)).map((e) => ({ s: +((e.at - t0) / 1000).toFixed(1), heroTriangles: e.worn }));
  const into = await page.evaluate(async () => {
    const d = window.__universeDebug;
    await window.__universe().frames(2);
    // (Ceres where the solar system has it now: the dev server's own module, the page's)
    const { SOLAR_MINOR } = await import('/src/components/universe/solarSystem.js');
    const at = SOLAR_MINOR.find((b) => b.id === 'ceres').at;
    const f = d.rockFields.find((x) => x.id === 'main-belt');
    d.teleport(at[0] + 2500, at[1], at[2] + 2500);
    const t = performance.now();
    await window.__universe().frames(1);
    const first = performance.now() - t;
    const t2 = performance.now();
    await window.__universe().frames(3);
    const next = (performance.now() - t2) / 3;
    const info = d.renderer.info.render;
    return { ceres: at.map(Math.round), firstFrameMs: Math.round(first), nextFrameMs: Math.round(next), beltShown: f.field.group.visible, rocksShown: f.field.rocks.filter((_, i) => !f.frame.culled(i)).length, triangles: info.triangles };
  });
  const rocks = [...files].map(([file, f]) => ({ file, askedS: +((f.asked - t0) / 1000).toFixed(1), cameS: f.came ? +((f.came - t0) / 1000).toFixed(1) : null, kb: f.bytes ? Math.round(f.bytes / 1024) : null }));
  console.log(JSON.stringify({ quality: q, level, mbps, readyS: +(ready / 1000).toFixed(1), rocks, worn: log, into }, null, 1));
  await browser.close();
}
