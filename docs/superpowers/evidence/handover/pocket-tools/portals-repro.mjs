/* global window, document */
// Reproduce the crossings as a visitor meets them: node portals-repro.mjs --url http://127.0.0.1:5199 --quality high --out <dir> --only jump,rift
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/home/user/tilakpatell.com/');
const { chromium } = require('playwright-core');
const sharp = require('sharp');
const arg = (n, f) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : f;
};
const BASE = arg('url', 'http://127.0.0.1:5199');
const QUALITY = arg('quality', 'high');
const OUT = arg('out', '/tmp/claude-0/s/064714361282/scratchpad/repro');
const ONLY = arg('only', 'jump,rift').split(',');
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=4096'] });
const fresh = async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await ctx.addInitScript((q) => {
    window.localStorage.setItem('tp-intro', '1');
    window.localStorage.setItem('tp-start', '"universe"');
    window.localStorage.setItem('tp-tour', '"skipped"');
    window.localStorage.setItem('tp-universe-ship', '"falcon"');
    window.localStorage.setItem('tp-worlds', JSON.stringify('load'));
    window.localStorage.setItem('tp-software', JSON.stringify('on'));
    window.localStorage.setItem('tp-quality', JSON.stringify(q));
  }, QUALITY);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`PAGEERROR ${String(e.message ?? e)}`));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|favicon|net::ERR/i.test(m.text()) && errors.push(m.text().slice(0, 300)));
  return { ctx, page, errors };
};
const shot = async (page, name) => {
  const png = await page.screenshot({ timeout: 300000 }).catch(() => null);
  if (png) await sharp(png).jpeg({ quality: 80 }).toFile(`${OUT}/${name}-${QUALITY}.jpg`);
};
const upMap = async (page) => {
  await page.goto(`${BASE}/?quality=${QUALITY}&calibrate=off#/universe`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.__universeDebug?.state?.ship && window.__universe), null, { timeout: 600000, polling: 500 });
  await page.waitForFunction(() => !document.querySelector('.loading-veil') || document.querySelector('.loading-veil.is-done'), null, { timeout: 600000, polling: 500 }).catch(() => {});
  await page.waitForTimeout(5000);
};
const look = (page) =>
  page.evaluate(() => {
    const d = window.__universeDebug;
    const u = (() => {
      try {
        return window.__universe?.();
      } catch {
        return null;
      }
    })();
    const s = d?.state?.ship;
    return {
      hash: window.location.hash,
      canvases: [...document.querySelectorAll('canvas')].map((c) => `${c.className || c.id || 'canvas'}:${c.width}x${c.height}`).join(' '),
      ship: s ? [Math.round(s.x), Math.round(s.y), Math.round(s.z), Math.round(s.speed ?? 0)] : null,
      jump: u?.jump ?? null,
      auto: d?.state?.auto?.id ?? null,
      curve: Boolean(window.__CURVE__?.state),
      curveShip: window.__CURVE__?.state?.ship ? [Math.round(window.__CURVE__.state.ship.x), Math.round(window.__CURVE__.state.ship.z)] : null,
      galaxy: Boolean(window.__galaxyDebug?.state),
      note: d?.state?.note?.text ?? null,
      veil: document.querySelector('.loading-veil')?.className ?? null,
    };
  });
const watch = async (page, errors, label, secs, done) => {
  let last = '';
  for (let t = 0; t <= secs; t += 2) {
    const s = await look(page).catch((e) => ({ err: String(e).slice(0, 120) }));
    const line = JSON.stringify(s);
    if (line !== last) console.log(`[${label} ${String(t).padStart(3)}s]`, line);
    last = line;
    if (t % 10 === 0) await shot(page, `${label}-${String(t).padStart(3, '0')}`);
    if (done?.(s)) {
      await page.waitForTimeout(4000);
      await shot(page, `${label}-done`);
      console.log(`[${label}] DONE at ${t}s`, JSON.stringify(await look(page).catch(() => null)));
      break;
    }
    await page.waitForTimeout(2000);
  }
  if (errors.length) console.log(`[${label}] errors`, [...new Set(errors)].slice(0, 10));
};

if (ONLY.includes('jump')) {
  const { ctx, page, errors } = await fresh();
  await upMap(page);
  const target = await page.evaluate(() => {
    const d = window.__universeDebug;
    const s = d.state.ship;
    const far = [...d.wonders].map((w) => ({ id: w.id, dist: Math.hypot(w.at[0] - s.x, w.at[1] - s.y, w.at[2] - s.z), at: w.at })).sort((a, b) => b.dist - a.dist);
    return far.find((w) => w.dist < 30000) ?? far[far.length - 1];
  });
  console.log('[jump] to', JSON.stringify(target), 'from', JSON.stringify((await look(page)).ship));
  const ok = await page.evaluate((id) => window.__universeDebug.travel(id, 'hyper'), target.id);
  console.log('[jump] travel returned', ok);
  await watch(page, errors, 'jump', 150, (s) => s.ship && Math.hypot(s.ship[0] - target.at[0], s.ship[1] - target.at[1], s.ship[2] - target.at[2]) < 1200 && !s.jump && !/hyperspace-canvas/.test(s.canvases));
  await ctx.close();
}

if (ONLY.includes('rift')) {
  const { ctx, page, errors } = await fresh();
  await upMap(page);
  const at = await page.evaluate(() => {
    const d = window.__universeDebug;
    const w = d.wonders.find((x) => x.id === 'rmportal');
    d.teleport(w.at[0] + 260, w.at[1] + 10, w.at[2] + 200, 0, 0);
    return w.at;
  });
  await page.waitForTimeout(4000);
  console.log('[rift] portal at', at, 'travel', await page.evaluate(() => window.__universeDebug.travel('rmportal')));
  await watch(page, errors, 'rift', 240, (s) => s.curve && /curve/.test(s.hash) && /is-done/.test(s.veil ?? 'is-done'));
  // and home again: the Curve's own way out
  if (await page.evaluate(() => Boolean(window.__CURVE__?.state))) {
    await page.waitForTimeout(8000);
    const keys = await page.evaluate(() => Object.keys(window.__CURVE__));
    console.log('[home] curve hooks', keys.join(','));
    await page.keyboard.press('u').catch(() => {});
    await watch(page, errors, 'home', 240, (s) => /universe/.test(s.hash) && s.ship && !s.curve);
  }
  await ctx.close();
}
await browser.close();
