/* global window */
// The castle from outside, stood at the four poses its skyline is judged
// from (the far shore at dusk, a boat mid-lake at night, the lawn by day,
// the great doors) and the arrival’s boats, on each tier asked for: a
// picture with the HUD put away, the frame’s draws and triangles read after
// a rendered frame with the pose held still, and the frame times’ spread.
// The container draws in software: its times compare one run with the
// next, never a claim about a real chip.
//
//   node scripts/hogwarts-castle-shots.mjs [pose ...]   (TIERS=high,low LABEL=before SHOTS=lab/castle SECS=6)
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { summarise } from './lib/perf-stats.mjs';
import { recorder } from './lib/perf-recorder.mjs';
import { findChromium, launchArgs, angleFor } from './lib/chromium.mjs';

const POSES = [
  { id: 'boats', visit: 'first', go: () => window.__HOGWARTS__.arrive('boats') },
  {
    id: 'shore',
    visit: 'sorted',
    go: () => {
      const H = window.__HOGWARTS__;
      H.time(19.2);
      H.place(30, 445, 0);
      H.view([30, H.world.grounds.groundAt(30, 445) + 1.7, 445], [-6, 70, -40]);
    },
  },
  {
    id: 'boatNight',
    visit: 'sorted',
    go: () => {
      const H = window.__HOGWARTS__;
      H.time(21.5);
      H.place(30, 445, 0);
      H.view([4, 1.6, 225], [-8, 62, -40]);
    },
  },
  {
    id: 'lawn',
    visit: 'sorted',
    go: () => {
      const H = window.__HOGWARTS__;
      H.time(15);
      H.go('lawn');
      H.view([196, H.world.grounds.groundAt(196, -14) + 1.7, -14], [40, 70, -30]);
    },
  },
  {
    id: 'doors',
    visit: 'sorted',
    go: () => {
      const H = window.__HOGWARTS__;
      H.time(16.5);
      H.place(84, 10, Math.PI / 2);
      H.view([84, H.world.grounds.groundAt(84, 10) + 1.7, 10], [40, 62, 2]);
    },
  },
  // close-ups: the great doors at arm’s length, the east tower’s foot where it meets the east range, the Great Hall’s roof
  {
    id: 'doorsClose',
    visit: 'sorted',
    go: () => {
      const H = window.__HOGWARTS__;
      H.time(16.5);
      H.place(56, 9, Math.PI / 2);
      H.view([55.2, 45.6, 9.2], [50.2, 47.4, 8]);
    },
  },
  {
    id: 'foot',
    visit: 'sorted',
    go: () => {
      const H = window.__HOGWARTS__;
      H.time(15);
      H.place(104, 12, 0);
      H.view([104, H.world.grounds.groundAt(104, 12) + 1.7, 12], [90, 52, 28]);
    },
  },
  {
    id: 'roof',
    visit: 'sorted',
    go: () => {
      const H = window.__HOGWARTS__;
      H.time(15);
      H.place(30, 445, 0);
      H.view([18, 96, 52], [-14, 78, 12]);
    },
  },
  // the long east curtain wall from the lawn by day: where a scan’s repeat would show if anything did
  {
    id: 'wall',
    visit: 'sorted',
    go: () => {
      const H = window.__HOGWARTS__;
      H.time(13);
      H.place(128, -84, 0);
      H.view([128, H.world.grounds.groundAt(128, -84) + 1.7, -84], [78, 52, -76]);
    },
  },
  // the far castle from a boat at night past the far cut’s line (300 m on high), six frames a metre apart
  // across the line of sight: the thin spires and the lit windows looked at for crawl
  {
    id: 'drift',
    visit: 'sorted',
    go: () => {
      const H = window.__HOGWARTS__;
      H.time(21.5);
      H.place(30, 445, 0);
      H.view([6, 1.6, 300], [-8, 70, -40]);
    },
    frames: [0, 1, 2, 3, 4, 5].map((k) => [6 + k, 1.6, 300]),
    look: [-8, 70, -40],
  },
];

// where a player stands at the castle, eye-high (1.7 m over what is under them): the courtyard, the terrace,
// both bridges, the boathouse stair's top landing, the foot of the east range and its tower, the great doors
// by day and at night. `eye` [x, y, z] (y null: the ground's), `look` the point looked at, `hour`.
const stand = (id, hour, eye, look) => ({
  id,
  visit: 'sorted',
  go: new Function(`const H = window.__HOGWARTS__; const e = ${JSON.stringify(eye)}; H.time(${hour}); H.place(e[0], e[2], 0);
    if (e[1] == null) e[1] = H.world.grounds.groundAt(e[0], e[2]) + 1.7; H.view(e, ${JSON.stringify(look)});`),
});
POSES.push(
  stand('courtyard', 14, [38, 45.7, -70], [62, 54, -44]),
  stand('terrace', 15, [-44, 45.7, 31], [-14, 60, 16]),
  stand('viaduct', 16, [101.5, 43, -144], [61, 52, -112]),
  stand('covered', 15, [-150, 43.4, -68], [-114, 51, -59]),
  stand('stair', 15, [-4, 35.7, 40.2], [-42, 48, 34]),
  stand('eastFoot', 14, [104, null, 50], [82, 52, 30]),
  stand('doorsDay', 16.5, [64, 45.7, 9], [50, 50, 8]),
  stand('doorsNight', 21.5, [64, 45.7, 9], [50, 50, 8]),
  // (and at arm’s length: a Great Hall window from the terrace, a grotesque from the parapet’s height, the
  // courtyard’s flags, a lantern at the great doors by night, a vane, the east tower’s foot in the grass)
  stand('glassClose', 15, [-26, 53, 28], [-20, 55, 22]),
  stand('gargoyle', 15, [-32, 68, 30.5], [-27, 69, 23.4]),
  stand('pavingClose', 14, [36.5, 45.6, -44], [42, 44, -49]),
  stand('pavingLate', 14.75, [36.5, 45.6, -44], [42, 44, -49]),
  stand('lanternNight', 21.5, [57.5, 46.2, 13.8], [53.8, 47, 11.4]),
  stand('vane', 15, [-76, 207, -78], [-82, 205.5, -86]),
  stand('footClose', 14, [101, null, 33], [94.5, 44.5, 26]),
  // (on the curtain wall’s walk by the Astronomy Tower, where a broom lands: its merlons and its paving at arm’s length)
  stand('wallWalk', 14, [-106, 61.8, -67.5], [-94, 59.6, -76.4]),
);

const picked = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const poses = POSES.filter((p) => !picked.length || picked.includes(p.id));
const tiers = (process.env.TIERS ?? 'high,low').split(',');
const label = process.env.LABEL ?? 'shots';
const shots = process.env.SHOTS ?? 'lab/castle';
const secs = Number(process.env.SECS ?? 6);
mkdirSync(shots, { recursive: true });
const { createServer } = await import('vite');
const port = Number(process.env.PORT ?? 5296);
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const base = `http://127.0.0.1:${port}`;
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), uncapped: true }) });
const rows = [];
try {
  for (const tier of tiers)
    for (const visit of ['first', 'sorted']) {
      const stood = poses.filter((p) => p.visit === visit);
      if (!stood.length) continue;
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
      ctx.setDefaultNavigationTimeout(240000);
      await ctx.addInitScript(
        ([q, sorted]) => {
          const set = (k, v) => window.localStorage.setItem(k, v);
          set('tp-intro', '1');
          set('tp-3d', 'on');
          set('tp-sound', 'off');
          set('tp-tour', 'skipped');
          set('tp-worlds', JSON.stringify('load'));
          set('tp-software', JSON.stringify('on'));
          set('tp-quality', JSON.stringify(q));
          if (sorted) set('tp-hogwarts', JSON.stringify({ v: 1, data: { arrived: 1, house: 'gryffindor', sorted: 1 } }));
          window.__tpNoShaderChecks = true;
        },
        [tier, visit === 'sorted'],
      );
      await ctx.addInitScript(recorder);
      const page = await ctx.newPage();
      page.on('pageerror', (e) => console.log(`  page error: ${String(e).slice(0, 200)}`));
      await page.goto(`${base}/?quality=${tier}#/hogwarts?at=${visit === 'first' ? 'station' : 'lawn'}`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__HOGWARTS__ && window.__RUNTIME__?.status === 'on', null, { timeout: 600000 });
      await page.evaluate(() => {
        const rt = window.__RUNTIME__;
        rt?.quality?.reset?.();
        rt?.quality?.hold?.(36e5);
        rt?.gfx?.setRatio?.(rt.quality.ratioUnder(rt.current?.module?.ratio));
        rt?.current?.world?.lowerQuality?.(0);
      });
      for (const pose of stood) {
        await page.evaluate(pose.go);
        await page.waitForTimeout(9000);
        const a = await page.evaluate(() => window.performance.now());
        await page.waitForTimeout(secs * 1000);
        const b = await page.evaluate(() => window.performance.now());
        const data = await page.evaluate(() => window.__probe.take());
        const row = summarise({ ...data, marks: [[pose.id, a], ['end', b]] })[0] ?? {};
        const s = await page.evaluate(() => window.__HOGWARTS__.state());
        const style = await page.addStyleTag({ content: 'header, nav, .hud, .hw-hud, [class*="hud"], .guide-fab, .tier-chip { visibility: hidden !important; }' });
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${shots}/${label}-${tier}-${pose.id}.png`, timeout: 180000 });
        // (a drift: the same look from each of its eyes in turn, a picture each, two frames drawn between)
        for (const [i, eye] of (pose.frames ?? []).entries()) {
          await page.evaluate(([at, look]) => window.__HOGWARTS__.view(at, look), [eye, pose.look]);
          await page.waitForTimeout(2500);
          await page.screenshot({ path: `${shots}/${label}-${tier}-${pose.id}-${i}.png`, timeout: 180000 });
        }
        await style.evaluate((el) => el.remove());
        const r = { tier, pose: pose.id, draws: row.draws ?? s.calls, ktris: row.ktris, calls: s.calls, triangles: s.triangles, p50: row.p50, p95: row.p95 };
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
