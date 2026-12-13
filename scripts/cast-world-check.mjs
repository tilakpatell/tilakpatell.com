/* global window */
// The living cast in a hand-made world, checked in a browser (lane F): a
// world is opened, someone in it is met through the world's dev hook, the
// world is left (so it writes the visit), the page is loaded afresh, and the
// same person is met again and must say the line that remembers the first
// meeting. Each world is a recipe in scripts/cast-world/<world>.mjs:
//
//   { route, before?: () => void (run in the page before its code), ready: () => boolean (run in the page), meet(page) → met,
//     again(page, met) → { said: [text], expect: [text] } }
//
// Passes when what was said the second time holds one of `expect`, the save
// (tp-cast-v1) holds the person after the first visit, and nothing errored.
// With the dev server up:
//
//   node scripts/cast-world-check.mjs <world …>     (every recipe when none is named)
//
// BASE sets the dev server (default http://127.0.0.1:5197), CHROME the
// browser (else the sandbox's Chromium), W and H the window (1280 × 720: the
// worlds are not on phones), OUT a folder for a screenshot of each meeting.
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const BASE = process.env.BASE ?? 'http://127.0.0.1:5197';
const W = Number(process.env.W ?? 1280);
const H = Number(process.env.H ?? 720);
const OUT = process.env.OUT ?? null;
const recipes = join(here, 'cast-world');
const asked = process.argv.slice(2);
const worlds = asked.length ? asked : readdirSync(recipes).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4));
if (OUT) mkdirSync(OUT, { recursive: true });

const exe = [process.env.CHROME, '/opt/pw-browsers/chromium', '/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find((p) => p && existsSync(p));
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const failed = [];

for (const world of worlds) {
  const recipe = await import(join(recipes, `${world}.mjs`));
  // one context a world: its storage lives across the reload, and starts empty
  const ctx = await browser.newContext({ viewport: { width: W, height: H } });
  await ctx.addInitScript(() => {
    try {
      window.localStorage.setItem('tp-intro', '1');
      window.localStorage.setItem('tp-start', '"home"');
      window.localStorage.setItem('tp-worlds', '"load"');
      window.localStorage.setItem('tp-software', '"on"');
    } catch {
      /* about:blank has no storage */
    }
  });
  // a recipe's own setup, run before the page's code (about:blank's storage refuses: let it)
  if (recipe.before) await ctx.addInitScript(`try { (${recipe.before.toString()})(); } catch { /* about:blank */ }`);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // (not the blank page between loads: a fetch the last page left in flight can fail there, the world's or not)
  page.on('console', (m) => m.type() === 'error' && page.url() !== 'about:blank' && !m.text().startsWith('Failed to load resource') && errors.push(m.text()));
  const open = async () => {
    await page.goto('about:blank');
    await page.goto(`${BASE}/${recipe.route}`, { waitUntil: 'domcontentloaded' });
    // (a world behind a page of its own: the recipe's way in)
    if (recipe.enter) await recipe.enter(page);
    await page.waitForFunction(recipe.ready, null, { timeout: 600000, polling: 500 });
  };
  try {
    await open();
    const met = await recipe.meet(page);
    if (OUT) await page.screenshot({ path: `${OUT}/${world}-first.png` });
    // leaving the world writes the visit
    await page.goto('about:blank');
    // (the home page loaded whole before it is left, or its own icon's fetch fails from the blank page after)
    await page.goto(`${BASE}/`, { waitUntil: 'load' });
    const saved = await page.evaluate(() => window.localStorage.getItem('tp-cast-v1') ?? '');
    const kept = saved.includes(JSON.stringify(met.id));
    await open();
    const { said, expect } = await recipe.again(page, met);
    if (OUT) await page.screenshot({ path: `${OUT}/${world}-again.png` });
    const heard = said.find((t) => expect.includes(t));
    console.log(`${world}: met ${met.id}${met.name ? ` (${met.name})` : ''}; saved ${kept ? 'yes' : 'NO'}; again said ${heard ? `“${heard}”` : `nothing remembered (${JSON.stringify(said)})`}`);
    if (!kept) failed.push(`${world}: ${met.id} not in the save after leaving`);
    if (!heard) failed.push(`${world}: no remembered line the second time`);
  } catch (e) {
    failed.push(`${world}: ${e.message}`);
  }
  if (errors.length) failed.push(`${world}: ${errors.length} page error(s): ${errors.slice(0, 3).join(' | ')}`);
  await ctx.close();
}

await browser.close();
if (failed.length) {
  console.error(`\n${failed.length} failed:\n  ${failed.join('\n  ')}`);
  process.exit(1);
}
console.log(`\n${worlds.length} world(s): each remembered.`);
