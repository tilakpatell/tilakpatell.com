/* global window, document */
// The walk: each screen of the game that is not a fight, opened and used by one hand alone (keys, an Xbox pad, a
// DualSense, a tablet's touch), and what happened written down as data. It changes nothing and judges by the rules
// in scripts/lib/game-ui-walk/rules.mjs (tested); a finding is not a failure: it exits 1 only when a surface failed
// to open or the run threw. Software GL here: its milliseconds compare surfaces with each other, never the site's
// speed. The evidence: docs/superpowers/evidence/game-ui/2026-12-17-the-walk.md.
//
// With the dev server up (npx vite --port 5173):
//   node scripts/game-ui-walk.mjs                         every surface, every hand
//   node scripts/game-ui-walk.mjs --surfaces esc-map --hands keys,touch
// PORT for another port; OUT for the report's folder (lab/game-ui-walk/ by default): game-ui-walk.json (a row a
// surface, hand, size and rule) and game-ui-walk.md (a table a surface).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, openPage } from './lib/game-ui-walk/open.mjs';
import { markdown, plan, tally } from './lib/game-ui-walk/report.mjs';
import { wordsTable } from './lib/game-ui-walk/rules.mjs';
import { keysWalk, padWalk, touchWalk, words } from './lib/game-ui-walk/surfaces/esc-menu.mjs';
import { sheetWalk } from './lib/game-ui-walk/surfaces/shell.mjs';
import { escLockWalk, escPaletteWalk, spyEscape } from './lib/game-ui-walk/surfaces/esc-lock.mjs';

// the shell's sheets over a place, each by the hand: rows of every sheet in turn, the page reloaded between none
const sheets = (names) => async (page, ctx) => {
  const hand = ctx.hand === 'xbox' || ctx.hand === 'dualsense' ? 'pad' : ctx.hand;
  const family = ctx.hand === 'dualsense' ? 'playstation' : ctx.hand === 'xbox' ? 'xbox' : 'generic';
  const rows = [];
  for (const n of names) {
    const r = await sheetWalk(page, ctx, n, { hand, family });
    rows.push(...r.rows.map((x) => ({ ...x, value: x.value })));
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(500);
  }
  return { rows };
};
const SHEET_HANDS = (names) => ({ keys: sheets(names), xbox: sheets(names), dualsense: sheets(names), touch: sheets(names) });

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1]?.split(',') : null;
};
const jobs = plan({ surfaces: arg('surfaces') ?? undefined, hands: arg('hands') });
const OUT = process.env.OUT ?? 'lab/game-ui-walk';
mkdirSync(OUT, { recursive: true });

// each surface: where it is, how to wait for it, and its walk by each hand
const SURFACE = {
  'esc-map': {
    route: '#/universe',
    place: 'the universe map',
    ready: (page) => page.waitForFunction(() => window.__universeDebug?.state?.ship && !window.__universeDebug.state.jump && document.querySelector('.hud-pause-chip'), null, { timeout: 400000, polling: 500 }),
    walk: { keys: keysWalk, xbox: (p, c) => padWalk(p, c, 'xbox'), dualsense: (p, c) => padWalk(p, c, 'playstation'), touch: touchWalk },
  },
  'esc-galaxy': {
    route: '#/galaxy/tatooine',
    store: { 'tp-universe-ship': '"xwing"', 'tp-3d': 'on' },
    session: { 'tp-galaxy-intro': '1' },
    place: 'the galaxy (Tatooine)',
    ready: (page) => page.waitForFunction(() => window.__galaxyDebug?.state?.ship && !window.__galaxyDebug.state.jump && document.querySelector('.hud-pause-chip'), null, { timeout: 400000, polling: 500 }),
    walk: { keys: keysWalk, xbox: (p, c) => padWalk(p, c, 'xbox'), dualsense: (p, c) => padWalk(p, c, 'playstation'), touch: touchWalk },
  },
  'esc-lock-ground': {
    route: '#/galaxy/dagobah/surface',
    store: { 'tp-universe-ship': '"xwing"', 'tp-3d': 'on' },
    session: { 'tp-galaxy-intro': '1' },
    init: spyEscape,
    place: 'on foot on a galaxy world (Dagobah, GroundMenu)',
    ready: (page) => page.waitForFunction(() => document.querySelector('.hud-pause-chip') && document.querySelector('.surface-page')?.dataset.phase === 'walk', null, { timeout: 400000, polling: 500 }),
    walk: { keys: escLockWalk },
  },
  'esc-lock-galaxy': {
    route: '#/galaxy/tatooine',
    store: { 'tp-universe-ship': '"xwing"', 'tp-3d': 'on' },
    session: { 'tp-galaxy-intro': '1' },
    init: spyEscape,
    place: 'flying in the galaxy (Tatooine)',
    ready: (page) => page.waitForFunction(() => window.__galaxyDebug?.state?.ship && !window.__galaxyDebug.state.jump && document.querySelector('.hud-pause-chip'), null, { timeout: 400000, polling: 500 }),
    walk: { keys: escLockWalk },
  },
  'esc-palette-map': {
    route: '#/universe',
    init: spyEscape,
    place: 'the universe map, in quiet flight',
    ready: (page) => page.waitForFunction(() => window.__universeDebug?.state?.ship && !window.__universeDebug.state.jump && document.querySelector('.hud-pause-chip'), null, { timeout: 400000, polling: 500 }),
    walk: { keys: escPaletteWalk },
  },
  'shell-map': {
    route: '#/universe',
    place: 'the universe map, in quiet flight',
    ready: (page) => page.waitForFunction(() => window.__universeDebug?.state?.ship && !window.__universeDebug.state.jump && document.querySelector('.hud-pause-chip'), null, { timeout: 400000, polling: 500 }),
    walk: SHEET_HANDS(['guide', 'palette']),
  },
  'shell-classic': {
    route: '#/home',
    store: { 'tp-start': '"classic"' },
    place: 'a Classic page (#/home)',
    ready: (page) => page.waitForSelector('.settings-gear, button[aria-label="Settings"]', { timeout: 120000 }),
    walk: SHEET_HANDS(['settings', 'guide', 'palette']),
  },
};

const rows = [];
const said = [];
let failed = 0;
const browser = await launch();
try {
  for (const job of jobs) {
    const s = SURFACE[job.surface];
    const ctx = { surface: job.surface, place: s.place, hand: job.hand, size: job.size };
    const t0 = Date.now();
    const { page, ctx: bctx, errors } = await openPage(browser, { hand: job.hand, size: job.size, route: s.route, store: s.store, session: s.session, init: s.init });
    try {
      await s.ready(page);
      await page.waitForTimeout(2500);
      const shut = await words(page, s.place);
      const r = await s.walk[job.hand](page, ctx);
      rows.push(...r.rows);
      if (job.hand === 'keys' && job.surface === 'esc-map') {
        await page.keyboard.press('Escape');
        await page.waitForTimeout(800);
        said.push(...shut, ...(await words(page, s.place)));
        await page.keyboard.press('Escape');
      }
      if (r.failed) {
        failed++;
        console.log(`FAIL ${job.surface} · ${job.hand} · ${job.size}: ${r.failed}`);
      }
      if (errors.length) rows.push({ ...ctx, rule: 'errors', verdict: 'finding', value: `${errors.length} page error(s)`, note: errors.slice(0, 3).join(' | ') });
    } catch (e) {
      failed++;
      rows.push({ ...ctx, rule: 'run', verdict: 'finding', value: `the walk threw: ${String(e.message).split('\n')[0]}` });
      console.log(`FAIL ${job.surface} · ${job.hand} · ${job.size}: ${e.message.split('\n')[0]}`);
    }
    const n = rows.filter((x) => x.surface === job.surface && x.hand === job.hand && x.size === job.size);
    console.log(`${job.surface} · ${job.hand} · ${job.size}: ${n.filter((x) => x.verdict === 'finding').length} findings in ${n.length} rows, ${Math.round((Date.now() - t0) / 1000)} s`);
    await bctx.close();
    writeFileSync(join(OUT, 'game-ui-walk.json'), JSON.stringify({ when: new Date().toISOString(), rows, words: wordsTable(said), tally: tally(rows) }, null, 1));
  }
} finally {
  await browser.close();
}
const table = wordsTable(said);
writeFileSync(join(OUT, 'game-ui-walk.json'), JSON.stringify({ when: new Date().toISOString(), rows, words: table, tally: tally(rows) }, null, 1));
writeFileSync(join(OUT, 'game-ui-walk.md'), `${markdown(rows)}\n### words\n\n| act | names, and where |\n| --- | --- |\n${table.map((a) => `| ${a.act} | ${a.names.map((n) => `“${n.words}” (${n.where.join('; ')})`).join(' · ')} |`).join('\n')}\n`);
console.log(`wrote ${join(OUT, 'game-ui-walk.json')} and .md; ${failed ? `${failed} surface(s) failed` : 'every surface opened'}`);
process.exit(failed ? 1 : 0);
