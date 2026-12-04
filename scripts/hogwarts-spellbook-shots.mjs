/* global window */
// Hogwarts’ spellbook and the spells you find, pictured (docs/superpowers/
// specs/2026-12-03-hogwarts-spellbook-and-duels-design.md): the spellbook’s
// spells and its unlocks, a page hanging in the Shrieking Shack and the
// moment it’s read, and the duelling club with a found spell on its way.
// Each picture goes to OUT (docs/superpowers/evidence/hogwarts) as a small
// .webp; the world is booted with a save that has four spells found and the
// first dark spell’s achievement, so the book has something in it.
//
//   node scripts/hogwarts-spellbook-shots.mjs [book|unlocks|page|found|club|places|clubroom ...]
//
// `places` (not in the default run): every room with a page in it gone into
// once, the page looked at from a step and a half off, and the page's spot
// checked against the room's walls and furniture (the walk's own circles,
// rooms/host.js's solidsOf); then the three places found without a page
// (the Restricted Section's chained book, the forest's edge at night, the
// stone circle at dusk). One small picture each, in a contact sheet,
// places.webp, and a line each for what stands within reach of the page.
//
// VIEW (default 1280x800), TIER (default high), OUT. With BASE unset it starts
// its own Vite (the development hook, __HOGWARTS__, is development’s only).
// The container draws in software: the pictures are for looking at, not timing.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { findChromium, launchArgs, angleFor } from './lib/chromium.mjs';

const want = process.argv.slice(2);
const shoot = (id) => (!want.length && id !== 'places' && id !== 'clubroom') || want.includes(id);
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
      H.eye([p.x + 0.55, p.y + 0.12, p.z + 0.55], [p.x, p.y, p.z]);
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
  if (shoot('clubroom')) {
    // (the club in its own room: the Defence classroom's lesson door, then 1 for the first spell carried)
    await page.evaluate(() => window.__HOGWARTS__.room('defence'));
    await wait(3000);
    const r = await page.evaluate(async () => {
      const H = window.__HOGWARTS__;
      const door = (H.world.rooms.room.doors ?? []).find((d) => d.id === 'lesson:duel');
      door?.act?.();
      await new Promise((res) => setTimeout(res, 4000));
      H.cast('lumos');
      await new Promise((res) => setTimeout(res, 300));
      return { door: Boolean(door), lesson: H.lessons(), bolts: H.lessons()?.bolts ?? null };
    });
    console.log(`clubroom: ${JSON.stringify(r)}`);
    await save('club-room');
    await page.evaluate(() => window.__HOGWARTS__.world.out());
    await wait(1000);
  }

  if (shoot('places')) {
    const tiles = [];
    const tile = async (name) => tiles.push({ name, png: await page.screenshot() });
    // (the save's finds cleared, so every room has its page)
    await page.evaluate(() => {
      const g = window.__HOGWARTS__.world.grimoire;
      g.view().found.splice(0);
    });
    for (const id of ['shack', 'tunnel', 'requirement', 'potions', 'staircase', 'ravenclaw', 'owlery']) {
      await page.evaluate(() => window.__HOGWARTS__.world.out());
      await wait(800);
      await page.evaluate((r) => window.__HOGWARTS__.room(r), id);
      await wait(2500);
      const r = await page.evaluate(() => {
        const H = window.__HOGWARTS__;
        const room = H.world.rooms.room;
        const spot = (room.spots ?? []).find((p) => String(p.id).startsWith('page:'));
        if (!spot) return null;
        const m = H.world.scene.getObjectByName(spot.id);
        const p = m.getWorldPosition(m.position.clone());
        // (from where you come in, toward the page, a step and a half short of it)
        const s = room.spawn.at;
        const dx = spot.at[0] - s[0];
        const dz = spot.at[1] - s[2];
        const l = Math.hypot(dx, dz) || 1;
        H.eye([p.x - (dx / l) * 1.5, p.y + 0.3, p.z - (dz / l) * 1.5], [p.x, p.y, p.z]);
        // (how far the page stands from each wall and piece of furniture, in the room's frame: under 0 is inside it)
        const gap = (c) => {
          if (c.kind !== 'box') return Math.hypot(c.at[0] - spot.at[0], c.at[1] - spot.at[1]) - c.r;
          const t = -(c.turn ?? 0);
          const x = spot.at[0] - c.at[0];
          const z = spot.at[1] - c.at[1];
          const u = Math.abs(x * Math.cos(t) - z * Math.sin(t)) - c.w / 2;
          const v = Math.abs(x * Math.sin(t) + z * Math.cos(t)) - c.d / 2;
          return u > 0 || v > 0 ? Math.hypot(Math.max(u, 0), Math.max(v, 0)) : Math.max(u, v);
        };
        const gaps = (room.colliders ?? []).filter(Boolean).map(gap);
        return { id: spot.id, at: spot.at.map((v) => Math.round(v * 10) / 10), inside: gaps.filter((d) => d < 0).length, within30cm: gaps.filter((d) => d < 0.3).length, nearest: Math.round(Math.min(...gaps, 99) * 100) / 100 };
      });
      await wait(2000);
      console.log(`${id}: ${JSON.stringify(r)}`);
      await tile(id);
    }
    await page.evaluate(() => window.__HOGWARTS__.world.out());
    await wait(800);
    // the chained book; the forest's edge after dark; the stone circle at dusk
    await page.evaluate(() => window.__HOGWARTS__.room('library'));
    await wait(2500);
    await page.evaluate(() => window.__HOGWARTS__.view('restricted'));
    await wait(1500);
    await tile('library');
    await page.evaluate(() => window.__HOGWARTS__.world.out());
    await wait(800);
    for (const [name, at, look, hour] of [
      ['forest-edge', [-318, -258], [-340, -282], 22],
      ['stone-circle', [-212, -70], [-225, -82], 19],
    ]) {
      await page.evaluate(([a, l, h]) => {
        const H = window.__HOGWARTS__;
        H.time(h);
        H.place(a[0], a[1], Math.atan2(-(l[0] - a[0]), -(l[1] - a[1])));
      }, [at, look, hour]);
      await wait(3500);
      await tile(name);
    }
    const W = 320;
    const Hh = 200;
    const sheet = sharp({ create: { width: W * 4, height: Hh * 3, channels: 3, background: '#000' } }).composite(
      await Promise.all(tiles.map(async (t, i) => ({ input: await sharp(t.png).resize(W, Hh).toBuffer(), left: (i % 4) * W, top: Math.floor(i / 4) * Hh }))),
    );
    await sheet.webp({ quality: 72 }).toFile(`${out}/places.webp`);
    console.log(`${out}/places.webp: ${tiles.map((t) => t.name).join(', ')}`);
  }
} finally {
  if (errors.length) console.log('page errors:\n' + errors.join('\n'));
  await browser.close();
  await server?.close();
}
