/* global window, document, Image */
// The game UI design's frames (drafts/2026-12-17-game-ux-and-ui-design.md on claude/game-ui-manager): every screen of
// the game outside a fight as the design draws it, over a plate (a real frame of that place with no HUD on it), each
// beside the same screen today, labelled. Drawn by the preview page scripts/preview/game-ui/ (frames.mjs says what each
// frame shows, pure and tested); counted by the combat lane's census (scripts/lib/hud-census.mjs) and the game UI
// lane's five counts (scripts/lib/game-ui/counts.mjs), neither of which it changes.
//
//   npx vite --port 5173
//   node scripts/game-ui-frames.mjs --plates          PLATES=<dir> SIZES=1920x1080,1180x820t,820x1180t LEVEL=low
//       shoots from the site itself, at each size: the universe map at rest by the home system with every element
//       but the scene's canvas hidden and the sight's marks taken out of the scene (flight-calm), the same moment as it
//       is today (today/flight-calm), and today's menu on each tab (today/menu-<tab>), with the chart's canvas alone
//       for the map's plate (map-chart). Software GL at Low here: layout only. Real frames from the owner's RTX 5090
//       are on hold for every cloud lane.
//   node scripts/game-ui-frames.mjs                   PLATES=<dir> OUT=<dir> FRAMES=<ids> NOTE=<words>
//       renders every frame of frames.mjs over its plate to <OUT>/<frame>[-<hand>].png and .webp, by keys and, where
//       the frame shows a cap or a legend, by a controller of each family and by touch (with its hit areas in a second
//       render); a pair beside today's picture, <OUT>/pair-<frame>.webp; and <OUT>/game-ui-frames.json, each frame's
//       counts. Fails on a frame over the design's clutter budget (§3.11).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { FRAMES, HANDS, CALM, SHEET, COVER, STRIP, STRIPS, allowance } from './preview/game-ui/frames.mjs';
import { census as hudCensus } from './lib/hud-census.mjs';
import { counts as gameCounts } from './lib/game-ui/counts.mjs';
import { install } from './lib/combat-ui/page.mjs';

const PORT = process.env.PORT ?? '5173';
const BASE = `http://localhost:${PORT}`;
const PLATES = resolve(process.env.PLATES ?? 'lab/game-ui/plates');
const OUT = resolve(process.env.OUT ?? 'lab/game-ui/frames');
const NOTE = process.env.NOTE ?? 'plate: software GL at Low (this container), layout only';
const ONLY = process.env.FRAMES?.split(',').filter(Boolean) ?? null;
const ROUND = process.env.ROUND ?? null; // (only the frames of one round: '2', '1a'…)
const exe = process.env.CHROMIUM ?? '/opt/pw-browsers/chromium';
const sizeOf = (s) => ({ touch: s.endsWith('t'), W: Number(s.replace('t', '').split('x')[0]), H: Number(s.replace('t', '').split('x')[1]) });
const TAB_OF = { 'menu-ship': 'Ship', 'menu-cargo': 'Cargo', 'menu-map': 'Map', 'menu-settings': 'Settings', 'menu-site': 'Site', 'menu-online': 'Online', 'menu-help': 'Help' };

// ── the plates, and today's pictures at the same moment ──
const HIDE = 'body * { visibility: hidden !important; } canvas[data-plate] { visibility: visible !important; }';
const plates = async () => {
  const { openUniverse } = await import('./lib/flight-open.mjs');
  const sizes = (process.env.SIZES ?? '1920x1080').split(',').filter(Boolean);
  mkdirSync(join(PLATES, 'today'), { recursive: true });
  for (const size of sizes) {
    const { touch, W, H } = sizeOf(size);
    const tag = `${W}x${H}`;
    const { browser, page } = await openUniverse(BASE, { viewport: { width: W, height: H }, touch, quality: process.env.LEVEL ?? 'low', store: { 'tp-universe-ship': '"xwing"', 'tp-universe-online': '"off"', 'tp-tour': '"skipped"' } });
    try {
      await page.evaluate(async () => {
        const d = window.__universeDebug;
        d.state.auto = d.state.pending = null;
        d.state.ship = { ...d.state.ship, speed: 0 };
        if (d.throttleSet) d.throttleSet.set = 0;
        d.hunters.clear();
        d.state.held = null;
        await window.__universe().frames(90);
      });
      await page.waitForTimeout(1500);
      await page.screenshot({ path: join(PLATES, 'today', `flight-calm-${tag}.png`), timeout: 180000 });
      console.log(`today flight-calm-${tag}`);
      // the plate: the sight's marks out of the scene, every element but the canvas hidden
      await page.evaluate(async () => {
        const d = window.__universeDebug;
        const out = [];
        d.scene.traverse((o) => o.name?.startsWith('sight') && out.push(o));
        for (const o of out) o.removeFromParent();
        d.renderer.domElement.dataset.plate = '';
        await window.__universe().frames(4);
      });
      const style = await page.addStyleTag({ content: HIDE });
      await page.screenshot({ path: join(PLATES, `flight-calm-${tag}.png`), timeout: 180000 });
      console.log(`plate flight-calm-${tag}`);
      await style.evaluate((s) => s.remove());
      if (touch) continue; // (today's menu is shot at 1920 × 1080 only)
      // today's menu, tab by tab: the way out, then each tab by its word
      await page.keyboard.press('Escape');
      await page.waitForTimeout(1500);
      for (const [name, word] of Object.entries(TAB_OF)) {
        const tab = page.locator('[role="tab"], .hud-pause-tab').filter({ hasText: word }).first();
        if (!(await tab.count())) {
          console.log(`today ${name}: no tab “${word}”`);
          continue;
        }
        await tab.click({ timeout: 10000 }).catch(() => {});
        await page.waitForTimeout(2500);
        await page.screenshot({ path: join(PLATES, 'today', `${name}-${tag}.png`), timeout: 180000 });
        console.log(`today ${name}-${tag}`);
        if (name === 'menu-map') {
          // the chart alone, for the map's plate: the largest canvas the menu holds
          const box = await page.evaluate(() => {
            const scene = document.querySelector('canvas[data-plate]');
            const all = [...document.querySelectorAll('canvas, svg')].filter((c) => c !== scene && c.closest('.universe-pause, .hud-pause, .fm, [role="dialog"]'));
            const big = all.map((c) => ({ c, r: c.getBoundingClientRect() })).sort((a, b) => b.r.width * b.r.height - a.r.width * a.r.height)[0];
            return big ? { x: big.r.x, y: big.r.y, width: big.r.width, height: big.r.height } : null;
          });
          if (box && box.width > 200) {
            await page.screenshot({ path: join(PLATES, `map-chart-${tag}.png`), clip: box, timeout: 180000 });
            console.log(`plate map-chart-${tag} (${Math.round(box.width)} × ${Math.round(box.height)})`);
          }
        }
      }
    } finally {
      await browser.close();
    }
  }
};

// ── the frames, through the preview page ──
const find = (dir, base, tag) => [`${base}-${tag}.png`, `${base}-1920x1080.png`, `${base}.png`, `${base}.webp`].map((n) => join(dir, n)).find(existsSync) ?? null;
const asData = (file) => `data:image/${file.endsWith('.webp') ? 'webp' : 'png'};base64,${readFileSync(file).toString('base64')}`;

// a PNG made WebP by the browser's own encoder, at the quality that keeps it under 1 MB
const toWebp = async (page, png) =>
  page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    c.getContext('2d').drawImage(img, 0, 0);
    for (const q of [0.9, 0.82, 0.74, 0.66, 0.58, 0.5]) {
      const url = c.toDataURL('image/webp', q);
      if (url.length * 0.75 < 1e6) return url.split(',')[1];
    }
    return c.toDataURL('image/webp', 0.42).split(',')[1];
  }, `data:image/png;base64,${png.toString('base64')}`);

// which hands a frame is drawn for: keys always; where it shows a cap or a legend, each controller's family and touch
const handsOf = (f) => f.hands ?? (f.round === '1c' ? ['keys'] : HANDS);

// the drawn screen, counted: the census and the five counts, held to §3.11 where they can be compared
const judge = (f, hand, hc, gc, view) => {
  const over = [];
  if (f.depth === 'play') {
    const lines = { prompt: f.parts.some((p) => p.kind === 'prompt'), news: f.parts.some((p) => p.kind === 'news'), voice: f.parts.some((p) => p.kind === 'voice') };
    const a = allowance(lines);
    if (hand !== 'touch' && hc.cover > a.cover) over.push(`cover ${(hc.cover * 100).toFixed(2)}% > ${(a.cover * 100).toFixed(1)}%`);
    if (hc.panels > a.panels) over.push(`panels ${hc.panels} > ${a.panels}`);
    if (hand !== 'touch' && hc.keyCaps > a.caps) over.push(`caps ${hc.keyCaps} > ${a.caps}`);
    if (hc.typeSizes.length > CALM.rest.sizes) over.push(`sizes ${hc.typeSizes.join(', ')} > ${CALM.rest.sizes}`);
    if (hand === 'touch' && gc.controls.count > 8) over.push(`touch controls ${gc.controls.count} > 8`);
  } else {
    const cap = f.body?.kind === 'map' ? SHEET : COVER;
    const sizes = hc.typeSizes.filter((s) => s > 10.5 * view.zoom); // (the cap's 12 is a cap's, the frame's small print not the design's)
    if (sizes.length > cap.sizes + 1) over.push(`sizes ${sizes.join(', ')} > ${cap.sizes} and the cap's`);
    if (gc.nesting > 1) over.push(`a box in a box (${gc.nesting} deep)`);
    if (gc.contrast.under > 0) over.push(`${gc.contrast.under} run(s) of words under 4.5 to 1 (lowest ${gc.contrast.lowest?.toFixed?.(2)})`);
  }
  if (hc.filters || hc.masks) over.push(`filters ${hc.filters}, masks ${hc.masks}`);
  if (hand === 'touch' && gc.controls.under.length) over.push(`${gc.controls.under.length} control(s) under 44 px`);
  return over;
};

const render = async () => {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: exe });
  const report = { note: NOTE, frames: [] };
  let over = 0;
  for (const f of FRAMES) {
    if ((ONLY && !ONLY.includes(f.id)) || (ROUND && f.round !== ROUND)) continue;
    const size = f.size ?? '1920x1080';
    const { W, H } = sizeOf(size);
    const tag = `${W}x${H}`;
    for (const hand of handsOf(f)) {
      for (const hits of hand === 'touch' ? [false, true] : [false]) {
        const touch = hand === 'touch';
        const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: touch, deviceScaleFactor: 1 });
        const page = await ctx.newPage();
        const plate = find(PLATES, f.plate, tag);
        const chart = f.body?.kind === 'map' ? find(PLATES, 'map-chart', '1920x1080') : null;
        if (!plate && f.plate === 'map-chart') said.length = 0;
        // (the held picture out of focus, as the scene would draw it in its own pass: --plates writes it beside the plate)
        const held = f.depth === 'cover' && plate ? [plate.replace(/\.png$/, '-held.png')].find(existsSync) ?? null : null;
        // (her, cut out of the hangar's own view: A8)
        const ship = ['ship', 'arms'].includes(f.body?.kind) ? find(PLATES, `hangar-${f.skin ?? 'xwing'}`, 'x') : null;
        await page.addInitScript(([p, c, hd, sh]) => Object.assign(window, { __plateData: p, __chartData: c, __heldData: hd, __shipData: sh }), [plate ? asData(plate) : null, chart ? asData(chart) : null, held ? asData(held) : null, ship ? asData(ship) : null]);
        const said = [plate ? `${NOTE}${plate.includes(tag) ? '' : ' · the 1920 × 1080 plate, scaled'}` : 'no plate yet'];
        if (ship) said.push('her picture: the hangar’s own view, its floor taken out');
        if (held) said.push('the held picture: the plate out of focus, as the scene would draw it');
        if (f.plate === 'hogwarts' || f.skin === 'hogwarts') said.push('words of the talk, the door, the gestures and the list are this page’s');
        if (f.id.endsWith('-4k')) said.push('the 1920 × 1080 plate, scaled');
        if (f.body?.kind === 'cargo') said.push('the figures are the page’s, not a save’s');
        if (f.body?.kind === 'site') said.push('each page’s one line is owed: the pages’ own');
        if (f.body?.kind === 'map') said.push(chart ? 'the chart: today’s, shot from the menu’s map' : 'the chart: not shot yet');
        if (f.plate === 'hogwarts' && !plate) said.push('the world’s plate is owed: drawn over black');
        const q = new URLSearchParams({ frame: f.id, size: tag, hand, note: said.join(' · ') });
        if (hits) q.set('hits', '1');
        await page.goto(`${BASE}/scripts/preview/game-ui/?${q}`);
        await page.waitForSelector('body[data-ready]', { timeout: 30000 });
        const frame = await page.evaluate(() => window.__frame);
                await page.evaluate(install, { roots: ['.gm-cover', '.gm-sheet', '.gm-out', '.gm-prompt', '.gm-news', '.gm-voice', '.gm-law'] });
        const rows = (await page.evaluate(() => window.__cu.read())).filter((r) => r.root.startsWith('.gm-')); // (the design's own: not the plate, the stage or the small print)
        const view = { width: W, height: H, zoom: W >= 3600 ? 2 : 1, touch };
        const hc = hudCensus(rows, view);
        // (a panel is a box: a filled key cap is the design's cap and a face is a picture, so neither is one here)
        hc.panels = hudCensus(rows.filter((r) => !r.kbd && !/gm-(face|cover|chart|picture)/.test(r.cls ?? '')), view).panels;
        // (a cover's scrim is the held picture dimmed, not a box the design draws: the nesting is counted without it, and
        // the scrim is said as the sheet's own line)
        const gc = gameCounts(rows, view);
        // (nor are the map's chart and the ship's picture boxes: they are pictures, as the plate is)
        gc.nesting = gameCounts(rows.filter((r) => !/(^|\s)gm-(cover|chart|picture)(\s|$)/.test(r.cls ?? '')), view).nesting;
        const judged = hits ? [] : [...frame.over, ...judge(f, hand, hc, gc, view)];
        const name = `${f.id}${hand === 'keys' ? '' : `-${hand}`}${hits ? '-hits' : ''}`;
        const png = await page.screenshot({ path: join(OUT, `${name}.png`) });
        writeFileSync(join(OUT, `${name}.webp`), Buffer.from(await toWebp(page, png), 'base64'));
        if (judged.length) over += 1;
        report.frames.push({ name, round: f.round, plate: plate?.split('/').pop() ?? null, table: frame.census, over: judged, census: { cover: hc.cover, coverMiddle: hc.coverMiddle, panels: hc.panels, words: hc.words, keyCaps: hc.keyCaps, typeSizes: hc.typeSizes, faces: hc.faces, colours: hc.colours, filters: hc.filters, masks: hc.masks }, counts: { controls: gc.controls.count, under: gc.controls.under.length, nesting: gc.nesting, contrast: gc.contrast.lowest, contrastUnder: gc.contrast.under, sheet: gc.sheet } });
        console.log(`${name}  ${judged.length ? `OVER ${judged.join('; ')}` : 'within the budget'}  cover ${(hc.cover * 100).toFixed(2)}% · words ${hc.words} · caps ${hc.keyCaps} · sizes ${hc.typeSizes.join('/')} · panels ${hc.panels} · nest ${gc.nesting} · contrast ${gc.contrast.lowest?.toFixed?.(2) ?? '–'}${plate ? '' : '  (no plate)'}`);
        await ctx.close();
      }
    }
  }
  // the pairs: today beside the design, labelled
  const page = await browser.newPage({ viewport: { width: 1920 * 2 + 24, height: 1080 + 64 }, deviceScaleFactor: 1 });
  for (const f of FRAMES) {
    if ((ONLY && !ONLY.includes(f.id)) || (ROUND && f.round !== ROUND) || (f.size && f.size !== '1920x1080')) continue;
    const today = find(join(PLATES, 'today'), f.today, '1920x1080');
    const mine = join(OUT, `${f.id}.png`);
    if (!today || !existsSync(mine)) continue;
    await page.setContent(`<body style="margin:0;background:#0b0d12;font:500 22px system-ui;color:#e9edf3"><div style="display:flex;gap:24px"><figure style="margin:0"><figcaption style="height:64px;line-height:64px;padding-left:12px">Today · ${f.today}</figcaption><img src="${asData(today)}" style="width:1920px;height:1080px;object-fit:cover;display:block"></figure><figure style="margin:0"><figcaption style="height:64px;line-height:64px;padding-left:12px">The design · ${f.id}</figcaption><img src="${asData(mine)}" style="width:1920px;height:1080px;display:block"></figure></div></body>`);
    await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
    const png = await page.screenshot();
    writeFileSync(join(OUT, `pair-${f.id}.webp`), Buffer.from(await toWebp(page, png), 'base64'));
    console.log(`pair-${f.id}`);
  }
  writeFileSync(join(OUT, 'game-ui-frames.json'), `${JSON.stringify(report, null, 2)}\n`);
  await browser.close();
  if (over) {
    console.error(`${over} picture(s) over the clutter budget`);
    process.exitCode = 1;
  }
};

// ── the strips in motion: each change at the six times, in a sheet of three by two, and again with motion reduced ──
const strips = async () => {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: exe });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  for (const [name, s] of Object.entries(STRIPS)) {
    if (ONLY && !ONLY.includes(name)) continue;
    const f = FRAMES.find((x) => x.id === s.frame);
    const plate = find(PLATES, f.plate, '1920x1080');
    const held = f.depth === 'cover' && plate ? [plate.replace(/\.png$/, '-held.png')].find(existsSync) ?? null : null;
    const ship = ['ship', 'arms'].includes(f.body?.kind) ? find(PLATES, `hangar-${f.skin ?? 'xwing'}`, 'x') : null;
    await page.addInitScript(([p, hd, sh]) => Object.assign(window, { __plateData: p, __heldData: hd, __shipData: sh }), [plate ? asData(plate) : null, held ? asData(held) : null, ship ? asData(ship) : null]);
    for (const reduced of [false, true]) {
      const shots = [];
      for (const t of STRIP) {
        const q = new URLSearchParams({ frame: f.id, size: '1920x1080', hand: 'keys', strip: name, t: String(t), note: `${name} · ${t} ms${reduced ? ' · motion reduced' : ''}` });
        if (reduced) q.set('reduced', '1');
        await page.goto(`${BASE}/scripts/preview/game-ui/?${q}`);
        await page.waitForSelector('body[data-ready]', { timeout: 30000 });
        shots.push({ t, png: await page.screenshot() });
      }
      const sheet = await browser.newPage({ viewport: { width: 960 * 3 + 32, height: (540 + 40) * 2 + 16 }, deviceScaleFactor: 1 });
      await sheet.setContent(`<body style="margin:0;background:#0b0d12;font:500 18px system-ui;color:#e9edf3"><div style="display:grid;grid-template-columns:repeat(3,960px);gap:16px">${shots.map(({ t, png }) => `<figure style="margin:0"><figcaption style="height:40px;line-height:40px;padding-left:8px">${name} · ${t} ms${reduced ? ' · motion reduced' : ''}</figcaption><img src="data:image/png;base64,${png.toString('base64')}" style="width:960px;height:540px;display:block"></figure>`).join('')}</div></body>`);
      await sheet.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
      const png = await sheet.screenshot();
      writeFileSync(join(OUT, `strip-${name}${reduced ? '-reduced' : ''}.webp`), Buffer.from(await toWebp(sheet, png), 'base64'));
      await sheet.close();
      console.log(`strip-${name}${reduced ? '-reduced' : ''}`);
    }
  }
  await browser.close();
};

if (process.argv.includes('--plates')) await plates();
else if (process.argv.includes('--strips')) await strips();
else await render();
