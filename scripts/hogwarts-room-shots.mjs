/* global window */
// The castle's rooms from inside, stood at their named views (each room's
// `poses`, rooms/*.js) on each tier asked for: a picture with the HUD put
// away and the frame's draws and triangles as the renderer counted them, so
// a before and an after of the rooms' dressing can be laid side by side.
// The container draws in software: a frame is slow, so a run shoots only
// the views it is given.
//
//   node scripts/hogwarts-room-shots.mjs room:view [room:view ...]
//     (TIERS=high,low LABEL=before SHOTS=lab/rooms WAIT=7 HOUR=16)
//   e.g. node scripts/hogwarts-room-shots.mjs greatHall:doors staircase:shaft library:aisle
//   (or room:@x,y,z@x,y,z: an eye and where it looks in the room’s own frame, for a close-up)
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { findChromium, launchArgs, angleFor } from './lib/chromium.mjs';

const wanted = process.argv
  .slice(2)
  .filter((a) => !a.startsWith('--'))
  .map((a) => a.split(':'));
if (!wanted.length) {
  console.log('usage: node scripts/hogwarts-room-shots.mjs room:view [room:view ...]');
  process.exit(1);
}
const tiers = (process.env.TIERS ?? 'high').split(',');
const label = process.env.LABEL ?? 'shots';
const shots = process.env.SHOTS ?? 'lab/rooms';
const wait = Number(process.env.WAIT ?? 7) * 1000;
const hour = Number(process.env.HOUR ?? 16);
mkdirSync(shots, { recursive: true });
const { createServer } = await import('vite');
const port = Number(process.env.PORT ?? 5297);
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const base = `http://127.0.0.1:${port}`;
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), uncapped: true }) });
const rows = [];
try {
  for (const tier of tiers) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    ctx.setDefaultNavigationTimeout(240000);
    await ctx.addInitScript((q) => {
      const set = (k, v) => window.localStorage.setItem(k, v);
      set('tp-intro', '1');
      set('tp-3d', 'on');
      set('tp-sound', 'off');
      set('tp-tour', 'skipped');
      set('tp-worlds', JSON.stringify('load'));
      set('tp-software', JSON.stringify('on'));
      set('tp-quality', JSON.stringify(q));
      set('tp-hogwarts', JSON.stringify({ v: 1, data: { arrived: 1, house: 'gryffindor', sorted: 1 } }));
      window.__tpNoShaderChecks = true;
    }, tier);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.log(`  page error: ${String(e).slice(0, 300)}`));
    await page.goto(`${base}/?quality=${tier}#/hogwarts?at=lawn`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__HOGWARTS__ && window.__RUNTIME__?.status === 'on', null, { timeout: 600000 });
    await page.evaluate(() => {
      const rt = window.__RUNTIME__;
      rt?.quality?.reset?.();
      rt?.quality?.hold?.(36e5);
      rt?.gfx?.setRatio?.(rt.quality.ratioUnder(rt.current?.module?.ratio));
      rt?.current?.world?.lowerQuality?.(0);
    });
    await page.evaluate((h) => window.__HOGWARTS__.time(h), hour);
    let inRoom = null;
    for (const [room, view] of wanted) {
      if (room !== inRoom) {
        await page.evaluate((id) => window.__HOGWARTS__.room(id), room);
        inRoom = room;
        await page.waitForTimeout(wait);
      }
      // (a view of its own, in the room’s frame: room:@x,y,z@x,y,z, the eye and where it looks, for a close-up)
      const ok = await page.evaluate((v) => {
        const H = window.__HOGWARTS__;
        if (!v.startsWith('@')) return Boolean(H.view(v));
        const [at, look] = v.slice(1).split('@').map((t) => t.split(',').map(Number));
        const o = [0, -2000, 0];
        H.eye(at.map((x, i) => x + o[i]), look.map((x, i) => x + o[i]));
        return true;
      }, view);
      if (!ok) {
        console.log(`  ${room}:${view}: no such view`);
        continue;
      }
      await page.waitForTimeout(wait);
      const style = await page.addStyleTag({ content: 'header, nav, .hud, .hw-hud, [class*="hud"], .guide-fab, .tier-chip { visibility: hidden !important; }' });
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${shots}/${label}-${tier}-${room}-${view.replace(/[@,.]/g, '_')}.png`, timeout: 240000 });
      await style.evaluate((el) => el.remove());
      const s = await page.evaluate(() => ({ ...window.__HOGWARTS__.state(), info: window.__HOGWARTS__.info() }));
      const r = { tier, room, view, calls: s.calls, triangles: s.triangles, roomDraws: s.info?.draws ?? null, roomTris: s.info?.triangles ?? null };
      rows.push(r);
      console.log(JSON.stringify(r));
    }
    await ctx.close();
  }
} finally {
  writeFileSync(`${shots}/${label}.json`, `${JSON.stringify(rows, null, 1)}\n`);
  await browser.close();
  await server.close();
}
