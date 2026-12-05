/* global window */
// The outdoor audit: the grounds, the castle’s outside and Hogsmeade’s street, each stood at eye height
// (or a broom’s) at a few metres and at arm’s length, by day and at dusk, on each tier asked for; a
// picture with the HUD put away and the frame’s draws and triangles. Poses are [id, hour, eye, look]
// with eye [x, y|null, z] (null: 1.7 m over the ground); a pose whose id starts ‘village’ is taken in the
// Hogsmeade set (eye and look in its frame). Waits until the draw count holds still before a picture.
//
//   node scripts/hogwarts-outside-shots.mjs [pose ...]   (TIERS=high,low LABEL=shots SHOTS=lab/outside)
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { findChromium, launchArgs, angleFor } from './lib/chromium.mjs';

const P = (id, hour, eye, look) => ({ id, hour, eye, look });
export const POSES = [
  // the lawn where a player starts, looking at the castle and at the grass by their feet
  P('lawn', 15, [196, null, -14], [40, 70, -30]),
  P('lawnFeet', 15, [170, null, -30], [166, null, -27]),
  P('lawnDusk', 19.2, [196, null, -14], [40, 70, -30]),
  // the castle’s near walls, its porch and doors, the foot of a tower
  P('wall', 13, [128, null, -84], [78, 52, -76]),
  P('wallClose', 13, [96, null, -80], [88, 50, -80]),
  P('footClose', 14, [101, null, 33], [94.5, 44.5, 26]),
  P('doors', 16.5, [64, 45.7, 9], [50, 50, 8]),
  P('porch', 16.5, [58, 45.7, 12], [53, 46.5, 10]),
  P('courtyard', 14, [38, 45.7, -70], [62, 54, -44]),
  P('viaduct', 16, [101.5, 43, -144], [61, 52, -112]),
  P('viaductEnd', 19.5, [222, null, -236], [205, null, -222]),
  P('gateNight', 21.5, [101.5, 43, -144], [64, 48, -114]),
  P('porchNight', 21.5, [58, 45.7, 12], [53, 46.5, 10]),
  P('flagsClose', 15, [106, 84, -48], [90, 82, -64]),
  P('sproutDoor', 15, [151.6, null, 48.6], [153.6, null, 52.85]),
  P('stair', 15, [-4, 35.7, 40.2], [-42, 48, 34]),
  P('roofBroom', 15, [40, 110, 60], [-20, 80, -20]),
  P('towersBroom', 15, [150, 140, 40], [-40, 120, -60]),
  // the grounds
  P('forestEdge', 15, [-310, null, -255], [-340, null, -285]),
  P('treeClose', 15, [-318, null, -262], [-326, null, -270]),
  P('greenhouses', 15, [168, null, 52], [150, null, 35]),
  P('hut', 15, [-232, null, -215], [-256, null, -232]),
  P('paddock', 17, [-270, null, -236], [-290, null, -252]),
  P('stoneCircle', 15, [-205, null, -70], [-225, null, -82]),
  P('pitch', 15, [270, null, -10], [300, 10, -60]),
  P('willow', 15, [-118, null, -155], [-135, 6, -170]),
  P('boathouse', 15, [-10, null, 60], [-25, 2, 46]),
  P('shore', 19.2, [30, null, 445], [-6, 70, -40]),
  P('lakeNear', 15, [0, 3, 120], [-20, 0, 60]),
  P('lakeFar', 21.5, [4, 1.6, 300], [-8, 70, -40]),
  P('glen', 15, [384, null, -354], [448, null, -400]),
  P('station', 15, [530, null, -450], [546, null, -470]),
  // Hogsmeade’s street (the set’s frame)
  P('villageStreet', 15, null, null),
  P('villageDusk', 19.5, null, null),
];

const picked = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const poses = POSES.filter((p) => !picked.length || picked.includes(p.id));
const tiers = (process.env.TIERS ?? 'high,low').split(',');
const label = process.env.LABEL ?? 'shots';
const shots = process.env.SHOTS ?? 'lab/outside';
mkdirSync(shots, { recursive: true });
const { createServer } = await import('vite');
const port = Number(process.env.PORT ?? 5297);
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const base = `http://127.0.0.1:${port}`;
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), uncapped: true }) });
const rows = [];
const still = async (page) => {
  let last = -1;
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(1500);
    const c = await page.evaluate(() => window.__HOGWARTS__.state().calls);
    if (c === last) return c;
    last = c;
  }
  return last;
};
try {
  for (const tier of tiers) {
    const ctx = await browser.newContext({ viewport: { width: Number(process.env.W ?? 1440), height: Number(process.env.H ?? 900) }, deviceScaleFactor: 1 });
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
    page.on('pageerror', (e) => console.log(`  page error: ${String(e).slice(0, 200)}`));
    await page.goto(`${base}/?quality=${tier}#/hogwarts?at=lawn`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__HOGWARTS__ && window.__RUNTIME__?.status === 'on', null, { timeout: 600000 });
    await page.evaluate(() => {
      const rt = window.__RUNTIME__;
      rt?.quality?.reset?.();
      rt?.quality?.hold?.(36e5);
      rt?.gfx?.setRatio?.(rt.quality.ratioUnder(rt.current?.module?.ratio));
      rt?.current?.world?.lowerQuality?.(0);
    });
    let inVillage = false;
    for (const pose of poses) {
      const village = pose.id.startsWith('village');
      if (village && !inVillage) {
        await page.evaluate(() => window.__HOGWARTS__.room('hogsmeade'));
        inVillage = true;
      }
      await page.evaluate(
        ([p, v]) => {
          const H = window.__HOGWARTS__;
          H.time(p.hour);
          if (v) return;
          const g = (x, z) => H.world.grounds.groundAt(x, z);
          const e = [...p.eye];
          const l = [...p.look];
          H.place(e[0], e[2], 0);
          if (e[1] == null) e[1] = g(e[0], e[2]) + 1.7;
          if (l[1] == null) l[1] = g(l[0], l[2]) + 0.6;
          H.view(e, l);
        },
        [pose, village],
      );
      const calls = await still(page);
      // (and the ground's scans, which wait on the world's first frames since the deferred load: EXTRA seconds more)
      await page.waitForTimeout(Number(process.env.EXTRA ?? 20) * 1000);
      const s = await page.evaluate(() => window.__HOGWARTS__.state());
      const style = await page.addStyleTag({ content: 'header, nav, .hud, .hw-hud, [class*="hud"], .guide-fab, .tier-chip { visibility: hidden !important; }' });
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${shots}/${label}-${tier}-${pose.id}.png`, timeout: 180000 });
      await style.evaluate((el) => el.remove());
      const r = { tier, pose: pose.id, calls, triangles: s.triangles };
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
