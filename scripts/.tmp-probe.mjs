/* global window */
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.addInitScript(() => { for (const [k, v] of [['tp-intro', '1'], ['tp-start', '"home"'], ['tp-worlds', '"load"'], ['tp-software', '"on"']]) window.localStorage.setItem(k, v); });
const page = await ctx.newPage();
await page.goto(`${process.env.BASE}/?quality=mid#/c-137`, { waitUntil: 'domcontentloaded', timeout: 600000 });
await page.waitForFunction(() => window.__C137__?.goto && window.__C137__.ready(), null, { timeout: 600000, polling: 500 });
await page.waitForTimeout(6000);
console.log(JSON.stringify(await page.evaluate(() => { const a = window.__C137__.api; const st = a.stage; return { info: a.info(), passes: st.composer.passes.map((p) => [p.constructor.name, p.enabled, p.renderToScreen]), size: st.size, ratio: st.ratio, fov: st.camera.fov, quality: st.quality }; })));
await browser.close();
