/* global window, document */
// Hogwarts’ spellbook and the spells you find, pictured (docs/superpowers/
// specs/2026-12-03-hogwarts-spellbook-and-duels-design.md): the spellbook’s
// spells and its unlocks, a page hanging in the Shrieking Shack and the
// moment it’s read, and the duelling club with a found spell on its way.
// Each picture goes to OUT (docs/superpowers/evidence/hogwarts) as a small
// .webp; the world is booted with a save that has four spells found and the
// first dark spell’s achievement, so the book has something in it.
//
//   node scripts/hogwarts-spellbook-shots.mjs [book|unlocks|page|found|club ...]
//
// VIEW (default 1280x800), TIER (default high), OUT. With BASE unset it starts
// its own Vite (the development hook, __HOGWARTS__, is development’s only).
// The container draws in software: the pictures are for looking at, not timing.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { findChromium, launchArgs, angleFor } from './lib/chromium.mjs';

const want = process.argv.slice(2);
const shoot = (id) => !want.length || want.includes(id);
const [vw, vh] = (process.env.VIEW ?? '1280x800').split('x').map(Number);
const tier = process.env.TIER ?? 'high';
const out = process.env.OUT ?? 'docs/superpowers/evidence/hogwarts';
mkdirSync(out, { recursive: true });

let server = null;
let base = process.env.BASE;
if (!base) {
  const { createServer } = await import('vite');
  const port = Number(process.env.PORT ?? 5297);
  server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
  await server.listen();
  base = `http://127.0.0.1:${port}`;
}
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), uncapped: true }) });
const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
ctx.setDefaultTimeout(240000);
await ctx.addInitScript((q) => {
  const set = (k, v) => window.localStorage.setItem(k, v);
  set('tp-intro', '1');
  set('tp-3d', 'on');
  set('tp-sound', 'off');
  set('tp-tour', 'skipped');
  set('tp-worlds', JSON.stringify('load'));
  set('tp-software', JSON.stringify('on'));
  set('tp-quality', JSON.stringify(q));
  set('tp-achievements', JSON.stringify(['hp-sorted', 'hp-dark']));
  set('tp-hogwarts', JSON.stringify({ v: 1, data: { arrived: 1, house: 'ravenclaw', sorted: 1, learnt: ['patronus'], grimoire: { found: ['vinculum', 'murus', 'nocticula', 'mutesco'], light: 'nightshade' }, duels: { club: { won: 3, lost: 2 } } } }));
  window.__tpNoShaderChecks = true;
}, tier);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
const wait = (ms) => page.waitForTimeout(ms);
const save = async (name) => {
  const png = await page.screenshot();
  await sharp(png).webp({ quality: 78 }).toFile(`${out}/${name}.webp`);
  console.log(`${out}/${name}.webp`);
};
const menu = async (item) => {
  await page.locator('.hogwarts-menu .hud-btn').click();
  await page.getByRole('button', { name: item }).click();
};

try {
  await page.goto(`${base}/?quality=${tier}#/hogwarts?at=lawn`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__HOGWARTS__ && window.__RUNTIME__?.status === 'on', null, { timeout: 600000 });
  await page.evaluate(() => window.__RUNTIME__?.quality?.hold?.(36e5));
  await wait(4000);

  if (shoot('book')) {
    await menu('The spellbook');
    await page.locator('.hogwarts-book').waitFor();
    await wait(600);
    await save('spellbook-spells');
    if (shoot('unlocks')) {
      await page.getByRole('tab', { name: 'Unlocks' }).click();
      await wait(300);
      await save('spellbook-unlocks');
    }
    await page.keyboard.press('Escape');
  }

  if (shoot('page') || shoot('found')) {
    // (into the Shack: its page hanging by the piano, looked at from a step away)
    await page.evaluate(() => window.__HOGWARTS__.room('shack'));
    await wait(3000);
    await page.evaluate(() => {
      const H = window.__HOGWARTS__;
      const m = H.world.scene.getObjectByName('page:fulgur');
      const p = m.getWorldPosition(m.position.clone());
      H.eye([p.x + 1.4, p.y + 0.35, p.z + 1.4], [p.x, p.y, p.z]);
    });
    await wait(2500);
    if (shoot('page')) await save('find-page');
    if (shoot('found')) {
      await page.evaluate(() => {
        const H = window.__HOGWARTS__;
        H.world.rooms.room.use('page:fulgur');
        H.world.wand.visible(true);
      });
      await wait(1800);
      await save('find-read');
    }
    await page.evaluate(() => window.__HOGWARTS__.world.out());
    await wait(1500);
  }

  if (shoot('club')) {
    // (the club on the lawn, Vinculum on 1: cast, and caught on its way down the stage)
    await page.evaluate(() => window.__HOGWARTS__.lesson('duel'));
    await page.waitForFunction(() => window.__HOGWARTS__.lessons()?.round != null || window.__HOGWARTS__.lessons()?.active, null, { timeout: 60000 }).catch(() => {});
    await wait(4000);
    await page.evaluate(() => window.__HOGWARTS__.cast('lumos'));
    await wait(380);
    await save('club-vinculum');
  }
} finally {
  if (errors.length) console.log('page errors:\n' + errors.join('\n'));
  await browser.close();
  await server?.close();
}
