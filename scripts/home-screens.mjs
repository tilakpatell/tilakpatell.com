/* global window, document */
// The pictures of the six home stations' pages (the site's own pages round the
// sun on the universe map): what plays on each station's screen as you walk up
// to it (src/components/universe/places/homeDress.js), and what lies over the
// change as you go through it into the page (WayCover.jsx's 'screen'). Each
// page in the light and the dark mode, at a desktop's width, from its top down
// to as much of it as one picture holds (2048 px), so the screen goes down its
// first few screens; and a half-size copy for the lower tiers (-sm).
//
// With the dev server up (npx vite --port 5173):
//   node scripts/home-screens.mjs [ids, comma-separated]
//   out: public/textures/universe/home/<id>-<mode>.webp and <id>-<mode>-sm.webp
//   W (1280), H (800: the window, the first screen), PORT (5173), CHROME
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const PAGES = { home: '/home', experience: '/experience', projects: '/projects', resume: '/resume', contact: '/contact', terminal: '/terminal' };
const ids = (process.argv[2] ?? Object.keys(PAGES).join(',')).split(',');
const W = Number(process.env.W ?? 1280);
const H = Number(process.env.H ?? 800);
const TALL = 2048; // px: the most of a page one picture holds (a texture's side, desktop: docs/health/RULES.md)
const OUT = 'public/textures/universe/home';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium' });
const errors = [];
try {
  for (const mode of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: 'reduce', colorScheme: mode });
    await ctx.addInitScript((m) => {
      window.localStorage.setItem('tp-intro', '1');
      window.localStorage.setItem('tp-start', '"home"');
      window.localStorage.setItem('tp-tour', '"skipped"');
      window.localStorage.setItem('tp-mode', m);
      window.localStorage.setItem('tp-guide-seen', '1');
    }, mode);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${mode}: ${e}`));
    for (const id of ids) {
      const to = PAGES[id];
      if (!to) throw new Error(`no page for ${id}`);
      await page.goto(`http://localhost:${process.env.PORT ?? 5173}/#${to}`, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      // (what floats over a page at its first visit, and isn't the page: the guide's button and its nudge, a toast)
      await page.addStyleTag({ content: '.guide-btn, .guide-nudge, .notice, .home-landed { display: none !important; } * { caret-color: transparent !important; }' });
      await page.evaluate(() => window.scrollTo(0, 0));
      // (the page's own lazy pictures brought in, down as far as the picture goes)
      for (let y = 0; y < TALL; y += H) await page.evaluate((to) => window.scrollTo(0, to), y), await page.waitForTimeout(250);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(600);
      const tall = Math.min(TALL, await page.evaluate(() => document.documentElement.scrollHeight));
      const png = await page.screenshot({ fullPage: true, clip: { x: 0, y: 0, width: W, height: tall } });
      const base = `${OUT}/${id}-${mode}`;
      await sharp(png).webp({ quality: 80, effort: 6 }).toFile(`${base}.webp`);
      await sharp(png).resize({ width: Math.round(W / 2) }).webp({ quality: 78, effort: 6 }).toFile(`${base}-sm.webp`);
      console.log(`${id} ${mode}: ${W}×${tall}`);
    }
    await ctx.close();
  }
} finally {
  await browser.close();
}
if (errors.length) console.log(`page errors:\n${errors.slice(0, 10).join('\n')}`);
