/* global window, document, Image */
// The combat UI design's frames (docs/superpowers/specs/2026-12-17-combat-ux-and-ui-design.md): every fight's screen
// as the design draws it, laid over a plate (a real frame of that fight with no HUD on it), and each fight's pair, the
// same fight today beside the design, labelled. Drawn by the preview page scripts/preview/combat-ui/ (frames.mjs says
// what each frame shows); the lane's hand-off is docs/superpowers/HANDOFF-combat-ui.md.
//
//   npx vite --port 5173
//   node scripts/combat-ui-frames.mjs --plates        PLATES=<dir> SIZES=1920x1080,3840x2160,1180x820t LEVEL=low
//       shoots the plates of the flight's frames from the site itself: the universe map's far rim, one TIE held where
//       a frame wants it, the overlay hidden by one injected style and the sight's marks in the scene taken out. A
//       plate here is software GL at Low; on the owner's RTX 5090 (scripts/desktop/README.md) the same command makes
//       Ultra's. Plates of the other fights come from their own scripts (the hand-off says which) into the same dir.
//   node scripts/combat-ui-frames.mjs                 PLATES=<dir> TODAY=<dir> OUT=<dir> FRAMES=<ids> SIZES=… NOTE=<words>
//       renders every frame over its plate (<PLATES>/<frame's plate>-<size>.png, else <frame's plate>.png, else none)
//       to <OUT>/<frame>-<size>.png and .webp, the five ships' skins of `flight-fight`, and for each fight with a
//       picture of today (<TODAY>/<frame>.webp or .png) a pair, <OUT>/pair-<frame>.webp. Fails on a frame over the
//       design's clutter budget (§3.3), by the frame's own count (frames.mjs) and, once #3305 has it, the pictures
//       builder's count of the screen (scripts/lib/hud-census.mjs, owed by #3305).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { FRAMES, SKINS, STAR } from './preview/combat-ui/frames.mjs';

const PORT = process.env.PORT ?? '5173';
const BASE = `http://localhost:${PORT}`;
const PLATES = resolve(process.env.PLATES ?? 'lab/combat-ui/plates');
const TODAY = process.env.TODAY ? resolve(process.env.TODAY) : null;
const OUT = resolve(process.env.OUT ?? 'lab/combat-ui/frames');
const NOTE = process.env.NOTE ?? 'plate: software GL at Low (this container), layout only';
const SIZES = (process.env.SIZES ?? '1920x1080').split(',').filter(Boolean);
const ONLY = process.env.FRAMES?.split(',').filter(Boolean) ?? null;
const exe = process.env.CHROMIUM ?? '/opt/pw-browsers/chromium';
const sizeOf = (s) => ({ touch: s.endsWith('t'), W: Number(s.replace('t', '').split('x')[0]), H: Number(s.replace('t', '').split('x')[1]) });

// ── the plates: the flight's, from the universe map, the HUD taken off ──
// (everything hidden but the renderer's own canvas, marked as the plate's: the old HUD's radar is a canvas too)
const HIDE = 'body * { visibility: hidden !important; } canvas[data-plate] { visibility: visible !important; }';
const plates = async () => {
  const { openUniverse } = await import('./lib/flight-open.mjs');
  mkdirSync(PLATES, { recursive: true });
  for (const size of SIZES) {
    const { touch, W, H } = sizeOf(size);
    const { browser, page } = await openUniverse(BASE, { viewport: { width: W, height: H }, touch, quality: process.env.LEVEL ?? 'low', store: { 'tp-universe-ship': '"xwing"', 'tp-universe-online': '"off"', 'tp-tour': '"skipped"' } });
    try {
      await page.evaluate(async () => {
        const d = window.__universeDebug;
        const frame = (n = 1) => window.__universe().frames(n);
        await window.__universe().pose('far-rim');
        d.state.auto = d.state.pending = null;
        d.state.ship = { ...d.state.ship, speed: 0, heading: d.state.ship.heading + 0.7 };
        if (d.throttleSet) d.throttleSet.set = 0;
        d.hunters.clear();
        d.state.held = null;
        await frame(60);
        // the sight's own marks are drawn in the scene (sightLayer.js): out of it, so the plate holds no HUD
        const out = [];
        d.scene.traverse((o) => o.name?.startsWith('sight') && out.push(o));
        for (const o of out) o.removeFromParent();
        d.renderer.domElement.dataset.plate = '';
        const ahead = (s, k, side = 0, up = 0) => ({ x: s.x - Math.sin(s.heading) * k + Math.cos(s.heading) * side, y: s.y + up, z: s.z - Math.cos(s.heading) * k - Math.sin(s.heading) * side });
        window.__plate = async (k, side, up, frames = 30) => {
          const h = d.hunters;
          if (k == null) return (await frame(frames), null); // (calm: nothing called, nothing picked)
          if (!h.targets.length) {
            h.pack('empire', d.state.ship, { size: 1, ace: false, kinds: ['tie'], more: 0 });
            for (let i = 0; i < 240 && !h.targets.length; i++) await frame();
            const real = h.update;
            h.update = (dt, ...rest) => real.call(h, 0, ...rest);
          }
          const tie = h.targets[0];
          for (let i = 0; i < frames; i++) {
            if (tie) {
              Object.assign(tie.at, ahead(d.state.ship, k, side, up));
              d.state.lock = { id: tie.id, out: 0, manual: true }; // (picked, so the hidden overlay places its mark)
            }
            await frame();
          }
          // where the pick stands on the screen: the overlay's own mark, laid out though hidden, as a share of it
          const r = document.querySelector('.universe-lock')?.getBoundingClientRect();
          return r && r.width ? { pick: [(r.left + r.width / 2) / window.innerWidth, (r.top + r.height / 2) / window.innerHeight], size: r.width } : null;
        };
      });
      await page.addStyleTag({ content: HIDE });
      const shoot = async (name, k, side, up) => {
        const at = await page.evaluate((a) => window.__plate(...a), [k, side, up]);
        await page.screenshot({ path: join(PLATES, `${name}-${size}.png`) });
        if (at) writeFileSync(join(PLATES, `${name}-${size}.json`), `${JSON.stringify(at)}\n`);
        console.log(`plate ${name}-${size}${at ? `  pick at ${at.pick.map((v) => v.toFixed(3)).join(', ')}` : ''}`);
      };
      await shoot('flight-calm', null);
      await shoot('flight-fight', 16, 3, -3);
      await page.keyboard.press('v');
      await page.waitForTimeout(800);
      await shoot('flight-seat', 14, 2.5, 1);
    } finally {
      await browser.close();
    }
  }
};

// ── the frames, through the preview page ──
const plateFor = (f, size) => [`${f.plate}-${size}.png`, `${f.plate}-${size.replace('t', '')}.png`, `${f.plate}-${size}.jpg`, `${f.plate}.png`, `${f.plate}.webp`, `${f.plate}.jpg`].map((n) => join(PLATES, n)).find(existsSync) ?? null;
const asData = (file) => `data:image/${file.endsWith('.webp') ? 'webp' : file.endsWith('.jpg') ? 'jpeg' : 'png'};base64,${readFileSync(file).toString('base64')}`;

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

const census = existsSync(new URL('./lib/hud-census.mjs', import.meta.url)) ? await import('./lib/hud-census.mjs') : null;

const render = async () => {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: exe });
  const report = { note: NOTE, census: census ? 'scripts/lib/hud-census.mjs' : 'owed by #3305', frames: [] };
  let over = 0;
  const jobs = [];
  for (const f of FRAMES) if (!ONLY || ONLY.includes(f.id)) for (const size of SIZES) if (size === '1920x1080' || STAR.includes(f.id)) jobs.push({ f, size, skin: null });
  if (!ONLY || ONLY.includes('flight-fight')) for (const skin of Object.keys(SKINS)) jobs.push({ f: FRAMES.find((x) => x.id === 'flight-fight'), size: '1920x1080', skin });
  for (const { f, size, skin } of jobs) {
    const { touch, W, H } = sizeOf(size);
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: touch, isMobile: false, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const plate = plateFor(f, size);
    // (a plate goes in as a data address, so the page needs nothing but the dev server)
    await page.addInitScript((p) => (window.__plateData = p), plate ? asData(plate) : null);
    const q = new URLSearchParams({ frame: f.id, size: `${W}x${H}`, hand: touch ? 'touch' : 'keys', note: plate ? NOTE : 'no plate yet' });
    if (skin) q.set('skin', skin);
    // (where the plate's own pick stands, written beside it by --plates: the frame's marks follow it)
    const side = plate && plate.replace(/\.(png|webp|jpg)$/, '.json');
    if (side && existsSync(side)) q.set('pick', JSON.parse(readFileSync(side, 'utf8')).pick.join(','));
    await page.goto(`${BASE}/scripts/preview/combat-ui/?${q}`);
    await page.waitForSelector('body[data-ready]', { timeout: 30000 });
    const said = await page.evaluate(() => window.__frame);
    const name = `${f.id}${skin ? `-skin-${skin}` : ''}-${size}`;
    const png = await page.screenshot({ path: join(OUT, `${name}.png`) });
    writeFileSync(join(OUT, `${name}.webp`), Buffer.from(await toWebp(page, png), 'base64'));
    const counted = census?.countScreen ? await census.countScreen(page) : null;
    if (said.over.length) over += 1;
    report.frames.push({ name, plate: plate ? plate.split('/').pop() : null, ...said, counted });
    console.log(`${name}  ${said.over.length ? `OVER ${said.over.join('; ')}` : 'within the budget'}${plate ? '' : '  (no plate)'}`);
    await ctx.close();
  }
  // the pairs: today (the audit's or the pictures builder's frame) beside the design, labelled
  if (TODAY) {
    const page = await browser.newPage({ viewport: { width: 1920 * 2 + 24, height: 1080 + 64 }, deviceScaleFactor: 1 });
    for (const f of FRAMES) {
      const today = [`${f.id}.webp`, `${f.id}.png`].map((n) => join(TODAY, n)).find(existsSync);
      const mine = join(OUT, `${f.id}-1920x1080.png`);
      if (!today || !existsSync(mine)) continue;
      await page.setContent(`<body style="margin:0;background:#0b0d12;font:500 22px system-ui;color:#e9edf3"><div style="display:flex;gap:24px"><figure style="margin:0"><figcaption style="height:64px;line-height:64px;padding-left:12px">Today</figcaption><img src="${asData(today)}" style="width:1920px;height:1080px;object-fit:cover;display:block"></figure><figure style="margin:0"><figcaption style="height:64px;line-height:64px;padding-left:12px">The design · ${f.id}</figcaption><img src="${asData(mine)}" style="width:1920px;height:1080px;display:block"></figure></div></body>`);
      await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
      const png = await page.screenshot();
      writeFileSync(join(OUT, `pair-${f.id}.webp`), Buffer.from(await toWebp(page, png), 'base64'));
      console.log(`pair-${f.id}`);
    }
  }
  writeFileSync(join(OUT, 'combat-ui-frames.json'), `${JSON.stringify(report, null, 2)}\n`);
  await browser.close();
  if (over) {
    console.error(`${over} frame(s) over the clutter budget`);
    process.exitCode = 1;
  }
};

if (process.argv.includes('--plates')) await plates();
else await render();
