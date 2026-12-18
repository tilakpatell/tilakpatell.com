/* global window, document */
// Two phones at every way into a station (scripts/stations-ux-shots.mjs: the surface phones): a phone uses the
// Classic site only, upright and on its side, and must stop there before anything of the universe loads (the
// decision 2026-12-05-phones-stay-on-the-classic-site; public/phone.js's rule). Each way is opened on scripts/lib/
// devices.mjs's two phones (and the larger one on its side), and the run writes where the page ended, whether a scene's
// canvas was made, and every file of the universe the phone fetched (its modules, its models and maps): a hole is a
// fault reported, never fixed here. The phone's own size is the run's, whatever --sizes says.
import { chromium } from 'playwright-core';
import { DEVICES } from '../../devices.mjs';
import { adapterFor, angleFor, findChromium, launchArgs } from '../../chromium.mjs';

// (what of the universe a phone must never fetch: its modules and its scene's files)
const UNIVERSE = /\/src\/components\/(universe|galaxy)\/|\/models\/universe\/|\/textures\/universe\/|\.glb(\?|$)|\.ktx2(\?|$)|universe-[\w-]+\.js/;

export async function run(ctx) {
  const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
  ctx.adopt(browser);
  const ways = [
    ['direct-link', '/#/universe', {}],
    ['saved-visit', '/', { 'tp-intro': '1', 'tp-start': '"universe"', 'tp-universe-where': JSON.stringify({ x: 0, y: 0, z: 0, at: 'terminal' }) }],
    ['test-address', '/?quality=low#/universe', { 'tp-intro': '1', 'tp-software': '"on"', 'tp-map3d': 'force', 'tp-worlds': '"load"' }],
    ['station-link', '/#/terminal', {}],
    ['from-classic', '/#/projects', { 'tp-intro': '1' }],
  ];
  for (const id of ['phone-small', 'phone', 'phone-landscape']) {
    const d = DEVICES.find((x) => x.id === id);
    const phone = id === 'phone-landscape' ? 'phone' : id;
    for (const [way, path, store] of ways) {
      // (the larger phone on its side, at the ways a station is reached by straight away)
      if (id === 'phone-landscape' && !['direct-link', 'station-link'].includes(way)) continue;
      const c = await browser.newContext({ viewport: { width: d.width, height: d.height }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, userAgent: d.ua });
      await c.addInitScript((s) => Object.entries(s).forEach(([k, v]) => window.localStorage.setItem(k, v)), store);
      const page = await c.newPage();
      const fetched = [];
      page.on('request', (r) => UNIVERSE.test(new URL(r.url()).pathname + new URL(r.url()).search) && fetched.push(new URL(r.url()).pathname));
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e.message ?? e).slice(0, 160)));
      await page.goto(`${ctx.url}${path}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
      await page.waitForTimeout(6000 * ctx.patience);
      let pressed = null;
      if (way === 'from-classic') {
        // the classic page's way into the universe: whichever control names it
        pressed = await page.evaluate(() => {
          const b = [...document.querySelectorAll('a, button')].find((e) => /universe/i.test(`${e.innerText} ${e.getAttribute('aria-label') ?? ''}`) && e.getBoundingClientRect().width > 0);
          if (!b) return null;
          b.click();
          return (b.innerText || b.getAttribute('aria-label') || '').trim().slice(0, 60);
        });
        await page.waitForTimeout(6000 * ctx.patience);
      }
      await ctx.use(page, errors);
      const where = await page.evaluate(() => ({ hash: window.location.hash, canvases: [...document.querySelectorAll('canvas')].filter((x) => x.width * x.height > 40000).length, card: Boolean(document.querySelector('[class*="big-screen"], [class*="handheld"], [data-handheld]')) }));
      const state = `${phone}-${way}${id === 'phone-landscape' ? '-side' : ''}`;
      // (a module of the universe's code is not its scene: the shell's own providers live under universe/ too, and a
      // dev server serves every module apart where a build bundles them; the models and maps are the scene's)
      const all = [...new Set(fetched)];
      const scene = all.filter((f) => /\.(glb|ktx2|webp|png|jpe?g|hdr|exr|bin)$/.test(f));
      await ctx.shot('phones', state, { device: id, path, pressed, ...where, modules: all.filter((f) => !scene.includes(f)).length, scene, held: where.canvases === 0 && scene.length === 0 });
      if (way === 'from-classic' && !pressed) ctx.note(`${state}: no control on the classic page names the universe`);
      if (where.canvases > 0 || scene.length) ctx.note(`${state}: NOT held at Classic: ${where.canvases} scene canvas(es), ${scene.length} of the scene's files fetched (${scene.slice(0, 4).join(', ')})`);
      else if (all.length) ctx.note(`${state}: held at Classic (no canvas, none of the scene's files); ${all.length} modules under src/components/universe or galaxy fetched by the dev server (${all.slice(0, 3).join(', ')}…), which a build bundles otherwise`);
      await c.close();
    }
  }
}
